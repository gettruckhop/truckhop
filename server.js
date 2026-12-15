// TruckHop Production v4 — zero-dependency Node server.
// Durable JSON order store (atomic writes), SSE live sync, Stripe sandbox checkout.
// Operator access v1 (Dec 12, 2026): per-truck PIN sign-in (hashed), owner/crew
// roles, server-enforced truck scoping. Demo-grade; magic-link invite flow later.
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const trucks=require('./trucks'); const stripe=require('./stripe-sandbox'); const sms=require('./sms');
const stripeWebhook=require('./stripe-webhook');
const PORT=process.env.PORT||4173, BUILD='v4';
const DATADIR=process.env.TRUCKHOP_DATADIR||path.join(__dirname,'data');
const DATA=path.join(DATADIR,'orders.json');
const STATEF=path.join(DATADIR,'state.json');
const OPERF=path.join(DATADIR,'operators.json');
const AUDITF=path.join(DATADIR,'audit.jsonl');
const PILOTF=path.join(DATADIR,'pilot-leads.json');
const pilotHits=new Map(); // ip -> timestamps (pilot form rate limit)
fs.mkdirSync(DATADIR,{recursive:true});
let db={orders:[],paused:{},seq:1000};
try{db=JSON.parse(fs.readFileSync(DATA,'utf8'))}catch(e){}
db.paused=db.paused||{};
function save(){const t=DATA+'.tmp';fs.writeFileSync(t,JSON.stringify(db,null,1));fs.renameSync(t,DATA)}
// Shift state: sold-out items + closed intake per truck.
// Owner state: menu price overrides + storefront template + truck config
// (profile/schedule/ordering/payments/team/notifications) per truck.
let state={soldOut:{},closed:{},priceOverrides:{},templates:{},config:{},customItems:{},paymentsMode:'demo',processedStripeEvents:[]};
try{state={soldOut:{},closed:{},priceOverrides:{},templates:{},config:{},customItems:{},paymentsMode:'demo',processedStripeEvents:[],...JSON.parse(fs.readFileSync(STATEF,'utf8'))}}catch(e){}
if(!Array.isArray(state.processedStripeEvents))state.processedStripeEvents=[];
if(['off','demo','sandbox'].includes(process.env.PAYMENTS_MODE))state.paymentsMode=process.env.PAYMENTS_MODE;
if(!['off','demo','sandbox'].includes(state.paymentsMode))state.paymentsMode='demo';
state.priceOverrides=state.priceOverrides||{};state.templates=state.templates||{};state.config=state.config||{};state.customItems=state.customItems||{};
// Owner-added menu items (Add Item + photo enhance): persisted in state,
// photos on the persistent disk under data/img/, served /img-custom/.
const IMGDIR=path.join(DATADIR,'img');fs.mkdirSync(IMGDIR,{recursive:true});
const customOf=truck=>state.customItems[truck.id]||[];
const menuOf=truck=>[...truck.menu,...customOf(truck)];
const TEMPLATES=['classic','bold','minimal'];
const priceOf=(truck,item)=>{const o=(state.priceOverrides[truck.id]||{})[item.name];
  return typeof o==='number'?o:item.price};
