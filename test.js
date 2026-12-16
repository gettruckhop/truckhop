// End-to-end test against a running server (PORT env, default 4173).
const B=`http://localhost:${process.env.PORT||4173}`;
async function j(p,o){const r=await fetch(B+p,o);let data={};try{data=await r.json()}catch(e){}return{status:r.status,data}}
const post=(p,body,token)=>j(p,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
(async()=>{let pass=0,fail=0;const ok=(n,c)=>{console.log((c?'PASS':'FAIL')+' '+n);c?pass++:fail++};
 const trucks=await j('/api/trucks');ok('11 trucks',trucks.data.trucks.length===11);
 ok('8 live, 3 coming soon',trucks.data.trucks.filter(t=>t.live).length===8);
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
 const soon=await post('/api/orders',{truckId:'olive-ember',name:'X',idempotencyKey:'t-soon',items:[{name:'x',qty:1}]});
 ok('coming-soon cannot order',soon.status===403);
 const key='test-'+Date.now();
 const order=await post('/api/orders',{truckId:'la-cocina',name:'Vision QA',payMode:'sandbox-card',idempotencyKey:key,items:[{name:'Al Pastor Tacos (3)',qty:1},{name:'Agua Fresca',qty:1}]});
 ok('sandbox order created',order.status===201);
 ok('paid-sandbox',order.data.order?.payment.status==='paid-sandbox');
 ok('default demo mode simulated + labeled',order.data.order?.payment.mode==='demo-sandbox-simulated'&&order.data.order.payment.simulated===true);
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
 // --- Formula 1 Tacos (Dec 12, 2026) ---
 const f1=trucks.data.trucks.find(t=>t.id==='formula-1');
 ok('Formula 1 live, Mesquite address/phone, Spanish-first, both pay modes',
   !!f1&&f1.live===true&&f1.address==='1919 W Scyene Rd, Mesquite, TX'&&f1.phone==='(210) 762-7521'
   &&f1.defaultLang==='es'&&f1.paymentMode==='both'&&f1.prep===14);
 ok('Formula 1 categories',JSON.stringify(f1.categories)===JSON.stringify(['Most Ordered','Tacos','Antojitos']));
 const fp=n=>f1.menu.find(m=>m.name===n)?.price;
 ok('Formula 1 known prices only',fp('Quesabirrias')===14.99&&fp('Hamburguesas Mex')===13.99
   &&fp('Quesadillas')===12.98&&fp('Gorditas')===10.99&&fp('Tortas')===11.99
   &&fp('Tacos de Trompo (10)')===18.99&&fp('Tacos de Trompo (25)')===33.99);
 ok('Formula 1 unknown prices are null Ask/Pregunta, not invented',
   ['Taco Plate','Burritos','Campechanas','Ratones','Hot Dogs','Torta de Milanesa','Wings','Fajita Nachos','Flautas']
   .every(n=>{const m=f1.menu.find(x=>x.name===n);return m&&m.price===null&&m.askOnly===true}));
 ok('Formula 1 featured = 5 order.online featured + trompo especial',
   JSON.stringify(f1.menu.filter(m=>m.featured).map(m=>m.name).sort())
   ===JSON.stringify(['Gorditas','Hamburguesas Mex','Quesabirrias','Quesadillas','Tacos de Trompo (10)','Tortas']));
 ok('Formula 1 online hours 12:30-23:39 daily',
   f1.hoursByDay.length===7&&f1.hoursByDay.every(h=>h[0]===12.5&&h[1]===23.65));
 const f1Owner=await post('/api/operator/signin',{truckId:'formula-1',pin:'6476'});
 ok('Formula 1 owner PIN sign-in (seed-merged)',f1Owner.status===200&&f1Owner.data.role==='owner');
 const f1Crew=await post('/api/operator/signin',{truckId:'formula-1',pin:'7675'});
 ok('Formula 1 crew PIN sign-in',f1Crew.status===200&&f1Crew.data.role==='crew');
 const f1Order=await post('/api/orders',{truckId:'formula-1',name:'F1 QA',payMode:'pay-at-pickup',lang:'es',
   idempotencyKey:'test-f1-'+Date.now(),items:[{name:'Quesabirrias',qty:1},{name:'Tacos de Trompo (10)',qty:1}]});
 ok('Formula 1 pay-at-pickup order, server pricing ($14.99+$18.99)',
   f1Order.status===201&&f1Order.data.order.subtotal===33.98&&f1Order.data.order.payment.status==='due-at-pickup');
 const f1Ask=await post('/api/orders',{truckId:'formula-1',name:'X',idempotencyKey:'test-f1ask-'+Date.now(),
   items:[{name:'Burritos',qty:1}]});
 ok('Ask/Pregunta item order rejected EN/ES (400)',f1Ask.status===400&&/ask the truck/.test(f1Ask.data.error)&&!!f1Ask.data.errorEs);
 const f1Cross=await j('/api/orders?truck=formula-1',{headers:{Authorization:'Bearer '+crabOwner.data.token}});
 ok('cross-truck into Formula 1 queue blocked (403)',f1Cross.status===403);
 // --- Chick-N-Headz (Dec 12, 2026) ---
 const chick=trucks.data.trucks.find(t=>t.id==='chick-n-headz');
 ok('Chick-N-Headz live, Forney address/phone, both pay modes, prep 30',
   !!chick&&chick.live===true&&chick.address==='11142 I-20, Forney, TX 75126'
   &&chick.phone==='(972) 520-4635'&&chick.paymentMode==='both'&&chick.prep===30);
 ok('Chick-N-Headz categories',JSON.stringify(chick.categories)
   ===JSON.stringify(['Most Ordered','Wings','Tenders','Catfish','Cornbread Bowl','Sides','Drinks','Catering']));
 const cp=n=>chick.menu.find(m=>m.name===n)?.price;
 ok('Chick wing prices synced',cp('4pc Wing and Fries')===13.99&&cp('10 Wings & Fries')===34.99
   &&cp('2pc Wing and Fries')===9.99&&cp('20 Wings and Fries')===69.99
   &&cp('3pc Wing and Fries')===11.99&&cp('1pc Wing')===2.99);
 ok('Chick tender prices synced',cp('3pc Tender and Fries')===12.99&&cp('5pc Tenders and Fries')===18.99
   &&cp('10 Tenders and Fries')===29.99&&cp('20pc Tenders')===54.99&&cp('1pc Tender')===2.49);
 ok('Chick catfish/cornbread/sides/drinks prices',cp('10pc Catfish and Fries')===45.99
   &&cp('20pc Catfish and Fries')===85.99&&cp('1pc Fish')===4.49
   &&cp('Cornbread Soul Bowl w/Wings')===22.99&&cp('Cornbread w/Fish')===27.99
   &&cp('French Fries')===4.49&&cp('Pepper')===0.50&&cp('Can Soda')===1.49);
 ok('Chick catering preorder prices + badges',cp('20 Wings (Catering)')===52
   &&cp('Peach Cobbler (Catering)')===45&&cp('Soul Rolls Dozen (Catering)')===72
   &&cp('Mac and Chz Half (Catering)')===45
   &&chick.menu.filter(m=>m.cat==='Catering').every(m=>m.badge==='Catering preorder'&&/Dec 19/.test(m.desc)));
 ok('Chick featured = 6 Square Most Popular',
   JSON.stringify(chick.menu.filter(m=>m.featured).map(m=>m.name).sort())
   ===JSON.stringify(['10 Wings & Fries','20 Wings and Fries','2pc Wing and Fries',
     '3pc Tender and Fries','3pc Wing and Fries','4pc Wing and Fries'])
   &&chick.menu.filter(m=>m.most).length===6);
 ok('Chick side-swap note in combo descriptions',
   /swap Yams \/ Collard Greens \/ Mac \+\$1/.test(chick.menu.find(m=>m.name==='4pc Wing and Fries').desc));
 ok('Chick hours Tue-Sat 1:50-7:59 PM, Sun/Mon closed',
   chick.hoursByDay[0]===null&&chick.hoursByDay[1]===null
   &&chick.hoursByDay.slice(2).every(h=>h[0]===13.833&&h[1]===19.983));
 ok('Chick unique item keys, every item cat/desc/label',
   new Set(chick.menu.map(m=>m.name)).size===chick.menu.length
   &&chick.menu.every(m=>m.cat&&m.desc&&m.label));
 const chickOwner=await post('/api/operator/signin',{truckId:'chick-n-headz',pin:'5284'});
 ok('Chick owner PIN sign-in (seed-merged)',chickOwner.status===200&&chickOwner.data.role==='owner');
 const chickCrew=await post('/api/operator/signin',{truckId:'chick-n-headz',pin:'9147'});
 ok('Chick crew PIN sign-in',chickCrew.status===200&&chickCrew.data.role==='crew');
 const chickOrder=await post('/api/orders',{truckId:'chick-n-headz',name:'Chick QA',payMode:'pay-at-pickup',
   idempotencyKey:'test-chick-'+Date.now(),items:[{name:'4pc Wing and Fries',qty:1},{name:'Can Soda',qty:1}]});
 ok('Chick pay-at-pickup order, server pricing ($13.99+$1.49)',
   chickOrder.status===201&&chickOrder.data.order.subtotal===15.48
   &&chickOrder.data.order.payment.status==='due-at-pickup');
 const chickCatering=await post('/api/orders',{truckId:'chick-n-headz',name:'Catering QA',payMode:'sandbox-card',
   idempotencyKey:'test-chickcat-'+Date.now(),items:[{name:'Peach Cobbler (Catering)',qty:1}]});
 ok('Chick catering sandbox order, label + cat stored',
   chickCatering.status===201&&chickCatering.data.order.subtotal===45
   &&chickCatering.data.order.items[0].name==='Peach Cobbler'
   &&chickCatering.data.order.items[0].cat==='Catering');
 const chickCross=await j('/api/orders?truck=chick-n-headz',{headers:{Authorization:'Bearer '+crabOwner.data.token}});
 ok('cross-truck into Chick queue blocked (403)',chickCross.status===403);
 // --- Don Leon Tacos (Dec 12, 2026) ---
 const dl=trucks.data.trucks.find(t=>t.id==='don-leon');
 ok('Don Leon live, Forney address/phone/rating, Spanish-first, both pay',
   !!dl&&dl.live===true&&dl.address==='7200 FM 741, Forney, TX 75126'
   &&dl.phone==='(469) 655-2734'&&dl.rating==='4.7'&&dl.reviews===49
   &&dl.defaultLang==='es'&&dl.paymentMode==='both');
 ok('Don Leon categories',JSON.stringify(dl.categories)
   ===JSON.stringify(['Most Ordered','Tacos','Quesabirria','Quesadillas, Burritos & Tortas','Sides & Drinks']));
 const dp=n=>dl.menu.find(m=>m.name===n)?.price;
 ok('Don Leon taco prices (direct)',dp('Street Taco Chicken')===2.75&&dp('Street Taco Pastor')===2.75
   &&dp('Street Taco Beefsteak')===2.75&&dp('Street Taco Birria')===2.99
   &&dp('3 Tacos Plate')===11.99&&dp('5 Tacos Plate')===14.99);
 ok('Don Leon quesabirria prices',dp('Quesabirria (1)')===3.99
   &&dp('Quesabirria (2) Plate')===11.49&&dp('Quesabirria (3) Plate')===14.99);
 ok('Don Leon quesadilla/burrito/torta prices',dp('Quesadilla Chicken')===11.99
   &&dp('Quesadilla Pastor')===11.99&&dp('Quesadilla Beefsteak')===11.99
   &&dp('Quesadilla Birria')===14.99&&dp('Burrito')===10.99
   &&dp('Torta with Fries')===13.99&&dp('Birria Torta')===14.99);
 ok('Don Leon sides/drinks prices',dp('Elote')===5.75&&dp('Kids Nuggets')===8.99
   &&dp('Kids Quesadilla')===7.99&&dp('Rice')===3.99&&dp('Beans')===3.99
   &&dp('Fries')===2.99&&dp('Churros Cajeta (2 pc)')===3.49&&dp('Consommé')===1.50
   &&dp('Mexican Coke')===3.99&&dp('Jarritos')===3.25&&dp('Water')===1.50);
 ok('Don Leon featured = quesabirria 3, 5 tacos, pastor, burrito',
   JSON.stringify(dl.menu.filter(m=>m.featured).map(m=>m.name).sort())
   ===JSON.stringify(['5 Tacos Plate','Burrito','Quesabirria (3) Plate','Street Taco Pastor']));
 ok('Don Leon hours Tue-Thu 11:30-8, Fri-Sat 11:30-8:30, Sun 12-7, Mon closed',
   JSON.stringify(dl.hoursByDay)===JSON.stringify([[12,19],null,[11.5,20],[11.5,20],[11.5,20],[11.5,20.5],[11.5,20.5]]));
 ok('Don Leon unique keys, every item cat/desc/img/label',
   new Set(dl.menu.map(m=>m.name)).size===dl.menu.length
   &&dl.menu.every(m=>m.cat&&m.desc&&m.img&&m.label));
 const dlOwner=await post('/api/operator/signin',{truckId:'don-leon',pin:'4827'});
 ok('Don Leon owner PIN sign-in (seed-merged)',dlOwner.status===200&&dlOwner.data.role==='owner');
 const dlCrew=await post('/api/operator/signin',{truckId:'don-leon',pin:'6193'});
 ok('Don Leon crew PIN sign-in',dlCrew.status===200&&dlCrew.data.role==='crew');
 const dlOrder=await post('/api/orders',{truckId:'don-leon',name:'DL QA',payMode:'pay-at-pickup',lang:'es',
   idempotencyKey:'test-dl-'+Date.now(),items:[{name:'Quesabirria (3) Plate',qty:1},{name:'Jarritos',qty:1}]});
 ok('Don Leon pay-at-pickup order, server pricing ($14.99+$3.25)',
   dlOrder.status===201&&dlOrder.data.order.subtotal===18.24
   &&dlOrder.data.order.payment.status==='due-at-pickup'
   &&dlOrder.data.order.items[0].cat==='Quesabirria');
 const dlCross=await j('/api/orders?truck=don-leon',{headers:{Authorization:'Bearer '+crabOwner.data.token}});
 ok('cross-truck into Don Leon queue blocked (403)',dlCross.status===403);

 // --- Jamaica Mike Cuisine (Dec 12, 2026) ---
 const jm=trucks.data.trucks.find(t=>t.id==='jamaica-mike');
 ok('Jamaica Mike live, Forney address/phone/rating, EN default, both pay',
   !!jm&&jm.live===true&&jm.address==='7200 FM 741, Forney, TX 75126'
   &&jm.phone==='(325) 829-7590'&&jm.rating==='3.8'&&jm.reviews===90
   &&!jm.defaultLang&&jm.paymentMode==='both');
 ok('Jamaica Mike categories',JSON.stringify(jm.categories)
   ===JSON.stringify(['Most Ordered','Mains','Done to Order','Sides','Drinks']));
 const jp=n=>jm.menu.find(m=>m.name===n)?.price;
 ok('Jamaica Mike DoorDash prices',jp('Jamaican Beef Patty')===5&&jp('Oxtails')===30
   &&jp('Jerk Chicken')===22.50&&jp('Fry Plantain')===5&&jp('Coco Bread')===5
   &&jp('Homemade Lemonade')===4&&jp('Fry Dumpling')===4&&jp('Cabbage')===5
   &&jp('Smoked Turkey Leg')===15&&jp('Callaloo Dinner')===23
   &&jp('Escovitch Fried Snapper')===32&&jp('Ackee Dinner')===23);
 ok('Jamaica Mike Ask items price null', ['Curry Goat','Curry Chicken','Brown Stew Chicken','Jerk Pork','Sorrel']
   .every(n=>jm.menu.find(m=>m.name===n)?.price===null));
 ok('Jamaica Mike featured = oxtails/jerk/patty/turkey',
   JSON.stringify(jm.menu.filter(m=>m.featured).map(m=>m.name).sort())
   ===JSON.stringify(['Jamaican Beef Patty','Jerk Chicken','Oxtails','Smoked Turkey Leg']));
 ok('Jamaica Mike hours Tue-Sun 11-8, Mon closed',
   JSON.stringify(jm.hoursByDay)===JSON.stringify([[11,20],null,[11,20],[11,20],[11,20],[11,20],[11,20]]));
 ok('Jamaica Mike unique keys, every item cat/desc/label',
   new Set(jm.menu.map(m=>m.name)).size===jm.menu.length
   &&jm.menu.every(m=>m.cat&&m.desc&&m.label));
 const jmOwner=await post('/api/operator/signin',{truckId:'jamaica-mike',pin:'7351'});
 ok('Jamaica Mike owner PIN sign-in (seed-merged)',jmOwner.status===200&&jmOwner.data.role==='owner');
 const jmCrew=await post('/api/operator/signin',{truckId:'jamaica-mike',pin:'1948'});
 ok('Jamaica Mike crew PIN sign-in',jmCrew.status===200&&jmCrew.data.role==='crew');
 const jmOrder=await post('/api/orders',{truckId:'jamaica-mike',name:'JM QA',payMode:'pay-at-pickup',
   idempotencyKey:'test-jm-'+Date.now(),items:[{name:'Oxtails',qty:1},{name:'Jamaican Beef Patty',qty:1}]});
 ok('Jamaica Mike pay-at-pickup order, server pricing ($30+$5)',
   jmOrder.status===201&&jmOrder.data.order.subtotal===35
   &&jmOrder.data.order.payment.status==='due-at-pickup');
 const jmAsk=await post('/api/orders',{truckId:'jamaica-mike',name:'JM QA',payMode:'pay-at-pickup',
   idempotencyKey:'test-jmask-'+Date.now(),items:[{name:'Curry Goat',qty:1}]});
 ok('Jamaica Mike Ask item order rejected (400)',jmAsk.status===400&&/ask the truck/.test(jmAsk.data.error));
 const jmCross=await j('/api/orders?truck=jamaica-mike',{headers:{Authorization:'Bearer '+crabOwner.data.token}});
 ok('cross-truck into Jamaica Mike queue blocked (403)',jmCross.status===403);

 // --- 53 Craft Barbecue (Dec 12, 2026) ---
 const bbq=trucks.data.trucks.find(t=>t.id==='53-craft');
 ok('53 Craft live, Forney address/phone, both pay',!!bbq&&bbq.live===true
   &&bbq.address==='7200 FM 741, Forney, TX 75126'&&bbq.phone==='(214) 709-6000'&&bbq.paymentMode==='both');
 ok('53 Craft categories',JSON.stringify(bbq.categories)
   ===JSON.stringify(['Most Ordered','Plates & Platters','Meats','Sides','Sandwiches & Potatoes','Desserts & Drinks']));
 const bp=n=>bbq.menu.find(m=>m.name===n)?.price;
 ok('53 Craft direct prices',bp('53 Sampler')===48&&bp('Skeeter')===75&&bp('Prime Brisket (1/2 lb)')===19
   &&bp('Pork Spare Ribs (1/2 lb)')===14&&bp('Turkey Breast (1/2 lb)')===15
   &&bp('Pork Belly Burnt Ends (1/2 lb)')===16.50&&bp('Half Chicken')===12&&bp('Sausage Link')===7.50
   &&bp('Mac & Cheese')===4.75&&bp('Mississippi Yam')===8.50&&bp('Brisket Mac')===9.75
   &&bp('Brisket Potato')===16.50&&bp('Sliced Beef Sandwich')===17.50&&bp('Peach Cobbler')===6
   &&bp('1 Meat Plate')===23&&bp('2 Meat Plate')===28&&bp('3 Meat Plate')===35&&bp('Half Chicken Plate')===20);
 ok('53 Craft featured = sampler/skeeter/brisket/3 meat',
   JSON.stringify(bbq.menu.filter(m=>m.featured).map(m=>m.name).sort())
   ===JSON.stringify(['3 Meat Plate','53 Sampler','Prime Brisket (1/2 lb)','Skeeter']));
 ok('53 Craft Sat hours only, Christmas preorder in desc',
   JSON.stringify(bbq.hoursByDay)===JSON.stringify([null,null,null,null,null,null,[11,18]])
   &&/Dec 18/.test(bbq.desc)&&/Dec 23\/25/.test(bbq.desc));
 ok('53 Craft unique keys, every item cat/desc/label',new Set(bbq.menu.map(m=>m.name)).size===bbq.menu.length
   &&bbq.menu.every(m=>m.cat&&m.desc&&m.label));
 const bbqOwner=await post('/api/operator/signin',{truckId:'53-craft',pin:'8046'});
 ok('53 Craft owner PIN sign-in (seed-merged)',bbqOwner.status===200&&bbqOwner.data.role==='owner');
 const bbqCrew=await post('/api/operator/signin',{truckId:'53-craft',pin:'2917'});
 ok('53 Craft crew PIN sign-in',bbqCrew.status===200&&bbqCrew.data.role==='crew');
 const bbqOrder=await post('/api/orders',{truckId:'53-craft',name:'53 QA',payMode:'pay-at-pickup',
   idempotencyKey:'test-53-'+Date.now(),items:[{name:'53 Sampler',qty:1},{name:'Soda',qty:2}]});
 ok('53 Craft pay-at-pickup order, server pricing ($48+$3)',bbqOrder.status===201
   &&bbqOrder.data.order.subtotal===51&&bbqOrder.data.order.payment.status==='due-at-pickup');
 const bbqCross=await j('/api/orders?truck=53-craft',{headers:{Authorization:'Bearer '+crabOwner.data.token}});
 ok('cross-truck into 53 Craft queue blocked (403)',bbqCross.status===403);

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
 // --- Settings + Payments setup (Dec 12, 2026) ---
 const cfgCrew=await j('/api/operator/config',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('crew cannot config (403)',cfgCrew.status===403);
 const cfgPatchCrew=await patch('/api/operator/config',{profile:{name:'Hacked'}},cocinaCrew.data.token);
 ok('crew cannot patch config (403)',cfgPatchCrew.status===403);
 const pinCrew=await post('/api/operator/pin',{role:'crew',newPin:'9999'},cocinaCrew.data.token);
 ok('crew cannot change PIN (403)',pinCrew.status===403);
 const cfg=await j('/api/operator/config',{headers:{Authorization:'Bearer '+cocinaOwner.data.token}});
 ok('owner config + progress + subscription',cfg.status===200&&cfg.data.config.ordering.orderCap===0
   &&cfg.data.progress.total===7&&cfg.data.subscription.plan==='Founding'&&cfg.data.subscription.priceMonthly===39);
 ok('default cap off, paymentMode prepay in payload',trucks.data.trucks.find(t=>t.id==='la-cocina').orderCap===0
   &&trucks.data.trucks.find(t=>t.id==='la-cocina').paymentMode==='prepay');
 const cfgSave=await patch('/api/operator/config',{profile:{name:'La Cocina Rodante QA',phone:'(214) 555-0199'},
   schedule:{prepMinutes:18,pickupWindowMinutes:20},
   ordering:{paymentMode:'both',orderCap:20,minimumOrder:5},
   payments:{stripeStatus:'sandbox_connected',payoutSchedule:'weekly',statementDescriptor:'LA COCINA QA'},
   notifications:{smsEnabled:true,ownerEmail:'owner@example.com',soundDefault:true}},cocinaOwner.data.token);
 ok('config save OK + progress up',cfgSave.status===200&&cfgSave.data.config.payments.stripeStatus==='sandbox_connected'
   &&cfgSave.data.progress.items.find(i=>i.key==='payments').done===true);
 const trucks6=await j('/api/trucks'),cocina6=trucks6.data.trucks.find(t=>t.id==='la-cocina');
 ok('config reflected customer payload',cocina6.name==='La Cocina Rodante QA'&&cocina6.phone==='(214) 555-0199'
   &&cocina6.prep===18&&cocina6.paymentMode==='both'&&cocina6.orderCap===20&&cocina6.minimumOrder===5);
 const capOrder=await post('/api/orders',{truckId:'la-cocina',name:'Cap QA',idempotencyKey:'test-cap-'+Date.now(),items:[{name:'Carne Asada Burrito',qty:2}]});
 ok('over-cap order rejected EN/ES call-truck (400)',capOrder.status===400&&/call the truck/.test(capOrder.data.error)&&!!capOrder.data.errorEs);
 const minOrder=await post('/api/orders',{truckId:'la-cocina',name:'Min QA',idempotencyKey:'test-min-'+Date.now(),items:[{name:'Agua Fresca',qty:1}]});
 ok('under-minimum order rejected (400)',minOrder.status===400&&/Minimum order/.test(minOrder.data.error));
 const pickupOrder=await post('/api/orders',{truckId:'la-cocina',name:'Pickup QA',payMode:'pay-at-pickup',idempotencyKey:'test-pickup-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('both mode: pay-at-pickup order due-at-pickup',pickupOrder.status===201&&pickupOrder.data.order.payment.status==='due-at-pickup');
 await patch('/api/operator/config',{ordering:{paymentMode:'pickup',orderCap:0,minimumOrder:0}},cocinaOwner.data.token);
 const prepayBlocked=await post('/api/orders',{truckId:'la-cocina',name:'X',payMode:'sandbox-card',idempotencyKey:'test-pponly-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('pickup-only blocks prepay (400)',prepayBlocked.status===400);
 const cfgBad=await patch('/api/operator/config',{ordering:{paymentMode:'card-on-file'}},cocinaOwner.data.token);
 ok('invalid paymentMode rejected (400)',cfgBad.status===400);
 const cfgRestore=await patch('/api/operator/config',{profile:{name:'La Cocina Rodante',phone:''},
   schedule:{prepMinutes:12,pickupWindowMinutes:15},
   ordering:{paymentMode:'prepay',orderCap:0,minimumOrder:0},
   payments:{stripeStatus:'not_connected',payoutSchedule:'daily'},
   notifications:{ownerEmail:''}},cocinaOwner.data.token);
 const trucks7=await j('/api/trucks');
 ok('config restored (cap off, prepay)',cfgRestore.status===200
   &&trucks7.data.trucks.find(t=>t.id==='la-cocina').orderCap===0
   &&trucks7.data.trucks.find(t=>t.id==='la-cocina').name==='La Cocina Rodante');
 const pinBad=await post('/api/operator/pin',{role:'crew',newPin:'12'},cocinaOwner.data.token);
 ok('short PIN rejected (400)',pinBad.status===400);
 const pinSame=await post('/api/operator/pin',{role:'crew',newPin:'9154'},cocinaOwner.data.token);
 ok('crew PIN = owner PIN rejected (400)',pinSame.status===400);
 const pinChange=await post('/api/operator/pin',{role:'crew',newPin:'246810'},cocinaOwner.data.token);
 ok('owner changes crew PIN',pinChange.status===200&&pinChange.data.changedRole==='crew');
 const oldPin=await post('/api/operator/signin',{truckId:'la-cocina',pin:'1357'});
 ok('old crew PIN fails (401)',oldPin.status===401);
 const newPin=await post('/api/operator/signin',{truckId:'la-cocina',pin:'246810'});
 ok('new crew PIN works',newPin.status===200&&newPin.data.role==='crew');
 const pinRestore=await post('/api/operator/pin',{role:'crew',newPin:'1357'},cocinaOwner.data.token);
 const restoredPin=await post('/api/operator/signin',{truckId:'la-cocina',pin:'1357'});
 ok('crew PIN restored to demo',pinRestore.status===200&&restoredPin.status===200);
 // --- Add item + photo enhance (Dec 12, 2026) ---
 const tinyJpeg='data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AvwH/2Q==';
 const del=(p,body,token)=>j(p,{method:'DELETE',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const addCrew=await post('/api/operator/menu-item',{name:'Crew Item',price:5},cocinaCrew.data.token);
 ok('crew cannot add item (403)',addCrew.status===403);
 const delCrew=await del('/api/operator/menu-item',{item:'Elote'},cocinaCrew.data.token);
 ok('crew cannot delete item (403)',delCrew.status===403);
 const addBadPrice=await post('/api/operator/menu-item',{name:'Bad Price',price:0},cocinaOwner.data.token);
 ok('add item invalid price rejected (400)',addBadPrice.status===400);
 const addBig=await post('/api/operator/menu-item',{name:'Big Photo',price:5,
   imgDataUrl:'data:image/jpeg;base64,'+'A'.repeat(900000)},cocinaOwner.data.token);
 ok('oversize photo rejected (400)',addBig.status===400&&/too large/.test(addBig.data.error));
 const addItem=await post('/api/operator/menu-item',{name:'QA Special Tacos',desc:'Test special, salsa verde',
   price:9.50,category:'Specials',featured:true,imgDataUrl:tinyJpeg},cocinaOwner.data.token);
 ok('owner adds custom item with photo (201)',addItem.status===201&&addItem.data.item.custom===true
   &&addItem.data.item.img.startsWith('/img-custom/')&&addItem.data.item.cat==='Specials');
 const trucks8=await j('/api/trucks'),cocina8=trucks8.data.trucks.find(t=>t.id==='la-cocina');
 const qaItem=cocina8.menu.find(m=>m.name==='QA Special Tacos');
 ok('custom item in customer menu + new category + featured',!!qaItem&&qaItem.price===9.50
   &&qaItem.featured===true&&cocina8.categories.includes('Specials'));
 const imgRes=await fetch(B+qaItem.img);
 ok('custom photo served /img-custom (200)',imgRes.status===200);
 const qaOrder=await post('/api/orders',{truckId:'la-cocina',name:'AddItem QA',idempotencyKey:'test-additem-'+Date.now(),
   items:[{name:'QA Special Tacos',qty:2}]});
 ok('order custom item, server pricing ($9.50x2)',qaOrder.status===201&&qaOrder.data.order.subtotal===19);
 const addDup=await post('/api/operator/menu-item',{name:'QA Special Tacos',price:11,category:'Specials'},cocinaOwner.data.token);
 ok('duplicate name suffixed, label kept',addDup.status===201&&addDup.data.item.name==='QA Special Tacos (2)'
   &&addDup.data.item.label==='QA Special Tacos');
 const qaPrice=await patch('/api/operator/menu-price',{item:'QA Special Tacos',price:10.50},cocinaOwner.data.token);
 const trucks9=await j('/api/trucks');
 ok('price edit works on custom item',qaPrice.status===200
   &&trucks9.data.trucks.find(t=>t.id==='la-cocina').menu.find(m=>m.name==='QA Special Tacos').price===10.50);
 const qaSo=await post('/api/operator/soldout',{item:'QA Special Tacos',soldOut:true},cocinaCrew.data.token);
 const qaSoOrder=await post('/api/orders',{truckId:'la-cocina',name:'X',idempotencyKey:'test-addso-'+Date.now(),
   items:[{name:'QA Special Tacos',qty:1}]});
 ok('sold-out works on custom item',qaSo.status===200&&qaSoOrder.status===400);
 await post('/api/operator/soldout',{item:'QA Special Tacos',soldOut:false},cocinaCrew.data.token);
 const delBuiltin=await del('/api/operator/menu-item',{item:'Elote'},cocinaOwner.data.token);
 ok('built-in item cannot be deleted (404)',delBuiltin.status===404);
 const delDup=await del('/api/operator/menu-item',{item:'QA Special Tacos (2)'},cocinaOwner.data.token);
 const delMain=await del('/api/operator/menu-item',{item:'QA Special Tacos'},cocinaOwner.data.token);
 const trucks10=await j('/api/trucks');
 ok('delete custom items, gone from customer menu',delDup.status===200&&delMain.status===200
   &&!trucks10.data.trucks.find(t=>t.id==='la-cocina').menu.some(m=>m.name.startsWith('QA Special')));
 const imgGone=await fetch(B+qaItem.img);
 ok('deleted item photo removed (404)',imgGone.status===404);
 // --- Cart UX (Dec 12, 2026 Darren bug: items invisible at checkout) ---
 const homeRes=await fetch(B+'/');const homeHtml=await homeRes.text();
 ok('checkout renders editable cart items (qty +/- + remove)',
   /cartitems/.test(homeHtml)&&/removeFromCart/.test(homeHtml)&&/Your cart/.test(homeHtml)&&/Tu carrito/.test(homeHtml));
 ok('checkout scroll offset clears sticky header+tabs',
   /#checkoutPanel\{scroll-margin-top:150px/.test(homeHtml));
 ok('view-cart bar hides while checkout visible',
   /watchCheckout/.test(homeHtml)&&/hidebar/.test(homeHtml)&&/id="cartBar"/.test(homeHtml));
 // --- Screen Wake Lock (Dec 12, 2026: locked iPad = no ding) ---
 ok('operator wake lock requested + guarded for unsupported browsers',
   /navigator\.wakeLock\.request\('screen'\)/.test(homeHtml)
   &&/'wakeLock' in navigator/.test(homeHtml)&&/catch\(e\)\{wakeLock=null;wakeState='hint'\}/.test(homeHtml));
 ok('wake lock re-requested on visibility return, released on sign-out/customer',
   /visibilitychange/.test(homeHtml)&&/requestWakeLock\(true\)/.test(homeHtml)
   &&/releaseWakeLock\(\);\s*await fetch\('\/api\/operator\/signout'/.test(homeHtml)
   &&/wakeWanted=\(\)=>view==='operator'&&!!opSession/.test(homeHtml));
 ok('wake indicator EN/ES + Auto-Lock hint in operator header',
   /id="wakeIndicator"/.test(homeHtml)&&/Screen stays on/.test(homeHtml)
   &&/Pantalla siempre encendida/.test(homeHtml)&&/Set Auto-Lock: Never/.test(homeHtml));
 // --- Unified status + sound (Dec 12, 2026 10:57 PM Darren bugs) ---
 ok('single truckStatus: closed>paused>ahead>open, customer+operator',
   /function truckStatus\(tr,operator\)/.test(homeHtml)
   &&/key:'ahead',cls:'soon'/.test(homeHtml)
   &&/t\(\)\.order\+\(hs\.opensLabel/.test(homeHtml)
   &&/operator\?t\(\)\.accepting:t\(\)\.open/.test(homeHtml)
   &&/truckStatus\(tr,true\)/.test(homeHtml));
 ok('no contradictory Ordering-open + Closed store header',
   !/orderLater/.test(homeHtml.split('function renderTruck')[1].split('function ')[0]||'')
   &&/opensLabel=t\(\)\.opens/.test(homeHtml));
 ok('audio primed/resumed on any operator tap + sign-in gesture',
   /addEventListener\('pointerdown'/.test(homeHtml)
   &&/primeAudio\(false\); \/\/ inside tap gesture/.test(homeHtml)
   &&/await audioCtx\.resume\(\)/.test(homeHtml)
   &&/audioCtx\.onstatechange/.test(homeHtml));
 ok('beep resumes suspended context instead of dropping tone; loud triple',
   /state!=='running'\)\{ \/\/ suspended: resume, then ding/.test(homeHtml)
   &&/\[0,0\.24,0\.48\]/.test(homeHtml)&&/0\.55/.test(homeHtml));
 ok('prominent Enable sound when not running + Sound on/off EN/ES indicator',
   /soundRunning\(\)\s*\?`<button class="btn ghost" onclick="toggleMute\(\)">/.test(homeHtml)
   &&/`<button class="btn" onclick="enableSound\(\)">/.test(homeHtml)
   &&/id="soundIndicator"/.test(homeHtml)
   &&/Sound on/.test(homeHtml)&&/Sonido encendido/.test(homeHtml)
   &&/Sound off/.test(homeHtml)&&/Sonido apagado/.test(homeHtml));
 ok('repeat ding 15s while Needs Action waits; mute persisted',
   /setInterval\(\(\)=>\{if\(!muted\)beep\(\)\},15000\)/.test(homeHtml)
   &&/o\.status==='new'/.test(homeHtml)
   &&/localStorage\.th_muted=muted\?'1':'0'/.test(homeHtml)
   &&/syncDingRepeat\(\)/.test(homeHtml));
 // --- Founder Admin v1 (Dec 12, 2026 Vision scope) ---
 const FPW=process.env.FOUNDER_TEST_PASSWORD;
 ok('FOUNDER_TEST_PASSWORD env provided for admin tests',!!FPW);
 const admNoAuth=await j('/api/admin/overview');
 ok('admin overview requires founder sign-in (401)',admNoAuth.status===401);
 const admOp=await j('/api/admin/overview',{headers:{Authorization:'Bearer '+cocinaOwner.data.token}});
 ok('operator session blocked from admin (403)',admOp.status===403);
 const admWrong=await post('/api/admin/signin',{password:'wrong-password'});
 ok('wrong founder password rejected (401)',admWrong.status===401);
 const adm=await post('/api/admin/signin',{password:FPW});
 ok('founder sign-in (separate from operator PINs)',adm.status===200&&adm.data.role==='founder'&&!!adm.data.token);
 const fH={headers:{Authorization:'Bearer '+adm.data.token}};
 const founderAsOp=await j('/api/operator/me',fH);
 ok('founder token is not an operator session (401)',founderAsOp.status===401);
 const ov=await j('/api/admin/overview',fH);
 ok('overview counts by lifecycle (7 synthetic, 1 each stage)',
   ov.status===200&&ov.data.totalMerchants>=7
   &&['prospect','demo','pilot','paying','past_due','paused','closed'].every(s=>ov.data.counts[s]>=1));
 ok('overview alerts: past-due, missing agreement, equipment action',
   ov.data.pastDue.some(m=>m.id==='m-pastdue')
   &&ov.data.missingAgreements.some(m=>m.id==='m-paused')
   &&ov.data.equipmentAction.some(m=>m.id==='m-paused'));
 ok('trial expirations + renewals arrays present',
   Array.isArray(ov.data.trialExpirations)&&Array.isArray(ov.data.renewals));
 const rv=ov.data.revenue;
 ok('MRR = verified paying only ($39); contracted incl past-due ($78)',
   rv.recurringMRR===39&&rv.contractedMRR===78);
 ok('cash collected excludes demo fixture ($78+$39+$117=234, not +$999)',
   rv.cashCollected===234);
 ok('refundable Kit deposits separate, not revenue ($300 held)',
   rv.refundableDepositsHeld===300&&rv.recurringMRR!==39+300);
 ok('merchant gross sales excludes sandbox/demo (0 until live orders)',
   rv.merchantGrossSales===0&&/sandbox\/demo excluded/.test(rv.source)&&!!rv.lastVerified);
 const rosterPaying=await j('/api/admin/merchants?stage=paying',fH);
 ok('roster drilldown filter stage=paying',
   rosterPaying.data.merchants.length>=1&&rosterPaying.data.merchants.every(m=>m.lifecycle==='paying'));
 const twoStore=rosterPaying.data.merchants.find(m=>m.id==='m-paying');
 ok('2-storefront merchant counts once in roster/overview',
   !!twoStore&&twoStore.storefronts.length===2
   &&ov.data.counts.paying===rosterPaying.data.merchants.length);
 const detail=await j('/api/admin/merchants/m-pilot',fH);
 ok('merchant detail: kit deposit + restricted doc placeholder fields',
   detail.data.merchant.kit.deposit.refundable===true
   &&detail.data.merchant.kit.deposit.amount===150
   &&'agreementDocRef' in detail.data.merchant);
 const admPatch=await j('/api/admin/merchants/m-prospect',{method:'PATCH',
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+adm.data.token},
   body:JSON.stringify({nextAction:'Send demo link'})});
 ok('PATCH tracking field + audit history appended',
   admPatch.status===200&&admPatch.data.merchant.nextAction==='Send demo link'
   &&admPatch.data.merchant.history.some(h=>h.actor==='founder'&&h.field==='nextAction'&&h.to==='Send demo link'));
 const patchBilling=await j('/api/admin/merchants/m-paying',{method:'PATCH',
   headers:{'Content-Type':'application/json',Authorization:'Bearer '+adm.data.token},
   body:JSON.stringify({plan:{priceMonthly:999},cashCollected:{amount:9999}})});
 const afterBilling=await j('/api/admin/merchants/m-paying',fH);
 ok('PATCH cannot touch billing/plan/cash (no Stripe/billing call)',
   patchBilling.status===400&&afterBilling.data.merchant.plan.priceMonthly===39
   &&afterBilling.data.merchant.cashCollected.amount===78);
 // --- Direct store links + source tracking ---
 for(const slug of ['crab-trap','la-cocina','formula-1','chick-n-headz','don-leon','jamaica-mike','53-craft','dorothys-place']){
   const r=await fetch(B+'/'+slug);const html=await r.text();
   ok('store link /'+slug+' serves app',r.status===200&&/TruckHop/.test(html)&&/pathSlug/.test(html));}
 ok('trucks API exposes slug',trucks.data.trucks.filter(t=>t.live).every(t=>t.slug===t.id));
 const srcOrder=await post('/api/orders',{truckId:'la-cocina',name:'Src QA',payMode:'sandbox-card',
   idempotencyKey:'test-src-'+Date.now(),source:'barbershop-741',
   items:[{name:'Elote',qty:1}]});
 ok('?src= source captured on order',srcOrder.status===201&&srcOrder.data.order.source==='barbershop-741');
 const directOrder=await post('/api/orders',{truckId:'la-cocina',name:'Direct QA',payMode:'sandbox-card',
   idempotencyKey:'test-direct-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('no source defaults to direct',directOrder.data.order.source==='direct');
 const badSrc=await post('/api/orders',{truckId:'la-cocina',name:'Bad Src',payMode:'sandbox-card',
   idempotencyKey:'test-badsrc-'+Date.now(),source:'<script>alert(1)</script>',
   items:[{name:'Elote',qty:1}]});
 ok('invalid source sanitized to direct',badSrc.data.order.source==='direct');
 for(const s of ['preparing','ready','picked_up'])
   await post(`/api/orders/${srcOrder.data.order.id}/advance`,{},cocinaCrew.data.token);
 const ov2=await j('/api/admin/overview',fH);
 const srcRow=ov2.data.ordersBySource.find(s=>s.source==='barbershop-741');
 ok('admin orders-by-source counts completed orders only',
   !!srcRow&&srcRow.completedOrders>=1&&srcRow.gross>0);

 // Founder payments switch: off/demo/sandbox, live locked
 const payGet=await j('/api/admin/payments',fH);
 ok('payments switch default demo + live locked',payGet.data.mode==='demo'&&payGet.data.liveLocked===true);
 const payLive=await j('/api/admin/payments',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:fH.headers.Authorization},body:JSON.stringify({mode:'live'})});
 ok('live mode locked 403',payLive.status===403);
 const payOff=await j('/api/admin/payments',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:fH.headers.Authorization},body:JSON.stringify({mode:'off'})});
 const offOrder=await post('/api/orders',{truckId:'la-cocina',name:'Off QA',payMode:'sandbox-card',idempotencyKey:'test-off-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('payments off: prepay 503 no order',payOff.data.mode==='off'&&offOrder.status===503&&!offOrder.data.order);
 const paySandbox=await j('/api/admin/payments',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:fH.headers.Authorization},body:JSON.stringify({mode:'sandbox'})});
 const sbOrder=await post('/api/orders',{truckId:'la-cocina',name:'Sandbox QA',payMode:'sandbox-card',idempotencyKey:'test-sb-'+Date.now(),items:[{name:'Elote',qty:1}]});
 ok('sandbox mode: real test charge or fail closed, never simulated',
   paySandbox.data.mode==='sandbox'&&((sbOrder.status===201&&sbOrder.data.order.payment.simulated===false)||sbOrder.status===502));
 await j('/api/admin/payments',{method:'PATCH',headers:{'Content-Type':'application/json',Authorization:fH.headers.Authorization},body:JSON.stringify({mode:'demo'})});
 const homeAdmin=await (await fetch(B+'/?view=admin')).text();
 ok('admin UI: founder sign-in, overview cards, roster, edit tracking',
   /Founder Admin/.test(homeAdmin)&&/renderAdmin/.test(homeAdmin)
   &&/adminStageFilter/.test(homeAdmin)&&/Save tracking fields/.test(homeAdmin)
   &&/demo excluded/.test(homeAdmin)&&/orderSource/.test(homeAdmin)&&/Payments switch/.test(homeAdmin)&&/Live \(locked\)/.test(homeAdmin));
 // --- Mobile overflow guard + responsive header + admin polish ---
 ok('overflow guard: html,body overflow-x clip + box-sizing',
   /html,body\{overflow-x:hidden;overflow-x:clip/.test(homeAdmin)&&/\*\{box-sizing:border-box\}/.test(homeAdmin));
 ok('responsive header: topnav wraps full-width on phone, tagline hidden, pills shrink',
   /class="topnav"/.test(homeAdmin)&&/@media\(max-width:640px\)/.test(homeAdmin)
   &&/\.topnav\{flex:1 1 100%/.test(homeAdmin)&&/\.tag\{display:none\}/.test(homeAdmin)
   &&/\.topnav \.pill\{flex:1/.test(homeAdmin)&&!/id="admBtn"/.test(homeAdmin));
 ok('hero/cards cannot exceed viewport (minmax min(240px,100%))',
   /minmax\(min\(240px,100%\),1fr\)/.test(homeAdmin)&&/\.wrap,\.hero,\.grid,\.card/.test(homeAdmin));
 ok('admin polish: admgrid cards, table scrolls in container, responsive form',
   /\.admgrid\{display:grid/.test(homeAdmin)&&/\.admtablewrap\{overflow-x:auto/.test(homeAdmin)
   &&/class="admtable"/.test(homeAdmin)&&/\.admform\{display:grid/.test(homeAdmin)
   &&/admhero/.test(homeAdmin)&&/admcard/.test(homeAdmin));
 // --- Stripe fallback-off proof (Dec 14, 2026): fail closed, no fake paid orders ---
 {
  const fs=require('fs'),os=require('os'),path=require('path'),{spawn}=require('child_process');
  const stripeMod=require('./stripe-sandbox');
  const savedEnv={};for(const k of ['STRIPE_FALLBACK_OFF','REQUIRE_STRIPE_SANDBOX','STRIPE_SECRET_KEY','STRIPE_SANDBOX_HELPER','STRIPE_API_BASE']){savedEnv[k]=process.env[k];delete process.env[k];}
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'th-stripe-'));
  const mock=(name,body)=>{const p=path.join(tmp,name);fs.writeFileSync(p,body);return p;};
  const okHelper=mock('ok.py',`import json;print(json.dumps({"id":"pi_mock_ok","livemode":False,"status":"succeeded","latest_charge":"ch_mock"}))`);
  const liveHelper=mock('live.py',`import json;print(json.dumps({"id":"pi_mock_live","livemode":True,"status":"succeeded"}))`);
  const actHelper=mock('act.py',`import json;print(json.dumps({"id":"pi_mock_act","livemode":False,"status":"requires_action"}))`);
  const failHelper=mock('fail.py',`import sys;sys.stderr.write("helper boom");sys.exit(3)`);
  const truck={name:'Mock Truck',stripeAccount:'acct_mock'};
  const charge=()=>stripeMod.sandboxCharge({amountCents:1500,truck,idempotencyKey:'testkey123456',description:'proof'});
  ok('1% fee calc: $15.00->15c, $9.99->10c, $0.49->0c',
    stripeMod.applicationFeeCents(1500)===15&&stripeMod.applicationFeeCents(999)===10&&stripeMod.applicationFeeCents(49)===0);
  process.env.STRIPE_SANDBOX_HELPER=okHelper;
  const sOk=await charge();
  ok('mock sandbox success: direct charge, fee 15c, not simulated',
    sOk.ok&&sOk.mode==='direct-charge-sandbox'&&sOk.applicationFeeCents===15&&sOk.simulated===false&&sOk.paymentIntent==='pi_mock_ok');
  process.env.STRIPE_SANDBOX_HELPER=liveHelper;
  const sLive=await charge();
  ok('livemode refused',!sLive.ok&&/REFUSED: livemode/.test(sLive.error));
  process.env.STRIPE_SANDBOX_HELPER=actHelper;
  const sAct=await charge();
  ok('non-succeeded status rejected',!sAct.ok&&/requires_action/.test(sAct.error));
  process.env.STRIPE_SANDBOX_HELPER=path.join(tmp,'missing.py');
  process.env.STRIPE_FALLBACK_OFF='1';
  const sOff=await charge();
  ok('fallback-off + no helper: fail closed, no simulated PI, clear no-charge error',
    !sOff.ok&&sOff.code==='stripe_unavailable'&&!sOff.paymentIntent&&/no charge was made/.test(sOff.error)&&!!sOff.errorEs);
  delete process.env.STRIPE_FALLBACK_OFF;process.env.REQUIRE_STRIPE_SANDBOX='1';
  const sReq=await charge();
  ok('REQUIRE_STRIPE_SANDBOX alias also fail closed',!sReq.ok&&sReq.code==='stripe_unavailable');
  delete process.env.REQUIRE_STRIPE_SANDBOX;
  const sDemo=await charge();
  ok('nothing configured + fallback allowed: explicit demo simulation only',
    sDemo.ok&&sDemo.mode==='demo-sandbox-simulated'&&sDemo.simulated===true);
  process.env.STRIPE_SANDBOX_HELPER=failHelper;
  const sBroken=await charge();
  ok('configured-but-broken helper: fail closed, never silently simulate',
    !sBroken.ok&&sBroken.code==='stripe_unavailable'&&!sBroken.paymentIntent);
  process.env.STRIPE_SANDBOX_HELPER=path.join(tmp,'missing.py');
  process.env.STRIPE_SECRET_KEY='configured-placeholder';
  const sSecret=await charge();
  ok('STRIPE_SECRET_KEY set + helper failure: fail closed',!sSecret.ok&&sSecret.code==='stripe_unavailable');
  delete process.env.STRIPE_SECRET_KEY;

  // Render path: STRIPE_SECRET_KEY direct API (test key only, idempotency header)
  {
    const http=require('http');let seen=null;
    const srv=http.createServer((req,res)=>{let b='';req.on('data',c=>b+=c);req.on('end',()=>{
      seen={url:req.url,auth:req.headers.authorization,acct:req.headers['stripe-account'],idem:req.headers['idempotency-key'],body:b};
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({id:'pi_env_ok',livemode:false,status:'succeeded',latest_charge:'ch_env'}));});});
    await new Promise(r=>srv.listen(0,'127.0.0.1',r));
    process.env.STRIPE_API_BASE='http://127.0.0.1:'+srv.address().port;
    process.env.STRIPE_SECRET_KEY='rk_test_mock';
    const sEnv=await charge();
    ok('Render env test key: direct API charge + Stripe-Account + idempotency + 1% fee',
      sEnv.ok&&sEnv.paymentIntent==='pi_env_ok'&&seen.acct==='acct_mock'&&seen.idem==='testkey123456'&&/application_fee_amount=15/.test(seen.body));
    process.env.STRIPE_SECRET_KEY='sk_live_mock';
    const sLiveKey=await charge();
    ok('live key refused fail-closed',!sLiveKey.ok&&sLiveKey.code==='stripe_unavailable');
    delete process.env.STRIPE_SECRET_KEY;delete process.env.STRIPE_API_BASE;srv.close();
  }
  // E2E: second server instance, fallback-off, isolated data dir.
  const childData=fs.mkdtempSync(path.join(os.tmpdir(),'th-data-'));
  const childEnv={...process.env,PORT:'4174',TRUCKHOP_DATADIR:childData,
    PAYMENTS_MODE:'sandbox',STRIPE_FALLBACK_OFF:'1',STRIPE_SANDBOX_HELPER:path.join(tmp,'missing.py')};
  delete childEnv.STRIPE_SECRET_KEY;delete childEnv.REQUIRE_STRIPE_SANDBOX;
  const child=spawn('node',['server.js'],{cwd:__dirname,env:childEnv,stdio:'ignore'});
  try{
    const CB='http://localhost:4174';
    let up=false;for(let i=0;i<50&&!up;i++){try{up=(await fetch(CB+'/api/trucks')).ok}catch(e){await new Promise(r=>setTimeout(r,200));}}
    ok('fallback-off child server up',up);
    const cj=async(p,o)=>{const r=await fetch(CB+p,o);let d={};try{d=await r.json()}catch(e){}return{status:r.status,data:d}};
    const cpost=(p,body,token)=>cj(p,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
    const failOrder=await cpost('/api/orders',{truckId:'la-cocina',name:'Fallback QA',payMode:'sandbox-card',
      idempotencyKey:'test-fallback-'+Date.now(),items:[{name:'Al Pastor Tacos (3)',qty:1}]});
    ok('fallback-off checkout: 502, clear error, no order in response',
      failOrder.status===502&&/no charge was made/.test(failOrder.data.error)&&!failOrder.data.order);
    const owner=await cpost('/api/operator/signin',{truckId:'la-cocina',pin:'9154'});
    const queue=await cj('/api/orders?truck=la-cocina',{headers:{Authorization:'Bearer '+owner.data.token}});
    ok('fallback-off failure created NO order in operator queue',queue.data.orders.length===0);
    const bothTruck=require('./trucks').find(t=>t.live&&t.paymentMode==='both'&&t.menu.some(m=>typeof m.price==='number'));
    const item=bothTruck.menu.find(m=>typeof m.price==='number');
    const pickup=await cpost('/api/orders',{truckId:bothTruck.id,name:'Pickup QA',payMode:'pay-at-pickup',
      idempotencyKey:'test-pickup-'+Date.now(),items:[{name:item.name,qty:1}]});
    ok('pay-at-pickup unaffected by Stripe fallback-off',
      pickup.status===201&&pickup.data.order.payment.status==='due-at-pickup');
  }finally{child.kill();}
  for(const k of Object.keys(savedEnv)){if(savedEnv[k]===undefined)delete process.env[k];else process.env[k]=savedEnv[k];}
 }
 // --- Stripe webhook safety + refund/tax defaults (Dec 15, 2026) ---
 {
  const fs=require('fs'),os=require('os'),path=require('path'),crypto=require('crypto'),{spawn}=require('child_process');
  const wh=require('./stripe-webhook');
  const SECRET='whsec_test_truckhop';
  const sign=(raw,secret,ts)=>{const t=ts||Math.floor(Date.now()/1000);
    const v1=crypto.createHmac('sha256',secret).update(t+'.'+raw).digest('hex');
    return `t=${t},v1=${v1}`;};
  ok('webhook verify: valid signature accepted',
    wh.verifySignature(Buffer.from('{"id":"evt_x"}'),sign('{"id":"evt_x"}',SECRET),SECRET).ok===true);
  ok('webhook verify: bad signature rejected',
    wh.verifySignature(Buffer.from('{"id":"evt_x"}'),sign('{"id":"evt_x"}','whsec_wrong'),SECRET).ok===false);
  ok('webhook verify: missing secret rejected (fail closed)',
    wh.verifySignature(Buffer.from('{}'),sign('{}',SECRET),'').ok===false);
  ok('webhook verify: stale timestamp rejected (replay guard)',
    wh.verifySignature(Buffer.from('{}'),sign('{}',SECRET,Math.floor(Date.now()/1000)-3600),SECRET).ok===false);
  const boot=async(port,extraEnv)=>{
    const data=fs.mkdtempSync(path.join(os.tmpdir(),'th-wh-'));
    const env={...process.env,PORT:String(port),TRUCKHOP_DATADIR:data,PAYMENTS_MODE:'demo',...extraEnv};
    delete env.STRIPE_SECRET_KEY;delete env.STRIPE_FALLBACK_OFF;
    if(!('STRIPE_WEBHOOK_SECRET' in extraEnv))delete env.STRIPE_WEBHOOK_SECRET;
    const child=spawn('node',['server.js'],{cwd:__dirname,env,stdio:'ignore'});
    const base='http://localhost:'+port;
    let up=false;for(let i=0;i<50&&!up;i++){try{up=(await fetch(base+'/api/trucks')).ok}catch(e){await new Promise(r=>setTimeout(r,200));}}
    return{child,base,up};
  };
  const postRaw=async(base,raw,headers)=>{const r=await fetch(base+'/api/stripe/webhook',
    {method:'POST',headers:{'Content-Type':'application/json',...(headers||{})},body:raw});
    let d={};try{d=await r.json()}catch(e){}return{status:r.status,data:d};};
  const w=await boot(4175,{STRIPE_WEBHOOK_SECRET:SECRET});
  try{
    ok('webhook child server up (secret configured)',w.up);
    const wj=async(p,o)=>{const r=await fetch(w.base+p,o);let d={};try{d=await r.json()}catch(e){}return{status:r.status,data:d}};
    const wpost=(p,body)=>wj(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const ord=await wpost('/api/orders',{truckId:'la-cocina',name:'Webhook QA',payMode:'sandbox-card',
      idempotencyKey:'test-wh-'+Date.now(),items:[{name:'Elote',qty:1}]});
    ok('webhook QA demo order created',ord.status===201);
    const pi=ord.data.order.payment.paymentIntent,code=ord.data.order.code;
    const evt=(id,type,object)=>JSON.stringify({id,type,livemode:false,data:{object}});
    const rawOk=evt('evt_wh_ok','payment_intent.succeeded',{id:pi,latest_charge:'ch_wh_1'});
    const rOk=await postRaw(w.base,rawOk,{'Stripe-Signature':sign(rawOk,SECRET)});
    ok('valid signed webhook ack 200 + applied',rOk.status===200&&rOk.data.received===true&&rOk.data.applied===true);
    const st1=await wj('/api/status/'+code);
    ok('succeeded webhook: paid-sandbox + charge stored + history entry',
      st1.data.order.payment.status==='paid-sandbox'&&st1.data.order.payment.charge==='ch_wh_1'
      &&st1.data.order.history.some(h=>h.stripeEvent==='evt_wh_ok'));
    const rDup=await postRaw(w.base,rawOk,{'Stripe-Signature':sign(rawOk,SECRET)});
    const stDup=await wj('/api/status/'+code);
    ok('duplicate event idempotent ack 200, no double history',
      rDup.status===200&&rDup.data.duplicate===true
      &&stDup.data.order.history.filter(h=>h.stripeEvent==='evt_wh_ok').length===1);
    const rawBad=evt('evt_wh_bad','charge.refunded',{id:'ch_wh_1',payment_intent:pi,amount:648,amount_refunded:648});
    const rBad=await postRaw(w.base,rawBad,{'Stripe-Signature':sign(rawBad,'whsec_wrong')});
    const stBad=await wj('/api/status/'+code);
    ok('bad signature 400 fail closed, order untouched',
      rBad.status===400&&stBad.data.order.payment.status==='paid-sandbox');
    const rNoSig=await postRaw(w.base,rawBad,{});
    ok('missing signature header 400',rNoSig.status===400);
    const rawUnknown=evt('evt_wh_unknown','payment_intent.succeeded',{id:'pi_does_not_exist'});
    const healthBefore=(await wj('/api/health')).data.orders;
    const rUnknown=await postRaw(w.base,rawUnknown,{'Stripe-Signature':sign(rawUnknown,SECRET)});
    const healthAfter=(await wj('/api/health')).data.orders;
    ok('unknown order ack 200, no order created',
      rUnknown.status===200&&rUnknown.data.applied===false&&healthAfter===healthBefore);
    const rawRefund=evt('evt_wh_refund','charge.refunded',{id:'ch_wh_1',payment_intent:pi,amount:648,amount_refunded:648});
    const rRefund=await postRaw(w.base,rawRefund,{'Stripe-Signature':sign(rawRefund,SECRET)});
    const stRefund=await wj('/api/status/'+code);
    ok('charge.refunded updates payment status + refundedCents',
      rRefund.status===200&&stRefund.data.order.payment.status==='refunded'
      &&stRefund.data.order.payment.refundedCents===648
      &&stRefund.data.order.status==='new');
    const ord2=await wpost('/api/orders',{truckId:'la-cocina',name:'Dispute QA',payMode:'sandbox-card',
      idempotencyKey:'test-wh2-'+Date.now(),items:[{name:'Elote',qty:1}]});
    const pi2=ord2.data.order.payment.paymentIntent;
    const rawDispute=evt('evt_wh_dispute','charge.dispute.created',
      {id:'dp_wh_1',charge:'ch_wh_2',payment_intent:pi2,reason:'fraudulent'});
    await postRaw(w.base,rawDispute,{'Stripe-Signature':sign(rawDispute,SECRET)});
    const stDispute=await wj('/api/status/'+ord2.data.order.code);
    ok('charge.dispute.created marks disputed + reason',
      stDispute.data.order.payment.status==='disputed'&&stDispute.data.order.payment.disputeReason==='fraudulent');
    const rawFail=evt('evt_wh_fail','payment_intent.payment_failed',
      {id:pi2,last_payment_error:{message:'card declined'}});
    await postRaw(w.base,rawFail,{'Stripe-Signature':sign(rawFail,SECRET)});
    const stFail=await wj('/api/status/'+ord2.data.order.code);
    ok('payment_failed does not downgrade disputed',stFail.data.order.payment.status==='disputed');
    const jsonStill=await wpost('/api/orders',{truckId:'la-cocina',name:'JSON QA',payMode:'sandbox-card',
      idempotencyKey:'test-wh3-'+Date.now(),items:[{name:'Elote',qty:1}]});
    ok('existing JSON routes unaffected by raw-body webhook',jsonStill.status===201);
  }finally{w.child.kill();}
  const wNo=await boot(4176,{});
  try{
    const raw=JSON.stringify({id:'evt_wh_nosecret',type:'payment_intent.succeeded',livemode:false,data:{object:{id:'pi_x'}}});
    const r=await postRaw(wNo.base,raw,{'Stripe-Signature':sign(raw,SECRET)});
    ok('missing STRIPE_WEBHOOK_SECRET: webhook 400 fail closed',wNo.up&&r.status===400);
  }finally{wNo.child.kill();}
  const termsHtml=await (await fetch(B+'/terms.html')).text();
  ok('terms: refund-fee defaults (truck-caused/app-caused/no-show)',
    /truck bears the payment-processing fee/.test(termsHtml)
    &&/TruckHop bears the processing fee/.test(termsHtml)
    &&/refunds for no-shows are at the truck's discretion/.test(termsHtml));
  ok('terms: truck is seller, tax in total, truck remits',
    /Sales tax is included in the order/.test(termsHtml)&&/truck is responsible for remitting/.test(termsHtml));
  const homeWh=await (await fetch(B+'/')).text();
  ok('operator Settings: refunds & tax defaults visible EN/ES',
    /Refunds & tax — the defaults/.test(homeWh)&&/Reembolsos e impuestos/.test(homeWh)
    &&/truck bears the Stripe fee/.test(homeWh));
 }
 // --- Phase 1 staging: two homepage paths, merchant page, pilot request ---
 const home1=await (await fetch(B+'/')).text();
 ok('welcome home standalone: Find / I Run paths, no public tabs',
   /Welcome to TruckHop/.test(home1)&&/Find a Food Truck/.test(home1)&&/I Run a Food Truck/.test(home1)
   &&!/custBtn|opBtn|admBtn/.test(home1)&&!/id="trucks"/.test(home1.split('view===\'welcome\'')[0]));
 ok('welcome compact language same row Español/English no full-width bar',/body\.welcome \.topnav\{flex:none/.test(home1)&&/Español/.test(home1)&&/English/.test(home1));
 ok('marketplace photo fallback branded placeholder',/photo-placeholder/.test(home1)&&/onerror/.test(home1));
 ok('welcome header polish: logo left, ES/EN right, nav links hidden on welcome only, cards link',
   /<header><img src="\/logo\.png"/.test(home1)&&/id="langBtn"/.test(home1)
   &&(home1.match(/class="pill navlink"/g)||[]).length===3
   &&/querySelectorAll\('\.navlink'\)/.test(home1)&&/view==='welcome'\?'none':''/.test(home1)
   &&/<a class="path" href="\/find-a-food-truck">/.test(home1)
   &&/<a class="path truck" href="\/for-trucks">/.test(home1));
 const market=await fetch(B+'/find-a-food-truck');const marketHtml=await market.text();
 ok('marketplace separate route /find-a-food-truck serves',market.status===200&&/Find a Food Truck/.test(marketHtml));
 const opPage=await fetch(B+'/operator');
 ok('operator own sign-in route /operator serves',opPage.status===200);
 const admPage=await fetch(B+'/admin');
 ok('founder admin own sign-in route /admin serves',admPage.status===200&&/Founder Admin sign in/.test(await admPage.text()));
 ok('homepage: staging banner, logo/colors preserved',
   /STAGING — Phase 1/.test(home1)&&/logo\.png/.test(home1)&&/#F04E23/.test(home1));
 const merch=await fetch(B+'/for-trucks.html');const merchHtml=await merch.text();
 ok('merchant page serves + pilot form has exactly 3 fields',
   merch.status===200&&(merchHtml.match(/<input /g)||[]).length===3
   &&/Truck name/.test(merchHtml)&&/Mobile number or email/.test(merchHtml)
   &&/City \/ usual location/.test(merchHtml));
 ok('merchant page: operator sign-in + direct menu link preserved',
   /\/operator/.test(merchHtml)&&/Request Pilot/.test(merchHtml)&&/Operator Sign In/.test(merchHtml)&&/\/crab-trap/.test(merchHtml));
 const merchClean=await fetch(B+'/for-trucks');
 ok('merchant clean route /for-trucks serves',merchClean.status===200);
 const pilotBad=await post('/api/pilot-requests',{truckName:'Fake Tacos'});
 ok('pilot request: missing fields rejected (400)',pilotBad.status===400);
 const pilotBadContact=await post('/api/pilot-requests',
   {truckName:'Fake Tacos',contact:'nope',location:'Forney, TX'});
 ok('pilot request: bad contact rejected (400)',pilotBadContact.status===400);
 const pilotOk=await post('/api/pilot-requests',
   {truckName:'Fake Tacos (test)',contact:'test@example.com',location:'Forney, TX'});
 ok('pilot request: fake lead accepted 201 staging, no invite/charge',
   pilotOk.status===201&&pilotOk.data.ok===true&&pilotOk.data.staging===true&&!!pilotOk.data.id);
 const directMenu=await fetch(B+'/crab-trap');
 ok('direct menu link /crab-trap still serves app',directMenu.status===200);
 // --- Legal pages + signout ---
 for(const page of ['/privacy.html','/terms.html']){
   const r=await fetch(B+page);const html=await r.text();
   ok(page+' serves 200 with TruckHop/ElyriaSoft',r.status===200&&/TruckHop/.test(html)&&/ElyriaSoft/.test(html));}
 const out=await post('/api/operator/signout',{},cocinaCrew.data.token);
 const meAfter=await j('/api/operator/me',{headers:{Authorization:'Bearer '+cocinaCrew.data.token}});
 ok('signout kills session',out.status===200&&meAfter.status===401);
 console.log(`\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
