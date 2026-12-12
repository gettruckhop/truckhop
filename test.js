// End-to-end test against a running server (PORT env, default 4173).
const B=`http://localhost:${process.env.PORT||4173}`;
async function j(p,o){const r=await fetch(B+p,o);return{status:r.status,data:await r.json()}}
(async()=>{let pass=0,fail=0;const ok=(n,c)=>{console.log((c?'PASS':'FAIL')+' '+n);c?pass++:fail++};
 const trucks=await j('/api/trucks');ok('10 trucks',trucks.data.trucks.length===10);
 ok('2 live, 8 coming soon',trucks.data.trucks.filter(t=>t.live).length===2);
 const soon=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'smokin-q',name:'X',idempotencyKey:'t-soon',items:[{name:'x',qty:1}]})});
 ok('coming-soon cannot order',soon.status===403);
 const key='test-'+Date.now();
 const order=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'la-cocina',name:'Vision QA',payMode:'sandbox-card',idempotencyKey:key,items:[{name:'Al Pastor Tacos (3)',qty:1},{name:'Agua Fresca',qty:1}]})});
 ok('sandbox order created',order.status===201);
 ok('paid-sandbox',order.data.order?.payment.status==='paid-sandbox');
 ok('direct charge mode',order.data.order?.payment.mode==='direct-charge-sandbox');
 const dup=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'la-cocina',name:'Vision QA',payMode:'sandbox-card',idempotencyKey:key,items:[{name:'Al Pastor Tacos (3)',qty:1}]})});
 ok('idempotent duplicate returns same order',dup.data.order?.id===order.data.order.id);
 const q=await j('/api/orders?truck=la-cocina');
 ok('exactly once in operator queue',q.data.orders.filter(o=>o.id===order.data.order.id).length===1);
 let o=order.data.order;
 for(const s of ['preparing','ready','picked_up']){
   const r=await j(`/api/orders/${o.id}/advance`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
   ok('advance to '+s,r.data.order.status===s);}
 const st=await j('/api/status/'+o.code);ok('guest status by code, no sign-in',st.data.order.status==='picked_up');
 const crab=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'crab-trap',name:'Darren Demo',payMode:'sandbox-card',idempotencyKey:'test-crab-'+Date.now(),items:[{name:'Shrimp Box',qty:1}]})});
 ok('Crab Trap sandbox order (platform, no connected acct yet)',crab.status===201&&crab.data.order.payment.status==='paid-sandbox');
 const smsOrder=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'crab-trap',name:'SMS QA',payMode:'sandbox-card',idempotencyKey:'test-sms-'+Date.now(),phone:'(214) 555-0123',smsOptIn:true,lang:'es',items:[{name:'Shrimp Box',qty:1}]})});
 ok('SMS order created, phone masked in API',smsOrder.status===201&&smsOrder.data.order.phoneMasked==='•••0123'&&!smsOrder.data.order.phone);
 const badPhone=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'crab-trap',name:'X',idempotencyKey:'test-badphone-'+Date.now(),phone:'123',smsOptIn:true,items:[{name:'Shrimp Box',qty:1}]})});
 ok('invalid phone rejected',badPhone.status===400);
 const noOpt=await j('/api/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({truckId:'crab-trap',name:'X',idempotencyKey:'test-noopt-'+Date.now(),phone:'2145550123',smsOptIn:false,items:[{name:'Shrimp Box',qty:1}]})});
 ok('phone without opt-in rejected',noOpt.status===400);
 for(const s of ['preparing','ready','picked_up']) await j(`/api/orders/${smsOrder.data.order.id}/advance`,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
 await new Promise(r=>setTimeout(r,500));
 const smsSt=await j('/api/status/'+smsOrder.data.order.code);
 const log=smsSt.data.order.smsLog||[];
 ok('4 simulated SMS logged (new/preparing/ready/picked_up)',log.length===4&&log.every(e=>e.status==='simulated'));
 ok('first SMS ES + STOP + code + link',/Pedido confirmado/.test(log[0]?.body||'')&&/STOP/.test(log[0]?.body||'')&&log[0].body.includes(smsOrder.data.order.code)&&log[0].body.includes('truckhop.onrender.com'));
 ok('ready SMS says LISTO',/LISTO/.test(log[2]?.body||''));
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
