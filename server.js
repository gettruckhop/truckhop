// TruckHop Production v4 — zero-dependency Node server.
// Durable JSON order store (atomic writes), SSE live sync, Stripe sandbox checkout.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const trucks=require('./trucks'); const stripe=require('./stripe-sandbox'); const sms=require('./sms');
const PORT=process.env.PORT||4173, BUILD='v4';
const DATA=path.join(__dirname,'data','orders.json');
fs.mkdirSync(path.dirname(DATA),{recursive:true});
let db={orders:[],paused:{},seq:1000};
try{db=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch(e){}
function save(){const t=DATA+'.tmp';fs.writeFileSync(t,JSON.stringify(db,null,1));fs.renameSync(t,DATA)}
const clients=new Set();
function broadcast(ev,data){const s=`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`;for(const r of clients)try{r.write(s)}catch(e){}}
function send(res,code,obj){res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(obj))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch(e){r({})}})})}
const pubTruck=t=>({...t,paused:!!db.paused[t.id]});
// Never expose full phone via API/SSE/operator UI — masked last-4 only.
const pubOrder=o=>{if(!o)return o;const {phone,...rest}=o;return {...rest,phoneMasked:sms.maskPhone(phone)}};
function notifySms(order,event){ // fire-and-forget; failures never block order flow
  sms.sendOrderSms(order,event).then(entry=>{
    if(entry.status==='skipped')return;
    order.smsLog=order.smsLog||[];order.smsLog.push(entry);save();broadcast('order',pubOrder(order));
  }).catch(()=>{});
}
const server=http.createServer(async(req,res)=>{
  const u=new URL(req.url,'http://x'),p=u.pathname;
  if(p==='/api/trucks') return send(res,200,{build:BUILD,trucks:trucks.map(pubTruck)});
  if(p==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});res.write('event: hello\ndata: {}\n\n');clients.add(res);req.on('close',()=>clients.delete(res));return}
  if(p==='/api/orders'&&req.method==='GET'){
    const truck=u.searchParams.get('truck');
    return send(res,200,{orders:db.orders.filter(o=>!truck||o.truckId===truck).slice(-100).map(pubOrder)});
  }
  if(p.startsWith('/api/status/')){
    const code=decodeURIComponent(p.slice(12)).toUpperCase();
    const o=db.orders.find(o=>o.code===code);
    return o?send(res,200,{order:pubOrder(o)}):send(res,404,{error:'order not found'});
  }
  if(p==='/api/orders'&&req.method==='POST'){
    const b=await body(req);
    const truck=trucks.find(t=>t.id===b.truckId);
    if(!truck) return send(res,404,{error:'truck not found'});
    if(!truck.live) return send(res,403,{error:'truck coming soon — not accepting orders'});
    if(db.paused[truck.id]) return send(res,409,{error:'truck has paused orders'});
    if(!b.idempotencyKey) return send(res,400,{error:'idempotencyKey required'});
    const existing=db.orders.find(o=>o.idempotencyKey===b.idempotencyKey);
    if(existing) return send(res,200,{order:pubOrder(existing),duplicate:true});
    const phone=sms.normalizePhone(b.phone);
    if(phone===false) return send(res,400,{error:'invalid US mobile number'});
    if(phone&&b.smsOptIn!==true) return send(res,400,{error:'SMS opt-in required to text this number'});
    if(!phone&&b.smsOptIn===true) return send(res,400,{error:'mobile number required for SMS updates'});
    // Re-price server-side from menu; never trust client prices.
    let subtotal=0;const items=[];
    for(const it of (b.items||[])){
      const m=truck.menu.find(m=>m.name===it.name);
      if(!m||!(it.qty>0&&it.qty<=50)) return send(res,400,{error:'invalid item '+it.name});
      subtotal+=m.price*it.qty;items.push({name:m.name,price:m.price,qty:it.qty});
    }
    if(!items.length||!b.name) return send(res,400,{error:'items and pickup name required'});
    const tax=+(subtotal*0.0825).toFixed(2), total=+(subtotal+tax).toFixed(2);
    const amountCents=Math.round(total*100);
    let payment={mode:'demo-no-charge',status:'simulated'};
    if(b.payMode==='sandbox-card'){
      const r=await stripe.sandboxCharge({amountCents,truck,idempotencyKey:b.idempotencyKey,
        description:`TruckHop sandbox order — ${truck.name}`});
      if(!r.ok) return send(res,502,{error:'sandbox payment failed: '+r.error});
      payment={mode:r.mode,status:'paid-sandbox',paymentIntent:r.paymentIntent,applicationFeeCents:r.applicationFeeCents};
    }
    const code=crypto.randomBytes(3).toString('hex').toUpperCase().slice(0,4);
    const now=new Date(), win=new Date(now.getTime()+truck.prep*60000);
    const order={id:'TH-'+(++db.seq),code,truckId:truck.id,truckName:truck.name,name:String(b.name).slice(0,40),
      items,subtotal:+subtotal.toFixed(2),tax,total,status:'new',payment,idempotencyKey:b.idempotencyKey,
      createdAt:now.toISOString(),pickupWindow:win.toISOString(),history:[{status:'new',at:now.toISOString()}],
      phone:phone||null,smsOptIn:!!(phone&&b.smsOptIn),lang:b.lang==='es'?'es':'en',smsLog:[]};
    db.orders.push(order);save();broadcast('order',pubOrder(order));notifySms(order,'new');
    return send(res,201,{order:pubOrder(order)});
  }
  const adv=p.match(/^\/api\/orders\/([\w-]+)\/advance$/);
  if(adv&&req.method==='POST'){
    const b=await body(req),o=db.orders.find(o=>o.id===adv[1]);
    if(!o) return send(res,404,{error:'not found'});
    const flow=['new','preparing','ready','picked_up'];
    const next=b.to||flow[flow.indexOf(o.status)+1];
    if(!flow.includes(next)) return send(res,400,{error:'invalid transition'});
    const changed=next!==o.status;
    o.status=next;o.history.push({status:next,at:new Date().toISOString()});save();broadcast('order',pubOrder(o));
    if(changed&&['preparing','ready','picked_up'].includes(next)) notifySms(o,next);
    return send(res,200,{order:pubOrder(o)});
  }
  if(p==='/api/pause'&&req.method==='POST'){
    const b=await body(req);db.paused[b.truckId]=!!b.paused;save();broadcast('pause',{truckId:b.truckId,paused:!!b.paused});
    return send(res,200,{ok:true,paused:db.paused});
  }
  if(p==='/api/stripe/webhook'&&req.method==='POST'){
    // Production: verify Stripe-Signature with STRIPE_WEBHOOK_SECRET (see DEPLOY.md).
    // Sandbox: acknowledge; order truth comes from verified PaymentIntent at creation.
    await body(req);return send(res,200,{received:true,note:'sandbox ack — signature verification required before live'});
  }
  if(p==='/api/health') return send(res,200,{ok:true,build:BUILD,orders:db.orders.length});
  // static
  const file=p==='/'?'index.html':p.slice(1);
  const fp=path.join(__dirname,'public',file);
  if(!fp.startsWith(path.join(__dirname,'public'))||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){
    res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(path.join(__dirname,'public','index.html')));
  }
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':types[path.extname(fp)]||'application/octet-stream'});res.end(fs.readFileSync(fp));
});
server.listen(PORT,()=>console.log(`TruckHop ${BUILD} on http://localhost:${PORT}`));
