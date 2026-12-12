// TruckHop Production v4 — zero-dependency Node server.
// Durable JSON order store (atomic writes), SSE live sync, Stripe sandbox checkout.
// Operator access v1 (Dec 12, 2026): per-truck PIN sign-in (hashed), owner/crew
// roles, server-enforced truck scoping. Demo-grade; magic-link invite flow later.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const trucks=require('./trucks'); const stripe=require('./stripe-sandbox'); const sms=require('./sms');
const PORT=process.env.PORT||4173, BUILD='v4';
const DATADIR=path.join(__dirname,'data');
const DATA=path.join(DATADIR,'orders.json');
const STATEF=path.join(DATADIR,'state.json');
const OPERF=path.join(DATADIR,'operators.json');
const AUDITF=path.join(DATADIR,'audit.jsonl');
fs.mkdirSync(DATADIR,{recursive:true});
let db={orders:[],paused:{},seq:1000};
try{db=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch(e){}
db.paused=db.paused||{};
function save(){const t=DATA+'.tmp';fs.writeFileSync(t,JSON.stringify(db,null,1));fs.renameSync(t,DATA)}
// Shift state: sold-out items + closed intake per truck.
// Owner state: menu price overrides + storefront template per truck.
let state={soldOut:{},closed:{},priceOverrides:{},templates:{}};
try{state={soldOut:{},closed:{},priceOverrides:{},templates:{},...JSON.parse(fs.readFileSync(STATEF,'utf8'))}}catch(e){}
state.priceOverrides=state.priceOverrides||{};state.templates=state.templates||{};
const TEMPLATES=['classic','bold','minimal'];
const priceOf=(truck,item)=>{const o=(state.priceOverrides[truck.id]||{})[item.name];
  return typeof o==='number'?o:item.price};
function saveState(){const t=STATEF+'.tmp';fs.writeFileSync(t,JSON.stringify(state,null,1));fs.renameSync(t,STATEF)}
// Operator PINs: sha256(truckId:pin). Seeded demo PINs — CHANGE before any real
// merchant uses this. Auto-seed if file missing (e.g. fresh Render disk).
const pinHash=(truckId,pin)=>crypto.createHash('sha256').update(truckId+':'+pin).digest('hex');
const SEED_PINS={'crab-trap':{owner:'7319',crew:'2468'},'la-cocina':{owner:'9154',crew:'1357'}};
let operators=null;
try{operators=JSON.parse(fs.readFileSync(OPERF,'utf8'))}catch(e){}
if(!operators||!operators.trucks){
  operators={note:'Demo PINs hashed sha256(truckId:pin). Change before real merchant use.',trucks:{}};
  for(const [id,p] of Object.entries(SEED_PINS))
    operators.trucks[id]={ownerPinHash:pinHash(id,p.owner),crewPinHash:pinHash(id,p.crew)};
  fs.writeFileSync(OPERF,JSON.stringify(operators,null,1));
}
const sessions=new Map(); // token -> {truckId,role,exp}
const SESSION_MS=12*60*60*1000;
function audit(ev,detail){try{fs.appendFileSync(AUDITF,JSON.stringify({at:new Date().toISOString(),ev,...detail})+'\n')}catch(e){}}
function sessionOf(req){
  const auth=req.headers.authorization||'';
  let tok=auth.startsWith('Bearer ')?auth.slice(7):null;
  if(!tok){const m=(req.headers.cookie||'').match(/(?:^|;\s*)th_op=([\w-]+)/);if(m)tok=m[1]}
  if(!tok)return null;
  const s=sessions.get(tok);
  if(!s||s.exp<Date.now()){sessions.delete(tok);return null}
  return {...s,token:tok};
}
// Returns session or sends 401/403 and returns null. truckId optional scope check.
function requireOp(req,res,truckId,role){
  const s=sessionOf(req);
  if(!s){send(res,401,{error:'operator sign-in required',errorEs:'Inicia sesión como operador'});return null}
  if(truckId&&s.truckId!==truckId){send(res,403,{error:'not your truck',errorEs:'Este no es tu truck'});return null}
  if(role&&s.role!==role){send(res,403,{error:'owner only',errorEs:'Solo el dueño'});return null}
  return s;
}
const clients=new Set(); // {res,truckId|null,code|null}
function broadcast(ev,data){
  const s=`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`;
  for(const c of clients){
    if(ev==='order'){
      const forOp=c.truckId&&data.truckId===c.truckId;
      const forGuest=c.code&&data.code===c.code;
      if(!forOp&&!forGuest)continue; // never leak other orders
    }
    try{c.res.write(s)}catch(e){}
  }
}
function broadcastState(truckId){
  broadcast('state',{truckId,paused:!!db.paused[truckId],closed:!!state.closed[truckId],soldOut:state.soldOut[truckId]||[]});
}
function send(res,code,obj,headers){res.writeHead(code,{'Content-Type':'application/json',...(headers||{})});res.end(JSON.stringify(obj))}
function body(req){return new Promise(r=>{let d='';req.on('data',c=>d+=c);req.on('end',()=>{try{r(JSON.parse(d||'{}'))}catch(e){r({})}})})}
const pubTruck=t=>({...t,paused:!!db.paused[t.id],closed:!!state.closed[t.id],soldOut:state.soldOut[t.id]||[],
  template:TEMPLATES.includes(state.templates[t.id])?state.templates[t.id]:'classic',
  menu:t.menu.map(m=>({...m,price:priceOf(t,m),
    priceOverridden:typeof (state.priceOverrides[t.id]||{})[m.name]==='number'}))});
// Sales day boundaries in America/Chicago (truck-local), as YYYY-MM-DD keys.
const chiDay=d=>new Date(d).toLocaleDateString('en-CA',{timeZone:'America/Chicago'});
function truckStats(truckId){
  const mine=db.orders.filter(o=>o.truckId===truckId);
  const todayKey=chiDay(Date.now());
  const dayKey=offset=>chiDay(Date.now()-offset*86400000);
  const agg=list=>({sales:+list.reduce((s,o)=>s+o.total,0).toFixed(2),orders:list.length});
  const todayList=mine.filter(o=>chiDay(o.createdAt)===todayKey);
  const today=agg(todayList);
  const last7=[6,5,4,3,2,1,0].map(off=>{
    const key=dayKey(off),list=mine.filter(o=>chiDay(o.createdAt)===key);
    return{date:key,...agg(list)}});
  const byItem={};
  for(const o of mine)for(const i of o.items){
    const k=i.name+(i.cat?' ('+i.cat+')':'');
    byItem[k]=byItem[k]||{name:k,qty:0,revenue:0};
    byItem[k].qty+=i.qty;byItem[k].revenue+=i.price*i.qty;}
  const topItems=Object.values(byItem)
    .map(x=>({...x,revenue:+x.revenue.toFixed(2)}))
    .sort((a,b)=>b.qty-a.qty||b.revenue-a.revenue).slice(0,5);
  return{truckId,today:{...today,avgTicket:today.orders?+(today.sales/today.orders).toFixed(2):0},
    last7,topItems,recent:mine.slice(-10).reverse().map(pubOrder)};
}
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
  if(p==='/api/events'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
    res.write('event: hello\ndata: {}\n\n');
    const s=sessionOf(req);
    const c={res,truckId:s?s.truckId:null,code:(u.searchParams.get('code')||'').toUpperCase()||null};
    clients.add(c);req.on('close',()=>clients.delete(c));return;
  }
  // ---- Operator access v1 ----
  if(p==='/api/operator/signin'&&req.method==='POST'){
    const b=await body(req),truck=trucks.find(t=>t.id===b.truckId);
    const rec=truck&&operators.trucks[truck.id];
    if(!truck||!rec) return send(res,404,{error:'truck not found'});
    const h=pinHash(truck.id,String(b.pin||''));
    const role=h===rec.ownerPinHash?'owner':h===rec.crewPinHash?'crew':null;
    if(!role){audit('signin_failed',{truckId:truck.id});return send(res,401,{error:'wrong PIN',errorEs:'PIN incorrecto'})}
    const token=crypto.randomBytes(24).toString('hex');
    sessions.set(token,{truckId:truck.id,role,exp:Date.now()+SESSION_MS});
    audit('signin',{truckId:truck.id,role});
    return send(res,200,{token,truckId:truck.id,truckName:truck.name,role,demo:true},
      {'Set-Cookie':`th_op=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MS/1000}`});
  }
  if(p==='/api/operator/signout'&&req.method==='POST'){
    const s=sessionOf(req);
    if(s){sessions.delete(s.token);audit('signout',{truckId:s.truckId,role:s.role})}
    return send(res,200,{ok:true},{'Set-Cookie':'th_op=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'});
  }
  if(p==='/api/operator/me'){
    const s=requireOp(req,res);if(!s)return;
    const truck=trucks.find(t=>t.id===s.truckId);
    return send(res,200,{truckId:s.truckId,truckName:truck?truck.name:s.truckId,role:s.role,demo:true,
      paused:!!db.paused[s.truckId],closed:!!state.closed[s.truckId],soldOut:state.soldOut[s.truckId]||[]});
  }
  if(p==='/api/operator/settings'){ // owner-only (team/payment config later)
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const truck=trucks.find(t=>t.id===s.truckId);
    return send(res,200,{truckId:truck.id,name:truck.name,location:truck.location,
      address:truck.address||truck.location,phone:truck.phone||null,hours:truck.hours,
      prep:truck.prep,paymentMode:truck.paymentMode,stripeConnected:!!truck.stripeAccount,
      template:TEMPLATES.includes(state.templates[truck.id])?state.templates[truck.id]:'classic',
      paymentStatus:'sandbox',smsStatus:'simulated'});
  }
  if(p==='/api/operator/stats'){ // owner dashboard numbers, this truck only
    const s=requireOp(req,res,null,'owner');if(!s)return;
    return send(res,200,truckStats(s.truckId));
  }
  if(p==='/api/operator/menu-price'&&req.method==='PATCH'){
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    const item=truck.menu.find(m=>m.name===b.item);
    if(!item) return send(res,400,{error:'item not on menu'});
    state.priceOverrides[s.truckId]=state.priceOverrides[s.truckId]||{};
    if(b.price===null){delete state.priceOverrides[s.truckId][b.item]}
    else{
      const price=+b.price;
      if(!(price>0&&price<=1000)) return send(res,400,{error:'price must be $0.01–$1000'});
      state.priceOverrides[s.truckId][b.item]=+price.toFixed(2);
    }
    saveState();broadcastState(s.truckId);
    audit('price_override',{truckId:s.truckId,role:s.role,item:b.item,price:b.price});
    return send(res,200,{ok:true,item:b.item,price:priceOf(truck,item)});
  }
  if(p==='/api/operator/template'&&req.method==='POST'){
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req);
    if(!TEMPLATES.includes(b.template)) return send(res,400,{error:'unknown template'});
    state.templates[s.truckId]=b.template;saveState();broadcastState(s.truckId);
    audit('template',{truckId:s.truckId,role:s.role,template:b.template});
    return send(res,200,{ok:true,template:b.template});
  }
  if(p==='/api/operator/soldout'&&req.method==='POST'){
    const s=requireOp(req,res);if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    if(!truck.menu.find(m=>m.name===b.item)) return send(res,400,{error:'item not on menu'});
    const list=new Set(state.soldOut[s.truckId]||[]);
    b.soldOut?list.add(b.item):list.delete(b.item);
    state.soldOut[s.truckId]=[...list];saveState();broadcastState(s.truckId);
    audit('soldout',{truckId:s.truckId,role:s.role,item:b.item,soldOut:!!b.soldOut});
    return send(res,200,{ok:true,soldOut:state.soldOut[s.truckId]});
  }
  if(p==='/api/operator/intake'&&req.method==='POST'){
    const s=requireOp(req,res);if(!s)return;
    const b=await body(req);
    state.closed[s.truckId]=!!b.closed;saveState();broadcastState(s.truckId);
    audit(b.closed?'close_intake':'reopen_intake',{truckId:s.truckId,role:s.role});
    return send(res,200,{ok:true,closed:state.closed[s.truckId]});
  }
  if(p==='/api/orders'&&req.method==='GET'){
    const s=requireOp(req,res,u.searchParams.get('truck')||undefined);if(!s)return;
    return send(res,200,{orders:db.orders.filter(o=>o.truckId===s.truckId).slice(-100).map(pubOrder)});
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
    if(state.closed[truck.id]) return send(res,403,{error:'This truck is closed for orders right now.',errorEs:'Este truck está cerrado para pedidos ahora.'});
    if(db.paused[truck.id]) return send(res,409,{error:'truck has paused orders',errorEs:'El truck pausó los pedidos'});
    if(!b.idempotencyKey) return send(res,400,{error:'idempotencyKey required'});
    const existing=db.orders.find(o=>o.idempotencyKey===b.idempotencyKey);
    if(existing) return send(res,200,{order:pubOrder(existing),duplicate:true});
    const phone=sms.normalizePhone(b.phone);
    if(phone===false) return send(res,400,{error:'invalid US mobile number'});
    if(phone&&b.smsOptIn!==true) return send(res,400,{error:'SMS opt-in required to text this number'});
    if(!phone&&b.smsOptIn===true) return send(res,400,{error:'mobile number required for SMS updates'});
    // Re-price server-side from menu; never trust client prices.
    const soldOut=new Set(state.soldOut[truck.id]||[]);
    let subtotal=0;const items=[];
    for(const it of (b.items||[])){
      const m=truck.menu.find(m=>m.name===it.name);
      if(!m||!(it.qty>0&&it.qty<=50)) return send(res,400,{error:'invalid item '+it.name});
      if(soldOut.has(m.name)) return send(res,400,{error:m.name+' is sold out',errorEs:m.name+' está agotado'});
      const price=priceOf(truck,m); // owner override wins over menu list price
      subtotal+=price*it.qty;items.push({name:m.label||m.name,cat:m.cat,price,qty:it.qty});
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
    const s=requireOp(req,res,o.truckId);if(!s)return;
    const flow=['new','preparing','ready','picked_up'];
    const next=b.to||flow[flow.indexOf(o.status)+1];
    if(!flow.includes(next)) return send(res,400,{error:'invalid transition'});
    const from=o.status,changed=next!==o.status;
    const recall=from==='picked_up'&&next==='ready'; // bumped by mistake: back to Ready
    o.status=next;o.history.push({status:next,at:new Date().toISOString(),...(recall?{recall:true}:{})});
    save();broadcast('order',pubOrder(o));
    audit(recall?'recall':'advance',{truckId:o.truckId,role:s.role,orderId:o.id,from,to:next});
    if(changed&&!recall&&['preparing','ready','picked_up'].includes(next)) notifySms(o,next);
    return send(res,200,{order:pubOrder(o)});
  }
  if(p==='/api/pause'&&req.method==='POST'){
    const b=await body(req);
    const s=requireOp(req,res,b.truckId);if(!s)return;
    db.paused[b.truckId]=!!b.paused;save();broadcastState(b.truckId);
    audit(b.paused?'pause':'resume',{truckId:b.truckId,role:s.role});
    return send(res,200,{ok:true,paused:db.paused});
  }
  if(p==='/api/stripe/webhook'&&req.method==='POST'){
    // Production: verify Stripe-Signature with STRIPE_WEBHOOK_SECRET (see DEPLOY.md).
    // Sandbox: acknowledge; order truth comes from verified PaymentIntent at creation.
    await body(req);return send(res,200,{received:true,note:'sandbox ack — signature verification required before live'});
  }
  if(p==='/api/health') return send(res,200,{ok:true,build:BUILD,orders:db.orders.length});
  // static (index, privacy.html, terms.html, logo)
  const file=p==='/'?'index.html':p.slice(1);
  const fp=path.join(__dirname,'public',file);
  if(!fp.startsWith(path.join(__dirname,'public'))||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){
    res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(path.join(__dirname,'public','index.html')));
  }
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':types[path.extname(fp)]||'application/octet-stream'});res.end(fs.readFileSync(fp));
});
server.listen(PORT,()=>console.log(`TruckHop ${BUILD} on http://localhost:${PORT}`));
