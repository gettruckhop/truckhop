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

 // --- Crab Trap DoorDash-synced data (Dec 12, 2026) ---
 const crabTruck=trucks.data.trucks.find(t=>t.id==='crab-trap');
 ok('Crab Trap name/address/phone/rating',crabTruck.name==='The Crab Trap Dallas (Forney)'&&crabTruck.address==='7200 FM 741, Forney, TX 75126'&&crabTruck.phone==='(972) 755-9787'&&crabTruck.rating==='4.8'&&crabTruck.reviews===56);
 ok('Crab Trap categories',JSON.stringify(crabTruck.categories)===JSON.stringify(['Most Ordered','Boxes','Trays','By The Pound','Extras']));
 const price=n=>crabTruck.menu.find(m=>m.name===n)?.price;
 ok('Box prices synced',price('Crab Box')===38.50&&price('Lobster Box')===43&&price('Sides Only')===18.50&&price('Crab And Shrimp Box')===33&&price('Shrimp Box')===28);
 ok('Tray prices synced',price('Crab Tray')===220&&price('Shrimp Tray')===160&&price('Crab And Shrimp Tray')===190);
 ok('By-the-pound prices synced',price('1 lb Crab')===29.50&&price('1 lb Shrimp')===24.50&&price('1/2 lb Shrimp')===13&&price('1/2 lb Crab')===15.50);
 ok('Extras prices synced',price('Potatoes (2)')===5.50&&price('Sausage')===6&&price('Eggs (3)')===6&&price('Corn (2)')===3&&price('Lobster Tail')===15);
 ok('every Crab item has cat/desc/img/label',crabTruck.menu.every(m=>m.cat&&m.desc&&m.img&&m.label));
 ok('unique item keys despite duplicate labels',new Set(crabTruck.menu.map(m=>m.name)).size===crabTruck.menu.length&&crabTruck.menu.filter(m=>m.label==='Crab').length===2);
 ok('best-seller badges',crabTruck.menu.find(m=>m.name==='Crab And Shrimp Box').badge==='#2 Best seller'&&crabTruck.menu.find(m=>m.name==='1/2 lb Shrimp').badge==='#3 Best seller');
 ok('featured = Crab And Shrimp, 1 lb Crab, Crab, 1 lb Shrimp',JSON.stringify(crabTruck.menu.filter(m=>m.featured).map(m=>m.label).sort())===JSON.stringify(['1 lb Crab','1 lb Shrimp','Crab','Crab And Shrimp']));
 ok('structured hours Thu-Sun',JSON.stringify(crabTruck.hoursByDay)===JSON.stringify([[12,16],null,null,null,[12,16],[16,20],[16,20]]));
 const boxOrder=await post('/api/orders',{truckId:'crab-trap',name:'Box QA',payMode:'sandbox-card',idempotencyKey:'test-box-'+Date.now(),items:[{name:'Crab And Shrimp Box',qty:1},{name:'Crab Tray',qty:1}]});
 ok('Box + Tray order resolves unique prices ($33+$220)',boxOrder.status===201&&boxOrder.data.order.subtotal===253&&boxOrder.data.order.items[0].name==='Crab And Shrimp'&&boxOrder.data.order.items[1].cat==='Trays');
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
 // --- Owner dashboard / KDS (Dec 12, 2026) ---
 const statsCrew=await j('/api/operator/stats',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('crew cannot stats (403)',statsCrew.status===403);
 const stats=await j('/api/operator/stats',{headers:{Authorization:'Bearer '+cocinaOwner.data.token}});
 ok('owner stats OK',stats.status===200&&stats.data.truckId==='la-cocina');
 ok('stats today sales/orders/avg',stats.data.today.orders>=1&&stats.data.today.sales>0&&stats.data.today.avgTicket>0);
 ok('stats last7 = 7 days',Array.isArray(stats.data.last7)&&stats.data.last7.length===7&&stats.data.last7[6].orders===stats.data.today.orders);
 ok('stats top items + recent',stats.data.topItems.length>=1&&stats.data.topItems[0].qty>=1&&stats.data.recent.length>=1);
 const patch=(p,body,token)=>j(p,{method:'PATCH',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const priceCrew=await patch('/api/operator/menu-price',{item:'Elote',price:9.99},cocinaCrew.data.token);
 ok('crew cannot edit price (403)',priceCrew.status===403);
 const priceSet=await patch('/api/operator/menu-price',{item:'Elote',price:9.99},cocinaOwner.data.token);
 ok('owner price override set',priceSet.status===200&&priceSet.data.price===9.99);
 const trucks3=await j('/api/trucks');
 ok('override visible customer side',trucks3.data.trucks.find(t=>t.id==='la-cocina').menu.find(m=>m.name==='Elote').price===9.99);
 const priceOrder=await post('/api/orders',{truckId:'la-cocina',name:'Price QA',idempotencyKey:'test-price-'+Date.now(),items:[{name:'Elote',qty:2}]});
 ok('order pricing uses override ($9.99x2)',priceOrder.status===201&&priceOrder.data.order.subtotal===19.98&&priceOrder.data.order.items[0].price===9.99);
 const priceBad=await patch('/api/operator/menu-price',{item:'Elote',price:0},cocinaOwner.data.token);
 ok('invalid price rejected (400)',priceBad.status===400);
 const priceReset=await patch('/api/operator/menu-price',{item:'Elote',price:null},cocinaOwner.data.token);
 const trucks4=await j('/api/trucks');
 ok('price reset restores menu price',priceReset.status===200&&trucks4.data.trucks.find(t=>t.id==='la-cocina').menu.find(m=>m.name==='Elote').price===5.99);
 const tplCrew=await post('/api/operator/template',{template:'bold'},cocinaCrew.data.token);
 ok('crew cannot set template (403)',tplCrew.status===403);
 const tplSet=await post('/api/operator/template',{template:'bold'},cocinaOwner.data.token);
 const trucks5=await j('/api/trucks');
 ok('template persists to customer payload',tplSet.status===200&&trucks5.data.trucks.find(t=>t.id==='la-cocina').template==='bold');
 const tplBad=await post('/api/operator/template',{template:'neon'},cocinaOwner.data.token);
 ok('unknown template rejected (400)',tplBad.status===400);
 await post('/api/operator/template',{template:'classic'},cocinaOwner.data.token);
 const recall=await post(`/api/orders/${o.id}/advance`,{to:'ready'},cocinaCrew.data.token);
 ok('recall picked_up -> ready (crew)',recall.status===200&&recall.data.order.status==='ready');
 const rebump=await post(`/api/orders/${o.id}/advance`,{},cocinaCrew.data.token);
 ok('re-bump after recall -> picked_up',rebump.data.order.status==='picked_up');
 // --- Legal pages + signout ---
 for(const page of ['/privacy.html','/terms.html']){
   const r=await fetch(B+page);const html=await r.text();
   ok(page+' serves 200 with TruckHop/ElyriaSoft',r.status===200&&/TruckHop/.test(html)&&/ElyriaSoft/.test(html));}
 const out=await post('/api/operator/signout',{},cocinaCrew.data.token);
 const meAfter=await j('/api/operator/me',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('signout kills session',out.status===200&&meAfter.status===401);
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