function saveState(){const t=STATEF+'.tmp';fs.writeFileSync(t,JSON.stringify(state,null,1));fs.renameSync(t,STATEF)}
// ---- Truck config (owner Settings + Payments setup, demo-grade) ----
// Defaults derive from trucks.js; saved overrides live in state.config[truckId].
// No real Stripe keys/charges: payments.stripeStatus is a labeled sandbox demo.
const PAYMENT_MODES=['prepay','pickup','both'];
function defaultConfig(truck){return{
  profile:{name:truck.name,cuisine:truck.cuisine||'',phone:truck.phone||'',address:truck.address||truck.location||''},
  schedule:{address:truck.address||truck.location||'',hoursText:truck.hours||'',
    hoursByDayText:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((d,i)=>{
      const h=truck.hoursByDay&&truck.hoursByDay[i];
      const f=x=>{const h=Math.floor(x),m=Math.round((x-h)*60);return ((h%12)||12)+':'+String(m).padStart(2,'0')+' '+(h>=12?'PM':'AM')};
      return h?`${d} ${f(h[0])}–${f(h[1])}`:`${d} Closed`}).join('\n'),
    prepMinutes:truck.prep||15,pickupWindowMinutes:15},
  ordering:{paymentMode:PAYMENT_MODES.includes(truck.paymentMode)?truck.paymentMode:'prepay',
    orderCap:0,minimumOrder:0}, // cap 0 = off (trays $220 must order in demo)
  payments:{stripeStatus:'not_connected',payoutSchedule:'daily',
    statementDescriptor:(truck.name||'TRUCKHOP').toUpperCase().replace(/[^A-Z0-9 ]/g,'').slice(0,22)},
  team:{ownerPinChanged:false,crewPinChanged:false},
  notifications:{smsEnabled:true,ownerEmail:'',soundDefault:true},
}}
function configOf(truck){
  const d=defaultConfig(truck),s=state.config[truck.id]||{},out={};
  for(const k of Object.keys(d))out[k]={...d[k],...(s[k]||{})};
  return out;
}
function setupProgress(truck,cfg){
  const p=cfg.profile,sc=cfg.schedule,o=cfg.ordering;
  const items=[
    {key:'profile',done:!!(p.name&&p.cuisine&&p.phone&&p.address)},
    {key:'location',done:!!(sc.address&&sc.hoursText&&sc.prepMinutes>0&&sc.pickupWindowMinutes>0)},
    {key:'ordering',done:PAYMENT_MODES.includes(o.paymentMode)},
    {key:'payments',done:cfg.payments.stripeStatus==='sandbox_connected'},
    {key:'team',done:!!(cfg.team.ownerPinChanged&&cfg.team.crewPinChanged)},
    {key:'notifications',done:!!cfg.notifications.ownerEmail},
    {key:'template',done:true},
  ];
  const done=items.filter(i=>i.done).length;
  return{items,done,total:items.length,percent:Math.round(done/items.length*100)};
}
// Operator PINs: sha256(truckId:pin). Seeded demo PINs — CHANGE before any real
// merchant uses this. Auto-seed if file missing (e.g. fresh Render disk).
const pinHash=(truckId,pin)=>crypto.createHash('sha256').update(truckId+':'+pin).digest('hex');
const SEED_PINS={'crab-trap':{owner:'7319',crew:'2468'},'la-cocina':{owner:'9154',crew:'1357'},'formula-1':{owner:'6476',crew:'7675'},'chick-n-headz':{owner:'5284',crew:'9147'},'don-leon':{owner:'4827',crew:'6193'},'jamaica-mike':{owner:'7351',crew:'1948'},'53-craft':{owner:'8046',crew:'2917'},'dorothys-place':{owner:'3864',crew:'2268'}};
let operators=null;
try{operators=JSON.parse(fs.readFileSync(OPERF,'utf8'))}catch(e){}
if(!operators||!operators.trucks){
  operators={note:'Demo PINs hashed sha256(truckId:pin). Change before real merchant use.',trucks:{}};
  for(const [id,p] of Object.entries(SEED_PINS))
    operators.trucks[id]={ownerPinHash:pinHash(id,p.owner),crewPinHash:pinHash(id,p.crew)};
  fs.writeFileSync(OPERF,JSON.stringify(operators,null,1));
}
{let seeded=false;
 for(const [id,p] of Object.entries(SEED_PINS))
   if(!operators.trucks[id]){operators.trucks[id]={ownerPinHash:pinHash(id,p.owner),crewPinHash:pinHash(id,p.crew)};seeded=true}
 if(seeded)fs.writeFileSync(OPERF,JSON.stringify(operators,null,1));}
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
// Raw bytes for Stripe webhook signature verification (HMAC over exact body).
// Only the webhook route uses this; JSON routes keep body() unchanged.
function rawBody(req,limit){return new Promise((resolve,reject)=>{
  const chunks=[];let n=0;
  req.on('data',c=>{n+=c.length;if(n>(limit||1024*1024)){reject(new Error('body too large'));req.destroy();}else chunks.push(c)});
  req.on('end',()=>resolve(Buffer.concat(chunks)));
  req.on('error',reject);
})}
const pubTruck=t=>{const cfg=configOf(t);return{...t,slug:t.id,
  name:cfg.profile.name||t.name,cuisine:cfg.profile.cuisine||t.cuisine,
  phone:cfg.profile.phone||null,address:cfg.schedule.address||cfg.profile.address||t.address,
  location:cfg.schedule.address||cfg.profile.address||t.location,
  hours:cfg.schedule.hoursText||t.hours,prep:cfg.schedule.prepMinutes||t.prep,
  paymentMode:cfg.ordering.paymentMode,orderCap:cfg.ordering.orderCap,
  minimumOrder:cfg.ordering.minimumOrder,pickupWindowMinutes:cfg.schedule.pickupWindowMinutes,
  paused:!!db.paused[t.id],closed:!!state.closed[t.id],soldOut:state.soldOut[t.id]||[],
  template:TEMPLATES.includes(state.templates[t.id])?state.templates[t.id]:'classic',
  categories:[...(t.categories||[]),
    ...[...new Set(customOf(t).map(m=>m.cat))].filter(c=>c&&!(t.categories||[]).includes(c))],
  menu:menuOf(t).map(m=>({...m,price:priceOf(t,m),
    priceOverridden:typeof (state.priceOverrides[t.id]||{})[m.name]==='number'}))}};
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
// ---- Founder Admin v1 (Dec 12, 2026, Vision scope) ----
// Overview + merchant roster ONLY. Synthetic/manual records; NO live billing,
// charges, refunds, PIN reset, or all-store override. Founder auth is fully
// separate from operator PINs: own password (scrypt hash), own session map +
// cookie. Operator sessions get 403 on /api/admin/*; founder tokens are not
// operator sessions. MFA (TOTP) is a flagged dependency, not yet implemented.
const MERCHF=path.join(DATADIR,'merchants.json');
const FOUNDERF=path.join(DATADIR,'founder.json');
const LIFECYCLES=['prospect','demo','pilot','paying','past_due','paused','closed'];
const dayMs=86400000, isoDay=off=>new Date(Date.now()+off*dayMs).toISOString().slice(0,10);
function seedMerchants(){const base=(id,name,owner,storefronts,lifecycle,extra)=>({
  id,name,owner,storefronts,lifecycle,synthetic:true,
  plan:{name:'Unknown',priceMonthly:null,interval:'Unknown',verified:false},
  billingStatus:'unknown',agreementStatus:'unknown',agreementDate:null,
  agreementDocRef:null, // restricted-storage placeholder; never a public link
  kit:{assetTag:null,status:'none',deposit:null},
  nextAction:'Unknown',services:[],startDate:null,renewalDate:null,trialEndsAt:null,
  billingSource:'manual',cashCollected:{amount:0,verified:false,source:'manual records',lastVerified:null},
  followups:[],history:[{at:new Date().toISOString(),actor:'seed',note:'Synthetic test record created'}],
  ...(extra||{})});
 return {note:'Synthetic/manual founder tracking records. Not live billing. Demo excluded from live totals.',
  lastVerified:new Date().toISOString(),merchants:[
  base('m-prospect','[Test] Prospect Taqueria','Unknown',['cuates-test'],'prospect',
    {nextAction:'Discovery call',followups:[{due:isoDay(3),note:'Intro call'}]}),
  base('m-demo','[Test] Demo Truck','Demo Owner',['la-cocina'],'demo',
    {plan:{name:'Demo',priceMonthly:0,interval:'monthly',verified:true},billingStatus:'demo',
     agreementStatus:'not_required',nextAction:'QA rehearsal only',
     cashCollected:{amount:999,verified:true,source:'demo fixture — must be excluded',lastVerified:isoDay(0)}}),
  base('m-pilot','[Test] Pilot Seafood','Pilot Owner',['crab-trap'],'pilot',
    {plan:{name:'Founding',priceMonthly:39,interval:'monthly',verified:false},
     billingStatus:'trial',agreementStatus:'sent',trialEndsAt:isoDay(6),startDate:isoDay(-8),
     kit:{assetTag:'KIT-TEST-001',status:'assigned',deposit:{amount:150,refundable:true,status:'held-verified'}},
     nextAction:'Staffed rehearsal with Kit',services:[{name:'TruckHop subscription',startDate:isoDay(-8)}]}),
  base('m-paying','[Test] Paying BBQ Co','Paying Owner',['53-craft','jamaica-mike'],'paying',
    {plan:{name:'Founding',priceMonthly:39,interval:'monthly',verified:true},
     billingStatus:'current',agreementStatus:'signed',agreementDate:isoDay(-40),
     agreementDocRef:'restricted://agreements/m-paying',startDate:isoDay(-40),renewalDate:isoDay(20),
     kit:{assetTag:'KIT-TEST-002',status:'assigned',deposit:null},
     cashCollected:{amount:78,verified:true,source:'manual verified record',lastVerified:isoDay(-2)},
     nextAction:'Monthly check-in',services:[{name:'TruckHop subscription',startDate:isoDay(-40)},
       {name:'Kit bundle',startDate:isoDay(-40)}]}),
  base('m-pastdue','[Test] Past-Due Wings','Past-Due Owner',['chick-n-headz'],'past_due',
    {plan:{name:'Founding',priceMonthly:39,interval:'monthly',verified:true},
     billingStatus:'past_due',agreementStatus:'signed',agreementDate:isoDay(-70),
     agreementDocRef:'restricted://agreements/m-pastdue',startDate:isoDay(-70),renewalDate:isoDay(-5),
     cashCollected:{amount:39,verified:true,source:'manual verified record',lastVerified:isoDay(-35)},
     nextAction:'Billing follow-up (manual; no charge from admin)'}),
  base('m-paused','[Test] Paused Tacos','Paused Owner',['don-leon'],'paused',
    {plan:{name:'Founding',priceMonthly:39,interval:'monthly',verified:true},
     billingStatus:'paused',agreementStatus:'missing',startDate:isoDay(-90),
     kit:{assetTag:'KIT-TEST-003',status:'return_due',deposit:{amount:150,refundable:true,status:'held-unverified'}},
     nextAction:'Collect signed agreement + Kit return'}),
  base('m-closed','[Test] Closed Kitchen','Closed Owner',['formula-1'],'closed',
    {billingStatus:'closed',agreementStatus:'signed',agreementDate:isoDay(-200),
     cashCollected:{amount:117,verified:true,source:'manual verified record',lastVerified:isoDay(-120)},
     nextAction:'None — closed'}),
 ]};}
