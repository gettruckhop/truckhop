// End-to-end test against a running server (PORT env, default 4173).
const B=`http://localhost:${process.env.PORT||4173}`;
async function j(p,o){const r=await fetch(B+p,o);let data={};try{data=await r.json()}catch(e){}return{status:r.status,data}}
const post=(p,body,token)=>j(p,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
(async()=>{let pass=0,fail=0;const ok=(n,c)=>{console.log((c?'PASS':'FAIL')+' '+n);c?pass++:fail++};
 const trucks=await j('/api/trucks');ok('10 trucks',trucks.data.trucks.length===10);
 ok('2 live, 8 coming soon',trucks.data.trucks.filter(t=>t.live).length===2);
 // --- Operator access v1 ---
 const noAuth=await j('/api/orders?truck=la-cocina');
 ok('operator queue requires sign-in (401)',noAuth.status===401);
 const wrongPin=await post('/api/operator/signin',{truckId:'la-cocina',pin:'0000'});
 ok('wrong PIN rejected (401)',wrongPin.status===401);
 const cocinaOwner=await post('/api/operator/signin',{truckId:'la-cocina',pin:'9154'});
 ok('owner sign-in',cocinaOwner.status===200&&cocinaOwner.data.role==='owner'&&!!cocinaOwner.data.token);
 const cocinaCrew=await post('/api/operator/signin',{truckId:'la-cocina',pin:'1357'});
 ok('crew sign-in',cocinaCrew.status===200&&cocinaCrew.data.role==='crew');
 const crabOwner=await post('/api/operator/signin',{truckId:'crab-trap',pin:'7319'});
 ok('crab owner sign-in',crabOwner.status===200&&crabOwner.data.role==='owner');
 const me=await j('/api/operator/me',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('me returns truck+role',me.data.truckId==='la-cocina'&&me.data.role==='crew');
 const crewSettings=await j('/api/operator/settings',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('crew cannot owner settings (403)',crewSettings.status===403);
 const ownerSettings=await j('/api/operator/settings',{headers:{Authorization:'Bearer '+cocinaOwner.data.token}});
 ok('owner settings stub OK',ownerSettings.status===200&&ownerSettings.data.truckId==='la-cocina');
 const crossTruck=await j('/api/orders?truck=crab-trap',{headers:{Authorization:'Bearer '+cocinaOwner.data.token}});
 ok('cross-truck queue blocked (403)',crossTruck.status===403);
 const crossPause=await post('/api/pause',{truckId:'crab-trap',paused:true},cocinaOwner.data.token);
 ok('cross-truck pause blocked (403)',crossPause.status===403);
 // --- Orders (guest public, operator scoped) ---
 const soon=await post('/api/orders',{truckId:'smokin-q',name:'X',idempotencyKey:'t-soon',items:[{name:'x',qty:1}]});
 ok('coming-soon cannot order',soon.status===403);
 const key='test-'+Date.now();
 const order=await post('/api/orders',{truckId:'la-cocina',name:'Vision QA',payMode:'sandbox-card',idempotencyKey:key,items:[{name:'Al Pastor Tacos (3)',qty:1},{name:'Agua Fresca',qty:1}]});
 ok('sandbox order created',order.status===201);
 ok('paid-sandbox',order.data.order?.payment.status==='paid-sandbox');
 ok('direct charge mode',order.data.order?.payment.mode==='direct-charge-sandbox');
 const dup=await post('/api/orders',{truckId:'la-cocina',name:'Vision QA',payMode:'sandbox-card',idempotencyKey:key,items:[{name:'Al Pastor Tacos (3)',qty:1}]});
 ok('idempotent duplicate returns same order',dup.data.order?.id===order.data.order.id);
 const q=await j('/api/orders?truck=la-cocina',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('exactly once in operator queue (crew)',q.data.orders.filter(o=>o.id===order.data.order.id).length===1);
 const advNoAuth=await post(`/api/orders/${order.data.order.id}/advance`,{});
 ok('advance requires sign-in (401)',advNoAuth.status===401);
 const advCross=await post(`/api/orders/${order.data.order.id}/advance`,{},crabOwner.data.token);
 ok('cross-truck advance blocked (403)',advCross.status===403);
 let o=order.data.order;
 for(const s of ['preparing','ready','picked_up']){
   const r=await post(`/api/orders/${o.id}/advance`,{},cocinaCrew.data.token);
   ok('advance to '+s,r.data.order.status===s);}
 const st=await j('/api/status/'+o.code);ok('guest status by code, no sign-in',st.data.order.status==='picked_up');
 const crab=await post('/api/orders',{truckId:'crab-trap',name:'Darren Demo',payMode:'sandbox-card',idempotencyKey:'test-crab-'+Date.now(),items:[{name:'Shrimp Box',qty:1}]});
 ok('Crab Trap sandbox order (platform, no connected acct yet)',crab.status===201&&crab.data.order.payment.status==='paid-sandbox');
 // --- Sold out ---
 const so=await post('/api/operator/soldout',{item:'Elote',soldOut:true},cocinaCrew.data.token);
 ok('crew marks sold out',so.status===200&&so.data.soldOut.includes('Elote'));
 const soOrder=await post('/api/orders',{truckId:'la-cocina',name:'X',idempotencyKey:'test-so-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('sold-out item order rejected (400)',soOrder.status===400&&/sold out/.test(soOrder.data.error));
 const trucks2=await j('/api/trucks');
 ok('sold out visible to guests',trucks2.data.trucks.find(t=>t.id==='la-cocina').soldOut.includes('Elote'));
 const soOff=await post('/api/operator/soldout',{item:'Elote',soldOut:false},cocinaCrew.data.token);
 ok('sold out cleared',soOff.status===200&&!soOff.data.soldOut.includes('Elote'));
 // --- Close intake ---
 const close=await post('/api/operator/intake',{closed:true},cocinaCrew.data.token);
 ok('crew closes intake',close.status===200&&close.data.closed===true);
 const closedOrder=await post('/api/orders',{truckId:'la-cocina',name:'X',idempotencyKey:'test-closed-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('closed intake rejects order (403 EN/ES)',closedOrder.status===403&&!!closedOrder.data.errorEs);
 const reopen=await post('/api/operator/intake',{closed:false},cocinaOwner.data.token);
 ok('reopen intake',reopen.status===200&&reopen.data.closed===false);
 // --- SMS ---
 const smsOrder=await post('/api/orders',{truckId:'crab-trap',name:'SMS QA',payMode:'sandbox-card',idempotencyKey:'test-sms-'+Date.now(),phone:'(214) 555-0123',smsOptIn:true,lang:'es',items:[{name:'Shrimp Box',qty:1}]});
 ok('SMS order created, phone masked in API',smsOrder.status===201&&smsOrder.data.order.phoneMasked==='•••0123'&&!smsOrder.data.order.phone);
 const badPhone=await post('/api/orders',{truckId:'crab-trap',name:'X',idempotencyKey:'test-badphone-'+Date.now(),phone:'123',smsOptIn:true,items:[{name:'Shrimp Box',qty:1}]});
 ok('invalid phone rejected',badPhone.status===400);
 const noOpt=await post('/api/orders',{truckId:'crab-trap',name:'X',idempotencyKey:'test-noopt-'+Date.now(),phone:'2145550123',smsOptIn:false,items:[{name:'Shrimp Box',qty:1}]});
 ok('phone without opt-in rejected',noOpt.status===400);
 for(const s of ['preparing','ready','picked_up']) await post(`/api/orders/${smsOrder.data.order.id}/advance`,{},crabOwner.data.token);
 await new Promise(r=>setTimeout(r,500));
 const smsSt=await j('/api/status/'+smsOrder.data.order.code);
 const log=smsSt.data.order.smsLog||[];
 ok('4 simulated SMS logged (new/preparing/ready/picked_up)',log.length===4&&log.every(e=>e.status==='simulated'));
 ok('first SMS ES + STOP + code + link',/Pedido confirmado/.test(log[0]?.body||'')&&/STOP/.test(log[0]?.body||'')&&log[0].body.includes(smsOrder.data.order.code)&&log[0].body.includes('truckhop.onrender.com'));
 ok('ready SMS says LISTO',/LISTO/.test(log[2]?.body||''));
 // --- Legal pages + signout ---
 for(const page of ['/privacy.html','/terms.html']){
   const r=await fetch(B+page);const html=await r.text();
   ok(page+' serves 200 with TruckHop/ElyriaSoft',r.status===200&&/TruckHop/.test(html)&&/ElyriaSoft/.test(html));}
 const out=await post('/api/operator/signout',{},cocinaCrew.data.token);
 const meAfter=await j('/api/operator/me',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('signout kills session',out.status===200&&meAfter.status===401);
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