let merchantDb=null;
try{merchantDb=JSON.parse(fs.readFileSync(MERCHF,'utf8'))}catch(e){}
if(!merchantDb||!Array.isArray(merchantDb.merchants)){
  merchantDb=seedMerchants();fs.writeFileSync(MERCHF,JSON.stringify(merchantDb,null,1));}
function saveMerchants(){const t=MERCHF+'.tmp';
  fs.writeFileSync(t,JSON.stringify(merchantDb,null,1));fs.renameSync(t,MERCHF)}
// Founder password: env FOUNDER_PASSWORD_HASH (scrypt$saltHex$hashHex) wins;
// else data/founder.json seeded with hashed demo password (plaintext never in
// code/board — Darren receives it privately and should rotate via env hash).
const scryptHash=(pw,salt)=>crypto.scryptSync(pw,salt,32).toString('hex');
function founderHashRecord(){
  if(process.env.FOUNDER_PASSWORD_HASH){
    const [kind,salt,hash]=String(process.env.FOUNDER_PASSWORD_HASH).split('$');
    if(kind==='scrypt'&&salt&&hash)return{salt,hash,source:'env'};}
  let rec=null;try{rec=JSON.parse(fs.readFileSync(FOUNDERF,'utf8'))}catch(e){}
  if(!rec||!rec.salt||!rec.hash){
    const salt=crypto.randomBytes(16).toString('hex');
    const demoPw=crypto.randomBytes(9).toString('base64url');
    rec={note:'Founder password scrypt hash. Rotate: set FOUNDER_PASSWORD_HASH env (scrypt$salt$hash). MFA/TOTP pending.',
      salt,hash:scryptHash(demoPw,salt),createdAt:new Date().toISOString()};
    try{fs.writeFileSync(path.join(DATADIR,'founder-demo-password.txt'),
      'Local dev founder password (gitignored, delete after rotating): '+demoPw+'\n')}catch(e){}
    fs.writeFileSync(FOUNDERF,JSON.stringify(rec,null,1));}
  return{...rec,source:'data/founder.json'};}
const founderSessions=new Map(); // token -> {exp} — separate from operator sessions
const founderAttempts=new Map(); // ip -> [timestamps]
function founderSessionOf(req){
  const auth=req.headers.authorization||'';
  let tok=auth.startsWith('Bearer ')?auth.slice(7):null;
  if(!tok){const m=(req.headers.cookie||'').match(/(?:^|;\s*)th_founder=([\w-]+)/);if(m)tok=m[1]}
  if(!tok)return null;
  const s=founderSessions.get(tok);
  if(!s||s.exp<Date.now()){founderSessions.delete(tok);return null}
  return{...s,token:tok};
}
function requireFounder(req,res){
  const s=founderSessionOf(req);
  if(s)return s;
  // An operator session is authenticated but wrong realm: 403, not 401.
  if(sessionOf(req)){send(res,403,{error:'founder access only — operator sessions cannot use admin'});return null}
  send(res,401,{error:'founder sign-in required'});return null;
}
const isDemoMerchant=m=>m.lifecycle==='demo';
function adminOverview(){
  const ms=merchantDb.merchants,now=Date.now();
  const counts={};for(const l of LIFECYCLES)counts[l]=ms.filter(m=>m.lifecycle===l).length;
  const within=(d,days)=>d&&new Date(d).getTime()<=now+days*dayMs;
  const live=ms.filter(m=>!isDemoMerchant(m));
  const verifiedPrice=m=>m.plan&&m.plan.verified&&typeof m.plan.priceMonthly==='number'?m.plan.priceMonthly:0;
  const demoStorefronts=new Set(ms.filter(isDemoMerchant).flatMap(m=>m.storefronts||[]));
  const grossOrders=db.orders.filter(o=>o.status==='picked_up'&&!demoStorefronts.has(o.truckId)
    &&!(o.payment&&o.payment.status==='paid-sandbox')); // sandbox/test excluded from live gross
  const bySource={};
  for(const o of db.orders.filter(o=>o.status==='picked_up')){
    const src=o.source||'direct';
    bySource[src]=bySource[src]||{source:src,completedOrders:0,gross:0};
    bySource[src].completedOrders++;bySource[src].gross=+(bySource[src].gross+o.total).toFixed(2);}
  return{generatedAt:new Date().toISOString(),synthetic:true,
    counts,totalMerchants:ms.length,
    trialExpirations:ms.filter(m=>['demo','pilot'].includes(m.lifecycle)&&within(m.trialEndsAt,14))
      .map(m=>({id:m.id,name:m.name,lifecycle:m.lifecycle,trialEndsAt:m.trialEndsAt})),
    renewals:live.filter(m=>within(m.renewalDate,30)&&m.lifecycle!=='closed')
      .map(m=>({id:m.id,name:m.name,renewalDate:m.renewalDate,lifecycle:m.lifecycle})),
    pastDue:ms.filter(m=>m.lifecycle==='past_due'||m.billingStatus==='past_due')
      .map(m=>({id:m.id,name:m.name,billingStatus:m.billingStatus,nextAction:m.nextAction})),
    missingAgreements:ms.filter(m=>['pilot','paying','past_due','paused'].includes(m.lifecycle)
        &&m.agreementStatus!=='signed')
      .map(m=>({id:m.id,name:m.name,agreementStatus:m.agreementStatus})),
    equipmentAction:ms.filter(m=>m.kit&&['return_due','in_repair','assigned_unverified'].includes(m.kit.status))
      .map(m=>({id:m.id,name:m.name,assetTag:m.kit.assetTag,status:m.kit.status})),
    revenue:{
      recurringMRR:+live.filter(m=>m.lifecycle==='paying').reduce((s,m)=>s+verifiedPrice(m),0).toFixed(2),
      contractedMRR:+live.filter(m=>['paying','past_due'].includes(m.lifecycle))
        .reduce((s,m)=>s+verifiedPrice(m),0).toFixed(2),
      cashCollected:+live.reduce((s,m)=>s+(m.cashCollected&&m.cashCollected.verified?m.cashCollected.amount||0:0),0).toFixed(2),
      merchantGrossSales:+grossOrders.reduce((s,o)=>s+o.total,0).toFixed(2),
      refundableDepositsHeld:+live.reduce((s,m)=>s+(m.kit&&m.kit.deposit&&m.kit.deposit.refundable
        &&String(m.kit.deposit.status).startsWith('held')?m.kit.deposit.amount||0:0),0).toFixed(2),
      source:'manual verified merchant records; live orders only (sandbox/demo excluded)',
      lastVerified:merchantDb.lastVerified||null,
      note:'Signed contract ≠ payment. Refundable Kit deposit ≠ subscription revenue (shown separately).'},
    ordersBySource:Object.values(bySource).sort((a,b)=>b.completedOrders-a.completedOrders),
    ordersBySourceNote:'Completed (picked_up) orders incl. sandbox rehearsal; revenue totals above exclude demo/sandbox.'};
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
  if(p==='/api/operator/settings'){ // owner-only summary (full config below)
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const truck=trucks.find(t=>t.id===s.truckId),cfg=configOf(truck);
    return send(res,200,{truckId:truck.id,name:cfg.profile.name,location:cfg.schedule.address,
      address:cfg.schedule.address,phone:cfg.profile.phone||null,hours:cfg.schedule.hoursText,
      prep:cfg.schedule.prepMinutes,paymentMode:cfg.ordering.paymentMode,
      stripeConnected:cfg.payments.stripeStatus==='sandbox_connected',
      template:TEMPLATES.includes(state.templates[truck.id])?state.templates[truck.id]:'classic',
      paymentStatus:'sandbox',smsStatus:'simulated',config:cfg,progress:setupProgress(truck,cfg)});
  }
  if(p==='/api/operator/config'&&req.method==='GET'){
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const truck=trucks.find(t=>t.id===s.truckId),cfg=configOf(truck);
    return send(res,200,{truckId:truck.id,config:cfg,progress:setupProgress(truck,cfg),
      template:TEMPLATES.includes(state.templates[truck.id])?state.templates[truck.id]:'classic',
      paused:!!db.paused[truck.id],closed:!!state.closed[truck.id],
      subscription:{plan:'Founding',priceMonthly:39,commissionPercent:0,status:'trial-demo'}});
  }
  if(p==='/api/operator/config'&&req.method==='PATCH'){
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    const cur=state.config[s.truckId]=state.config[s.truckId]||{};
    const str=(v,max)=>String(v??'').slice(0,max||120).trim();
    const num=(v,min,max)=>{const n=+v;return Number.isFinite(n)&&n>=min&&n<=max?n:null};
    if(b.profile){cur.profile={...(cur.profile||{}),
      ...(b.profile.name!==undefined?{name:str(b.profile.name,80)}:{}),
      ...(b.profile.cuisine!==undefined?{cuisine:str(b.profile.cuisine,60)}:{}),
      ...(b.profile.phone!==undefined?{phone:str(b.profile.phone,30)}:{}),
      ...(b.profile.address!==undefined?{address:str(b.profile.address,140)}:{})};
      if(!cur.profile.name) return send(res,400,{error:'truck name required',errorEs:'Se requiere el nombre del truck'});}
    if(b.schedule){const sc={...(cur.schedule||{})};
      if(b.schedule.address!==undefined)sc.address=str(b.schedule.address,140);
      if(b.schedule.hoursText!==undefined)sc.hoursText=str(b.schedule.hoursText,160);
      if(b.schedule.hoursByDayText!==undefined)sc.hoursByDayText=str(b.schedule.hoursByDayText,600);
      if(b.schedule.prepMinutes!==undefined){const n=num(b.schedule.prepMinutes,1,240);
        if(n===null)return send(res,400,{error:'prep time must be 1–240 minutes'});sc.prepMinutes=Math.round(n)}
      if(b.schedule.pickupWindowMinutes!==undefined){const n=num(b.schedule.pickupWindowMinutes,1,240);
        if(n===null)return send(res,400,{error:'pickup window must be 1–240 minutes'});sc.pickupWindowMinutes=Math.round(n)}
      cur.schedule=sc;}
    if(b.ordering){const o={...(cur.ordering||{})};
      if(b.ordering.paymentMode!==undefined){
        if(!PAYMENT_MODES.includes(b.ordering.paymentMode))
          return send(res,400,{error:'paymentMode must be prepay, pickup, or both'});
        o.paymentMode=b.ordering.paymentMode}
      if(b.ordering.orderCap!==undefined){const n=num(b.ordering.orderCap,0,10000);
        if(n===null)return send(res,400,{error:'order cap must be $0 (off) to $10,000'});o.orderCap=+n.toFixed(2)}
      if(b.ordering.minimumOrder!==undefined){const n=num(b.ordering.minimumOrder,0,1000);
        if(n===null)return send(res,400,{error:'minimum order must be $0 to $1,000'});o.minimumOrder=+n.toFixed(2)}
      cur.ordering=o;}
    if(b.payments){const pay={...(cur.payments||{})};
      if(b.payments.stripeStatus!==undefined){
        if(!['not_connected','sandbox_connected'].includes(b.payments.stripeStatus))
          return send(res,400,{error:'stripeStatus must be not_connected or sandbox_connected (demo)'});
        pay.stripeStatus=b.payments.stripeStatus}
      if(b.payments.payoutSchedule!==undefined){
        if(!['daily','weekly'].includes(b.payments.payoutSchedule))
          return send(res,400,{error:'payoutSchedule must be daily or weekly'});
        pay.payoutSchedule=b.payments.payoutSchedule}
      if(b.payments.statementDescriptor!==undefined)
        pay.statementDescriptor=str(b.payments.statementDescriptor,22).toUpperCase();
      cur.payments=pay;}
    if(b.notifications){const n={...(cur.notifications||{})};
      if(b.notifications.smsEnabled!==undefined)n.smsEnabled=!!b.notifications.smsEnabled;
      if(b.notifications.soundDefault!==undefined)n.soundDefault=!!b.notifications.soundDefault;
      if(b.notifications.ownerEmail!==undefined){const e=str(b.notifications.ownerEmail,120);
        if(e&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e))
          return send(res,400,{error:'invalid owner email',errorEs:'Correo del dueño no válido'});
        n.ownerEmail=e}
      cur.notifications=n;}
    saveState();broadcastState(s.truckId);
    audit('config_update',{truckId:s.truckId,role:s.role,sections:Object.keys(b)});
    const cfg=configOf(truck);
    return send(res,200,{ok:true,config:cfg,progress:setupProgress(truck,cfg)});
  }
  if(p==='/api/operator/pin'&&req.method==='POST'){ // owner changes owner/crew PIN
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req);
    if(!['owner','crew'].includes(b.role))
      return send(res,400,{error:'role must be owner or crew'});
    const pin=String(b.newPin||'');
    if(!/^\d{4,6}$/.test(pin))
      return send(res,400,{error:'PIN must be 4–6 digits',errorEs:'El PIN debe tener 4–6 dígitos'});
    const rec=operators.trucks[s.truckId];
    const otherHash=b.role==='owner'?rec.crewPinHash:rec.ownerPinHash;
    if(pinHash(s.truckId,pin)===otherHash)
      return send(res,400,{error:'owner and crew PINs must be different',
        errorEs:'Los PIN del dueño y del equipo deben ser diferentes'});
    rec[b.role==='owner'?'ownerPinHash':'crewPinHash']=pinHash(s.truckId,pin);
    fs.writeFileSync(OPERF,JSON.stringify(operators,null,1));
    const cur=state.config[s.truckId]=state.config[s.truckId]||{};
    cur.team={...(cur.team||{}),[b.role+'PinChanged']:true};saveState();
    audit('pin_change',{truckId:s.truckId,role:s.role,changedRole:b.role}); // never log the PIN
    const truck=trucks.find(t=>t.id===s.truckId),cfg=configOf(truck);
    return send(res,200,{ok:true,changedRole:b.role,progress:setupProgress(truck,cfg)});
  }
  if(p==='/api/operator/stats'){ // owner dashboard numbers, this truck only
    const s=requireOp(req,res,null,'owner');if(!s)return;
    return send(res,200,truckStats(s.truckId));
  }
  if(p==='/api/operator/menu-price'&&req.method==='PATCH'){
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    const item=menuOf(truck).find(m=>m.name===b.item);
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
  if(p==='/api/operator/menu-item'&&req.method==='POST'){ // owner adds item (+enhanced photo)
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    const name=String(b.name||'').trim().slice(0,60);
    if(!name) return send(res,400,{error:'item name required',errorEs:'Se requiere el nombre del artículo'});
    const price=+b.price;
    if(!(price>0&&price<=1000)) return send(res,400,{error:'price must be $0.01–$1000',errorEs:'El precio debe ser $0.01–$1000'});
    const cat=String(b.category||'Mains').trim().slice(0,40)||'Mains';
    const desc=String(b.desc||'').trim().slice(0,200);
    // Unique key per truck: suffix duplicates, display label stays as typed.
    const taken=new Set(menuOf(truck).map(m=>m.name));
    let key=name,n=2;while(taken.has(key))key=`${name} (${n++})`;
    let img=null;
    if(b.imgDataUrl){
      const m=String(b.imgDataUrl).match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if(!m) return send(res,400,{error:'photo must be a JPEG/PNG/WebP image',errorEs:'La foto debe ser JPEG/PNG/WebP'});
      const buf=Buffer.from(m[2],'base64');
      if(buf.length>600*1024) return send(res,400,{error:'photo too large (max 600KB after enhance)',errorEs:'Foto demasiado grande (máx. 600KB)'});
      const slug=(s.truckId+'-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)
        +'-'+crypto.randomBytes(3).toString('hex'))+'.jpg';
      fs.writeFileSync(path.join(IMGDIR,slug),buf);
      img='/img-custom/'+slug;
    }
    const item={name:key,label:name,desc,price:+price.toFixed(2),cat,img,
      featured:!!b.featured,most:!!b.featured,custom:true,createdAt:new Date().toISOString()};
    state.customItems[s.truckId]=[...customOf(truck),item];saveState();broadcastState(s.truckId);
    audit('menu_item_add',{truckId:s.truckId,role:s.role,item:key,cat,price:item.price,hasPhoto:!!img});
    return send(res,201,{ok:true,item:{...item,price:priceOf(truck,item)}});
  }
  if(p==='/api/operator/menu-item'&&req.method==='DELETE'){ // owner deletes custom item only
    const s=requireOp(req,res,null,'owner');if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    const itemName=b.item||u.searchParams.get('item');
    const item=customOf(truck).find(m=>m.name===itemName);
    if(!item) return send(res,404,{error:'custom item not found (built-in items cannot be deleted)',
      errorEs:'Artículo personalizado no encontrado'});
    state.customItems[s.truckId]=customOf(truck).filter(m=>m.name!==itemName);
    state.soldOut[s.truckId]=(state.soldOut[s.truckId]||[]).filter(n=>n!==itemName);
    if(state.priceOverrides[s.truckId])delete state.priceOverrides[s.truckId][itemName];
    if(item.img&&item.img.startsWith('/img-custom/'))
      try{fs.unlinkSync(path.join(IMGDIR,path.basename(item.img)))}catch(e){}
    saveState();broadcastState(s.truckId);
    audit('menu_item_delete',{truckId:s.truckId,role:s.role,item:itemName});
    return send(res,200,{ok:true,deleted:itemName});
  }
  if(p==='/api/operator/soldout'&&req.method==='POST'){
    const s=requireOp(req,res);if(!s)return;
    const b=await body(req),truck=trucks.find(t=>t.id===s.truckId);
    if(!menuOf(truck).find(m=>m.name===b.item)) return send(res,400,{error:'item not on menu'});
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
      const m=menuOf(truck).find(m=>m.name===it.name);
      if(!m||!(it.qty>0&&it.qty<=50)) return send(res,400,{error:'invalid item '+it.name});
      if(soldOut.has(m.name)) return send(res,400,{error:m.name+' is sold out',errorEs:m.name+' está agotado'});
      const price=priceOf(truck,m); // owner override wins over menu list price
      if(typeof price!=='number') return send(res,400,{error:m.name+': ask the truck for the price — not orderable yet',errorEs:m.name+': pregunta el precio en el truck — aún no se puede pedir'});
      subtotal+=price*it.qty;items.push({name:m.label||m.name,cat:m.cat,price,qty:it.qty});
    }
    if(!items.length||!b.name) return send(res,400,{error:'items and pickup name required'});
    const cfg=configOf(truck),subR=+subtotal.toFixed(2);
    if(cfg.ordering.orderCap>0&&subR>cfg.ordering.orderCap)
      return send(res,400,{error:`Orders over $${cfg.ordering.orderCap.toFixed(2)} — please call the truck${cfg.profile.phone?' at '+cfg.profile.phone:''} so we can plan your order.`,
        errorEs:`Pedidos de más de $${cfg.ordering.orderCap.toFixed(2)} — llama al truck${cfg.profile.phone?' al '+cfg.profile.phone:''} para planear tu pedido.`});
    if(cfg.ordering.minimumOrder>0&&subR<cfg.ordering.minimumOrder)
      return send(res,400,{error:`Minimum order is $${cfg.ordering.minimumOrder.toFixed(2)} (before tax).`,
        errorEs:`El pedido mínimo es $${cfg.ordering.minimumOrder.toFixed(2)} (antes de impuestos).`});
    const wantPrepay=b.payMode==='sandbox-card',wantPickup=b.payMode==='pay-at-pickup';
    if(cfg.ordering.paymentMode==='pickup'&&wantPrepay)
      return send(res,400,{error:'This truck is pay-at-pickup only.',errorEs:'Este truck solo acepta pago al recoger.'});
    if(cfg.ordering.paymentMode==='prepay'&&wantPickup)
      return send(res,400,{error:'This truck requires prepay in the app.',errorEs:'Este truck requiere pago por adelantado en la app.'});
    const tax=+(subtotal*0.0825).toFixed(2), total=+(subtotal+tax).toFixed(2);
    const amountCents=Math.round(total*100);
    let payment={mode:'demo-no-charge',status:'simulated'};
    if(b.payMode==='sandbox-card'){
      if(state.paymentsMode==='off')
        return send(res,503,{error:'Online payment is turned off right now. No charge was made.',errorEs:'El pago en línea está desactivado ahora. No se hizo ningún cargo.',code:'payments_off'});
      if(state.paymentsMode==='demo'){
        payment={mode:'demo-sandbox-simulated',status:'paid-sandbox',paymentIntent:'pi_demo_'+b.idempotencyKey.slice(0,12),applicationFeeCents:stripe.applicationFeeCents(amountCents),simulated:true};
      }else{ // sandbox: real test-mode charge required, never simulate
        const prevFallback=process.env.STRIPE_FALLBACK_OFF;process.env.STRIPE_FALLBACK_OFF='1';
        let r;try{r=await stripe.sandboxCharge({amountCents,truck,idempotencyKey:b.idempotencyKey,
          description:`TruckHop sandbox order — ${truck.name}`});}
        finally{if(prevFallback===undefined)delete process.env.STRIPE_FALLBACK_OFF;else process.env.STRIPE_FALLBACK_OFF=prevFallback;}
        if(!r.ok||r.simulated) return send(res,502,{error:r.error||'Payment could not be completed and no charge was made.',errorEs:r.errorEs,code:r.code||'payment_failed'});
        payment={mode:r.mode,status:'paid-sandbox',paymentIntent:r.paymentIntent,charge:r.charge||null,applicationFeeCents:r.applicationFeeCents,simulated:false};
      }
    }else if(wantPickup){
      payment={mode:'pay-at-pickup',status:'due-at-pickup'};
    }
    const code=crypto.randomBytes(3).toString('hex').toUpperCase().slice(0,4);
    const now=new Date(), win=new Date(now.getTime()+(cfg.schedule.prepMinutes||truck.prep)*60000);
    const order={id:'TH-'+(++db.seq),code,truckId:truck.id,truckName:cfg.profile.name||truck.name,name:String(b.name).slice(0,40),
      items,subtotal:+subtotal.toFixed(2),tax,total,status:'new',payment,idempotencyKey:b.idempotencyKey,
      createdAt:now.toISOString(),pickupWindow:win.toISOString(),history:[{status:'new',at:now.toISOString()}],
      phone:phone||null,smsOptIn:!!(phone&&b.smsOptIn),lang:b.lang==='es'?'es':'en',smsLog:[],
      source:/^[a-z0-9][a-z0-9-_]{0,39}$/i.test(String(b.source||''))?String(b.source).toLowerCase():'direct'};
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
    // Stripe webhook safety (Dec 15, 2026): HMAC signature verification with
    // STRIPE_WEBHOOK_SECRET, fail closed (400) on missing secret/bad signature/
    // stale timestamp. Idempotent by event id (persisted, capped). Verified
    // events update matching order payment status/history ONLY — never create
    // orders, never change kitchen status. Unknown orders ack 200 so Stripe
    // stops retrying. Setup steps: DEPLOY.md.
    let raw;
    try{raw=await rawBody(req);}catch(e){return send(res,400,{error:'webhook body unreadable'});}
    const verdict=stripeWebhook.verifySignature(raw,req.headers['stripe-signature'],
      process.env.STRIPE_WEBHOOK_SECRET);
    if(!verdict.ok){
      console.error('[stripe-webhook] REJECTED: '+verdict.error);
      audit('stripe_webhook_rejected',{reason:verdict.error});
      return send(res,400,{error:'webhook verification failed'});
    }
    let event;try{event=JSON.parse(raw.toString('utf8'));}catch(e){
      return send(res,400,{error:'webhook body is not JSON'});}
    if(!event||!event.id||!event.type)
      return send(res,400,{error:'webhook event missing id/type'});
    if(state.processedStripeEvents.includes(event.id))
      return send(res,200,{received:true,duplicate:true});
    const obj=(event.data&&event.data.object)||{};
    const piId=event.type.startsWith('payment_intent.')?obj.id:(obj.payment_intent||null);
    const chargeId=event.type.startsWith('charge.')?obj.id:(obj.latest_charge||null);
    const order=db.orders.find(o=>o.payment&&(
      (piId&&o.payment.paymentIntent===piId)||(chargeId&&o.payment.charge===chargeId)));
    let applied=false;
    if(order){
      const pay=order.payment,prev=pay.status;
      if(event.type==='payment_intent.succeeded'){
        if(!['refunded','partially-refunded','disputed'].includes(prev))
          pay.status=event.livemode?'paid':'paid-sandbox';
        if(chargeId)pay.charge=chargeId;
        applied=true;
      }else if(event.type==='payment_intent.payment_failed'){
        if(!['refunded','partially-refunded','disputed'].includes(prev))
          pay.status='payment-failed';
        pay.failureMessage=String((obj.last_payment_error&&obj.last_payment_error.message)||'').slice(0,200)||null;
        applied=true;
      }else if(event.type==='charge.refunded'){
        const refundedCents=typeof obj.amount_refunded==='number'?obj.amount_refunded:null;
        pay.refundedCents=refundedCents;
        pay.status=(refundedCents!==null&&typeof obj.amount==='number'&&refundedCents<obj.amount)
          ?'partially-refunded':'refunded';
        if(chargeId)pay.charge=chargeId;
        applied=true;
      }else if(event.type==='charge.dispute.created'){
        pay.status='disputed';
        pay.disputeId=obj.id||null;
        pay.disputeReason=String(obj.reason||'').slice(0,80)||null;
        applied=true;
      }
      if(applied){
        pay.webhook={eventId:event.id,type:event.type,at:new Date().toISOString(),livemode:!!event.livemode};
        order.history=order.history||[];
        order.history.push({status:'payment:'+pay.status,at:new Date().toISOString(),
          stripeEvent:event.id,stripeType:event.type});
        save();broadcast('order',pubOrder(order));
      }
    }
    state.processedStripeEvents.push(event.id);
    if(state.processedStripeEvents.length>1000)
      state.processedStripeEvents=state.processedStripeEvents.slice(-1000);
    saveState();
    audit('stripe_webhook',{eventId:event.id,type:event.type,livemode:!!event.livemode,
      orderId:order?order.id:null,applied});
    return send(res,200,{received:true,applied,orderId:order?order.id:null});
  }

  // ---- Founder Admin v1 API (founder session only) ----
  if(p==='/api/admin/signin'&&req.method==='POST'){
    const ip=req.socket.remoteAddress||'?',now=Date.now();
    const tries=(founderAttempts.get(ip)||[]).filter(t=>now-t<15*60000);
    if(tries.length>=10) return send(res,429,{error:'too many founder sign-in attempts — wait 15 minutes'});
    const b=await body(req),rec=founderHashRecord();
    const given=Buffer.from(scryptHash(String(b.password||''),rec.salt),'hex');
    const want=Buffer.from(rec.hash,'hex');
    if(given.length!==want.length||!crypto.timingSafeEqual(given,want)){
      tries.push(now);founderAttempts.set(ip,tries);
      audit('founder_signin_failed',{});return send(res,401,{error:'wrong founder password'});}
    founderAttempts.delete(ip);
    const token=crypto.randomBytes(24).toString('hex');
    founderSessions.set(token,{exp:Date.now()+SESSION_MS});
    audit('founder_signin',{source:rec.source});
    return send(res,200,{token,role:'founder',mfa:'pending-totp'},
      {'Set-Cookie':`th_founder=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MS/1000}`});
  }
  if(p==='/api/admin/signout'&&req.method==='POST'){
    const s=founderSessionOf(req);
    if(s){founderSessions.delete(s.token);audit('founder_signout',{})}
    return send(res,200,{ok:true},{'Set-Cookie':'th_founder=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'});
  }
  if(p.startsWith('/api/admin/')){
    const s=requireFounder(req,res);if(!s)return;
    if(p==='/api/admin/overview'&&req.method==='GET') return send(res,200,{...adminOverview(),paymentsMode:state.paymentsMode,liveLocked:true});
    if(p==='/api/admin/payments'&&req.method==='GET')
      return send(res,200,{mode:state.paymentsMode,modes:['off','demo','sandbox'],liveLocked:true,
        liveGates:['sandbox verified on Render','Vision QA','webhook signature','live Connect onboarding','refund/chargeback policy','sales tax/CPA','MFA + PIN change + backups','pilot agreement/support']});
    if(p==='/api/admin/payments'&&req.method==='PATCH'){
      const b=await body(req);
      if(b.mode==='live') return send(res,403,{error:'Live payments are locked until all live-money gates pass.'});
      if(!['off','demo','sandbox'].includes(b.mode)) return send(res,400,{error:'mode must be off, demo, or sandbox'});
      const from=state.paymentsMode;state.paymentsMode=b.mode;saveState();
      audit('payments_mode_change',{from,to:b.mode});
      return send(res,200,{ok:true,mode:state.paymentsMode,from,liveLocked:true});}
    if(p==='/api/admin/merchants'&&req.method==='GET'){
      const stage=u.searchParams.get('stage');
      if(stage&&!LIFECYCLES.includes(stage)) return send(res,400,{error:'unknown stage'});
      const list=merchantDb.merchants.filter(m=>!stage||m.lifecycle===stage);
      return send(res,200,{merchants:list,stage:stage||'all',synthetic:true});}
    const mm=p.match(/^\/api\/admin\/merchants\/([\w-]+)$/);
    if(mm&&req.method==='GET'){
      const m=merchantDb.merchants.find(x=>x.id===mm[1]);
      return m?send(res,200,{merchant:m}):send(res,404,{error:'merchant not found'});}
    if(mm&&req.method==='PATCH'){ // tracking fields only; never billing/Stripe/orders
      const m=merchantDb.merchants.find(x=>x.id===mm[1]);
      if(!m) return send(res,404,{error:'merchant not found'});
      const b=await body(req),changes=[],rejected=[];
      const setField=(field,value,valid)=>{
        if(value===undefined)return;
        if(!valid){rejected.push(field);return}
        if(JSON.stringify(m[field])!==JSON.stringify(value)){
          changes.push({field,from:m[field],to:value});m[field]=value;}};
      setField('lifecycle',b.lifecycle,LIFECYCLES.includes(b.lifecycle));
      setField('nextAction',b.nextAction!==undefined?String(b.nextAction).slice(0,200):undefined,true);
      setField('billingStatus',b.billingStatus,
        ['unknown','demo','trial','current','past_due','paused','closed'].includes(b.billingStatus));
      setField('agreementStatus',b.agreementStatus,
        ['unknown','not_required','missing','sent','signed'].includes(b.agreementStatus));
      if(b.kit!==undefined){
        const kit={...m.kit};
        if(b.kit.assetTag!==undefined)kit.assetTag=b.kit.assetTag?String(b.kit.assetTag).slice(0,40):null;
        if(b.kit.status!==undefined){
          if(['none','available','assigned','assigned_unverified','in_repair','return_due','returned'].includes(b.kit.status))
            kit.status=b.kit.status;else rejected.push('kit.status');}
        setField('kit',kit,true);}
      for(const k of Object.keys(b))
        if(!['lifecycle','nextAction','billingStatus','agreementStatus','kit'].includes(k))rejected.push(k);
      if(rejected.length&&!changes.length)
        return send(res,400,{error:'tracking fields only (lifecycle/nextAction/billingStatus/agreementStatus/kit)',rejected});
      for(const c of changes){
        m.history.push({at:new Date().toISOString(),actor:'founder',field:c.field,from:c.from,to:c.to});
        audit('admin_merchant_patch',{merchantId:m.id,field:c.field,from:c.from,to:c.to});}
      if(changes.length)saveMerchants();
      return send(res,200,{ok:true,merchant:m,changes,rejected,
        note:'Tracking only — no Stripe/billing/order state touched.'});}
    return send(res,404,{error:'admin route not found'});
  }
  if(p==='/api/pilot-requests'&&req.method==='POST'){
    // Phase 1 staging: three-field pilot request. Fake/test leads only in
    // staging; stored locally, no email/invite/charge is triggered.
    const b=await body(req);
    const truckName=String(b.truckName||'').trim().slice(0,80);
    const contact=String(b.contact||'').trim().slice(0,120);
    const location=String(b.location||'').trim().slice(0,120);
    if(!truckName||!contact||!location)
      return send(res,400,{error:'All three fields are required: truck name, mobile or email, city / usual location.'});
    if(!(/@/.test(contact)||contact.replace(/\D/g,'').length>=7))
      return send(res,400,{error:'Enter a valid mobile number or email.'});
    const ip=req.socket.remoteAddress||'unknown',now=Date.now();
    pilotHits.set(ip,(pilotHits.get(ip)||[]).filter(t=>now-t<3600000));
    if(pilotHits.get(ip).length>=10)return send(res,429,{error:'Too many requests — please try again later.'});
    pilotHits.get(ip).push(now);
    let leads=[];try{leads=JSON.parse(fs.readFileSync(PILOTF,'utf8'))}catch(e){}
    if(!Array.isArray(leads))leads=[];
    const lead={id:'pilot-'+crypto.randomBytes(4).toString('hex'),
      truckName,contact,location,at:new Date().toISOString(),staging:true};
    leads.push(lead);leads=leads.slice(-500);
    const tmp=PILOTF+'.tmp';fs.writeFileSync(tmp,JSON.stringify(leads,null,1));fs.renameSync(tmp,PILOTF);
    audit('pilot_request',{leadId:lead.id});
    return send(res,201,{ok:true,id:lead.id,staging:true,
      note:'Staging preview — no invite sent, nothing charged.'});
  }
  if(p==='/api/health') return send(res,200,{ok:true,build:BUILD,orders:db.orders.length});
  if(p.startsWith('/img-custom/')){ // owner-uploaded item photos (persistent disk)
    const fn=path.basename(p);
    if(!/^[\w-]+\.(jpg|png|webp)$/.test(fn)){res.writeHead(404);return res.end('not found')}
    const fp2=path.join(IMGDIR,fn);
    if(!fs.existsSync(fp2)){res.writeHead(404);return res.end('not found')}
    res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'public, max-age=86400'});
    return res.end(fs.readFileSync(fp2));
  }
  // static (index, privacy.html, terms.html, logo)
  const file=p==='/'?'index.html':p==='/for-trucks'?'for-trucks.html':p.slice(1);
  const fp=path.join(__dirname,'public',file);
  if(!fp.startsWith(path.join(__dirname,'public'))||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){
    res.writeHead(200,{'Content-Type':'text/html'});return res.end(fs.readFileSync(path.join(__dirname,'public','index.html')));
  }
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
  res.writeHead(200,{'Content-Type':types[path.extname(fp)]||'application/octet-stream'});res.end(fs.readFileSync(fp));
});
server.listen(PORT,()=>console.log(`TruckHop ${BUILD} on http://localhost:${PORT}`));
