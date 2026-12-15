// TruckHop marketplace data. Only `live:true` trucks can accept orders.
// Demo trucks are labeled Coming soon and cannot order (honest marketplace seeding).
// Item `name` is the unique key (cart/orders/sold-out); `label` is the display
// name when DoorDash-style menus reuse names across categories (Crab box/tray).
const M=(name,price,desc,cat,img,extra)=>({name,label:name,price,desc,cat,img:'/img/'+img+'.jpg',...(extra||{})});
// Chick-N-Headz side-swap note (no modifier engine yet — description only).
const SWAP='Fries included — swap Yams / Collard Greens / Mac +$1 when available.';
module.exports=[
{id:'crab-trap',img:'/img/crab-trap-hero.jpg',name:'The Crab Trap Dallas (Forney)',cuisine:'Cajun · Seafood Boils',live:true,emoji:'🦀',color:'#F04E23',
 desc:'Very flavorful boiled Cajun-spiced crab legs, lobster tails and shrimp, loaded with corn, potatoes and sausage. Order ahead, skip the line.',
 location:'7200 FM 741, Forney, TX 75126',address:'7200 FM 741, Forney, TX 75126',phone:'(972) 755-9787',
 hours:'Thu 12–4 PM · Fri–Sat 4–8 PM · Sun 12–4 PM',
 // [openHour, closeHour] 24h America/Chicago, index 0=Sunday; null=closed
 hoursByDay:[[12,16],null,null,null,[12,16],[16,20],[16,20]],
 prep:20,rating:'4.8',reviews:56,stripeAccount:null,paymentMode:'prepay',
 categories:['Most Ordered','Boxes','Trays','By The Pound','Extras'],
 menu:[
 // Boxes
 M('Crab Box',38.50,'2 crab clusters, 2 corn, 2 potatoes, 1 sausage','Boxes','crab-box',{label:'Crab',featured:true,most:true}),
 M('Lobster Box',43.00,'2 lobster tail, 2 corn, 2 potatoes, 1 sausage','Boxes','lobster-box',{label:'Lobster'}),
 M('Sides Only',18.50,'2 corn, 2 potatoes, 2 sausages, 2 eggs','Boxes','sides-only',{most:true}),
 M('Crab And Shrimp Box',33.00,'1 crab cluster, 7 shrimp, 2 corn, 2 potatoes, 1 sausage','Boxes','crab-shrimp-box',{label:'Crab And Shrimp',badge:'#2 Best seller',featured:true,most:true}),
 M('Shrimp Box',28.00,'13 shrimp, 2 corn, 2 potatoes, 1 sausage','Boxes','shrimp-box',{label:'Shrimp',most:true}),
 // Trays
 M('Crab Tray',220.00,'10 crab clusters, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','crab-tray',{label:'Crab'}),
 M('Shrimp Tray',160.00,'4 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','shrimp-tray',{label:'Shrimp'}),
 M('Crab And Shrimp Tray',190.00,'5 crab clusters, 2 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','crab-shrimp-tray',{label:'Crab And Shrimp'}),
 // By The Pound
 M('1 lb Crab',29.50,'2 snow crab clusters','By The Pound','1lb-crab',{featured:true,most:true}),
 M('1 lb Shrimp',24.50,'Shrimp, steamed or boiled in Cajun seasoning','By The Pound','1lb-shrimp',{featured:true,most:true}),
 M('1/2 lb Shrimp',13.00,'Succulent shrimp seasoned with herbs and Cajun spices','By The Pound','half-lb-shrimp',{badge:'#3 Best seller',most:true}),
 M('1/2 lb Crab',15.50,'1 snow crab cluster','By The Pound','half-lb-crab',{most:true}),
 // Extras
 M('Potatoes (2)',5.50,'Two potatoes, steamed or boiled','Extras','potatoes'),
 M('Sausage',6.00,'Grilled sausage, seasoned with herbs and spices','Extras','sausage'),
 M('Eggs (3)',6.00,'Three boiled eggs, a savory extra for your boil','Extras','eggs'),
 M('Corn (2)',3.00,'Cajun corn on the cob','Extras','corn'),
 M('Lobster Tail',15.00,'Single lobster tail','Extras','lobster-tail')]},
{id:'la-cocina',img:'/img/la-cocina-hero.jpg',name:'La Cocina Rodante',cuisine:'Tacos · Mexican',live:true,emoji:'🌮',color:'#2FA84F',
 desc:'Street tacos, elote, and agua fresca. Tortillas pressed to order.',
 location:'Klyde Warren Park, Dallas, TX',address:'Klyde Warren Park, Dallas, TX',phone:null,
 hours:'11:00 AM – 9:00 PM',prep:12,rating:'New on TruckHop',stripeAccount:'acct_1Umor6H5vlFBP3gk',paymentMode:'prepay',
 categories:['Most Ordered','Mains','Sides','Drinks'],
 menu:[M('Al Pastor Tacos (3)',11.99,'Pork, pineapple, onion, cilantro','Mains','al-pastor-tacos',{featured:true,most:true,badge:'#1 Best seller'}),
 M('Baja Fish Tacos (2)',12.99,'Crispy fish, cabbage, chipotle crema','Mains','baja-fish-tacos',{featured:true,most:true}),
 M('Carne Asada Burrito',13.99,'Steak, rice, beans, cheese, salsa verde','Mains','carne-asada-burrito',{featured:true,most:true}),
 M('Chicken Tinga Quesadilla',10.99,'Chipotle chicken, Oaxaca cheese','Mains','chicken-tinga-quesadilla'),
 M('Elote',5.99,'Grilled corn, mayo, cotija, tajín, lime','Sides','elote',{featured:true,most:true}),
 M('Chips & Guac',7.99,'Fresh guacamole, warm chips','Sides','chips-guac'),
 M('Agua Fresca',4.49,'Hibiscus or horchata','Drinks','agua-fresca')]},
// Formula 1 Tacos (Mesquite) — interested Dec 12, 2026. Prices from Darren's
// order.online screenshots + truck wrap same day. Items with price:null are
// Ask/Pregunta: shown, not orderable, until owner confirms price (owner can
// set one in Menu tab price editor, which makes it orderable).
{id:'formula-1',img:'/img/formula1-hero.jpg',name:'Formula 1 Tacos',cuisine:'Tacos · Antojitos Mexicanos',live:true,emoji:'🏎️',color:'#d90429',
 desc:'Tacos de trompo, quesabirrias, gorditas y antojitos. Pide por adelantado y recoge sin fila. Order ahead, skip the line.',
 location:'1919 W Scyene Rd, Mesquite, TX',address:'1919 W Scyene Rd, Mesquite, TX',phone:'(210) 762-7521',
 hours:'Pedidos en línea / Online ordering: 12:30 PM – 11:39 PM',
 hoursByDay:[[12.5,23.65],[12.5,23.65],[12.5,23.65],[12.5,23.65],[12.5,23.65],[12.5,23.65],[12.5,23.65]],
 prep:14,rating:'New on TruckHop',stripeAccount:null,paymentMode:'both',defaultLang:'es',
 categories:['Most Ordered','Tacos','Antojitos'],
 menu:[
 M('Quesabirrias',14.99,'Quesabirrias con consomé, limón y salsas','Antojitos','formula1-quesabirrias',{featured:true,most:true}),
 M('Hamburguesas Mex',13.99,'Hamburguesa mexicana con papas fritas','Antojitos','formula1-hamburguesas',{featured:true,most:true}),
 M('Quesadillas',12.98,'Quesadillas con ensalada y salsas','Antojitos','formula1-quesadillas',{featured:true,most:true}),
 M('Gorditas',10.99,'Gorditas con arroz y frijoles','Antojitos','formula1-gorditas',{featured:true,most:true}),
 M('Tortas',11.99,'Torta con papas fritas','Antojitos','formula1-tortas',{featured:true,most:true}),
 M('Tacos de Trompo (10)',18.99,'Especial: 10 tacos de trompo','Tacos','formula1-trompo',{featured:true,most:true,badge:'Especial'}),
 M('Tacos de Trompo (25)',33.99,'Especial: 25 tacos de trompo','Tacos','formula1-trompo',{badge:'Especial'}),
 M('Taco Plate',null,'Carnes: trompo, fajita, barbacoa, tripas, chorizo, pollo','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Burritos',null,'Pregunta por las carnes del día','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Campechanas',null,'Pregunta en la ventana','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Ratones',null,'Chiles rellenos envueltos en tocino','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Hot Dogs',null,'Hot dogs estilo mexicano','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Torta de Milanesa',null,'Torta de milanesa','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Wings',null,'Alitas — pregunta por las salsas','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Fajita Nachos',null,'Nachos de fajita','Antojitos','formula1-trompo',{askOnly:true,img:null}),
 M('Flautas',null,'Flautas con arroz','Antojitos','formula1-trompo',{askOnly:true,img:null})]},
// Chick-N-Headz (Forney) — interested Dec 12, 2026. Menu/prices from
// chicknheadztx.com (Square pickup) same day. Catering = Christmas preorder
// (orders by Dec 19 on their site), sandbox-orderable here, labeled preorder.
{id:'chick-n-headz',img:'/img/chicknheadz-hero.jpg',name:'Chick-N-Headz',cuisine:'Wings · Soul Food',live:true,emoji:'🍗',color:'#a31621',
 desc:'Whole wings, tenders, catfish and cornbread soul bowls in Forney. Order ahead, skip the line. @chick_n_headztx',
 location:'11142 I-20, Forney, TX 75126',address:'11142 I-20, Forney, TX 75126',phone:'(972) 520-4635',
 hours:'Online menu hours: Tue–Sat 1:50–7:59 PM',
 // Tue–Sat only (no Sun/Mon slots on Square scheduling) — verify with owner
 hoursByDay:[null,null,[13.833,19.983],[13.833,19.983],[13.833,19.983],[13.833,19.983],[13.833,19.983]],
 prep:30,rating:'New on TruckHop',stripeAccount:null,paymentMode:'both',
 categories:['Most Ordered','Wings','Tenders','Catfish','Cornbread Bowl','Sides','Drinks','Catering'],
 menu:[
 // Wings (whole wings; Most Popular on Square = featured + Most Ordered)
 M('4pc Wing and Fries',13.99,'4 whole wings, seasoned fries, sauce and drink. '+SWAP,'Wings','chicknheadz-wings',{featured:true,most:true}),
 M('10 Wings & Fries',34.99,'10 whole wings, seasoned fries, sauces and drinks. '+SWAP,'Wings','chicknheadz-wings',{featured:true,most:true}),
 M('2pc Wing and Fries',9.99,'2 whole wings, seasoned fries and sauce. '+SWAP,'Wings','chicknheadz-wings',{featured:true,most:true}),
 M('20 Wings and Fries',69.99,'20 whole wings, seasoned fries, sauces and drinks. '+SWAP,'Wings','chicknheadz-wings',{featured:true,most:true}),
 M('3pc Wing and Fries',11.99,'3 whole wings, seasoned fries, sauce and drink. '+SWAP,'Wings','chicknheadz-wings',{featured:true,most:true}),
 M('1pc Wing',2.99,'Single whole wing','Wings','chicknheadz-wings'),
 // Tenders
 M('3pc Tender and Fries',12.99,'3 crispy tenders, seasoned fries, sauce and drink. '+SWAP,'Tenders','chicknheadz-tenders',{featured:true,most:true}),
 M('5pc Tenders and Fries',18.99,'5 crispy tenders, seasoned fries, sauces and drink. '+SWAP,'Tenders','chicknheadz-tenders'),
 M('10 Tenders and Fries',29.99,'10 crispy tenders, seasoned fries, sauces and drinks. '+SWAP,'Tenders','chicknheadz-tenders'),
 M('20pc Tenders',54.99,'20 crispy tenders with sauces','Tenders','chicknheadz-tenders'),
 M('1pc Tender',2.49,'Single crispy tender','Tenders','chicknheadz-tenders'),
 // Catfish
 M('10pc Catfish and Fries',45.99,'10 pc fried catfish, seasoned fries, sauces and drinks. '+SWAP,'Catfish','chicknheadz-catfish'),
 M('20pc Catfish and Fries',85.99,'20 pc fried catfish, seasoned fries, sauces and drinks. '+SWAP,'Catfish','chicknheadz-catfish'),
 M('1pc Fish',4.49,'Single piece of fried catfish','Catfish','chicknheadz-catfish'),
 // Cornbread Bowl
 M('Cornbread Soul Bowl w/Wings',22.99,'Cornbread soul bowl topped with whole wings and greens','Cornbread Bowl','chicknheadz-cornbread',{label:'Cornbread soul bowl w/wings'}),
 M('Cornbread w/Fish',27.99,'Cornbread bowl topped with fried catfish and greens','Cornbread Bowl','chicknheadz-cornbread'),
 // Sides + Drinks
 M('French Fries',4.49,'Seasoned french fries','Sides','chicknheadz-fries'),
 M('Pepper',0.50,'Pepper on the side','Sides','chicknheadz-fries',{img:null}),
 M('Can Soda',1.49,'Canned soda','Drinks','chicknheadz-soda'),
 // Catering (Christmas preorder — orders by Dec 19)
 M('20 Wings (Catering)',52.00,'Catering preorder: 20 whole wings. Christmas catering — order by Dec 19.','Catering','chicknheadz-wings',{label:'20 Wings — Catering',badge:'Catering preorder'}),
 M('Peach Cobbler (Catering)',45.00,'Catering preorder: peach cobbler. Christmas catering — order by Dec 19.','Catering','chicknheadz-cobbler',{label:'Peach Cobbler',badge:'Catering preorder'}),
 M('Soul Rolls Dozen (Catering)',72.00,'Catering preorder: soul rolls by the dozen. Christmas catering — order by Dec 19.','Catering','chicknheadz-tenders',{label:'Soul Rolls (dozen)',badge:'Catering preorder'}),
 M('Mac and Chz Half (Catering)',45.00,'Catering preorder: mac and cheese, half pan. Christmas catering — order by Dec 19.','Catering','chicknheadz-cornbread',{label:'Mac and Chz (half pan)',badge:'Catering preorder'})]},
// Don Leon Tacos (Forney, 741 park) — visited earlier, built Dec 12, 2026
// while Darren in parking lot. Direct prices (Chowbus); DoorDash/Uber Eats
// marked up ~23% — direct-price pitch. Spanish-first.
{id:'don-leon',img:'/img/don-leon-hero.jpg',name:'Don Leon Tacos',cuisine:'Tacos · Quesabirria',live:true,emoji:'🦁',color:'#b7791f',
 desc:'Tacos callejeros, quesabirria con consomé, burritos y tortas en Forney. Precios directos, sin el recargo de las apps. Pide por adelantado y recoge sin fila.',
 location:'7200 FM 741, Forney, TX 75126',address:'7200 FM 741, Forney, TX 75126',phone:'(469) 655-2734',
 hours:'Mar–Jue 11:30 AM–8 PM · Vie–Sáb 11:30 AM–8:30 PM · Dom 12–7 PM · Lun cerrado',
 hoursByDay:[[12,19],null,[11.5,20],[11.5,20],[11.5,20],[11.5,20.5],[11.5,20.5]],
 prep:15,rating:'4.7',reviews:49,stripeAccount:null,paymentMode:'both',defaultLang:'es',
 categories:['Most Ordered','Tacos','Quesabirria','Quesadillas, Burritos & Tortas','Sides & Drinks'],
 menu:[
 // Tacos — cebolla, cilantro, limón, salsas y chile toreado
 M('Street Taco Chicken',2.75,'Taco de pollo con cebolla, cilantro, limón, salsas y chile toreado','Tacos','donleon-tacos',{label:'Taco de Pollo'}),
 M('Street Taco Pastor',2.75,'Taco al pastor con cebolla, cilantro, limón, salsas y chile toreado','Tacos','donleon-tacos',{label:'Taco al Pastor',featured:true,most:true}),
 M('Street Taco Beefsteak',2.75,'Taco de bistec con cebolla, cilantro, limón, salsas y chile toreado','Tacos','donleon-tacos',{label:'Taco de Bistec'}),
 M('Street Taco Birria',2.99,'Taco de birria con cebolla, cilantro, limón, salsas y chile toreado','Tacos','donleon-quesabirria',{label:'Taco de Birria',most:true}),
 M('3 Tacos Plate',11.99,'3 tacos con arroz y frijoles','Tacos','donleon-tacos',{label:'Plato de 3 Tacos',most:true}),
 M('5 Tacos Plate',14.99,'5 tacos con arroz y frijoles','Tacos','donleon-tacos',{label:'Plato de 5 Tacos',featured:true,most:true}),
 // Quesabirria
 M('Quesabirria (1)',3.99,'Quesabirria individual con queso','Quesabirria','donleon-quesabirria',{label:'Quesabirria'}),
 M('Quesabirria (2) Plate',11.49,'2 quesabirrias con arroz y frijoles','Quesabirria','donleon-quesabirria',{label:'2 Quesabirrias + Arroz y Frijoles',most:true}),
 M('Quesabirria (3) Plate',14.99,'3 quesabirrias con arroz y frijoles','Quesabirria','donleon-quesabirria',{label:'3 Quesabirrias + Arroz y Frijoles',featured:true,most:true,badge:'#1 Best seller'}),
 // Quesadillas, Burritos & Tortas
 M('Quesadilla Chicken',11.99,'Quesadilla de pollo','Quesadillas, Burritos & Tortas','donleon-quesadilla',{label:'Quesadilla de Pollo'}),
 M('Quesadilla Pastor',11.99,'Quesadilla al pastor','Quesadillas, Burritos & Tortas','donleon-quesadilla',{label:'Quesadilla al Pastor'}),
 M('Quesadilla Beefsteak',11.99,'Quesadilla de bistec','Quesadillas, Burritos & Tortas','donleon-quesadilla',{label:'Quesadilla de Bistec'}),
 M('Quesadilla Birria',14.99,'Quesadilla de birria','Quesadillas, Burritos & Tortas','donleon-quesabirria',{label:'Quesadilla de Birria'}),
 M('Burrito',10.99,'Burrito con tu carne favorita','Quesadillas, Burritos & Tortas','donleon-burrito',{label:'Burrito',featured:true,most:true}),
 M('Torta with Fries',13.99,'Torta con papas fritas','Quesadillas, Burritos & Tortas','donleon-burrito',{label:'Torta con Papas'}),
 M('Birria Torta',14.99,'Torta de birria con papas fritas','Quesadillas, Burritos & Tortas','donleon-quesabirria',{label:'Torta de Birria'}),
 // Sides & Drinks
 M('Elote',5.75,'Elote preparado','Sides & Drinks','donleon-elote'),
 M('Kids Nuggets',8.99,'Nuggets para niños','Sides & Drinks','donleon-sides',{label:'Nuggets (Niños)'}),
 M('Kids Quesadilla',7.99,'Quesadilla para niños','Sides & Drinks','donleon-quesadilla',{label:'Quesadilla (Niños)'}),
 M('Rice',3.99,'Arroz','Sides & Drinks','donleon-sides',{label:'Arroz'}),
 M('Beans',3.99,'Frijoles','Sides & Drinks','donleon-sides',{label:'Frijoles'}),
 M('Fries',2.99,'Papas fritas','Sides & Drinks','donleon-sides',{label:'Papas Fritas'}),
 M('Churros Cajeta (2 pc)',3.49,'2 churros rellenos de cajeta','Sides & Drinks','donleon-sides',{label:'Churros de Cajeta (2)'}),
 M('Consommé',1.50,'Consomé de birria para dippear','Sides & Drinks','donleon-quesabirria'),
 M('Mexican Coke',3.99,'Coca-Cola mexicana','Sides & Drinks','donleon-drinks',{label:'Coca Mexicana'}),
 M('Jarritos',3.25,'Jarritos de sabores','Sides & Drinks','donleon-drinks'),
 M('Water',1.50,'Agua embotellada','Sides & Drinks','donleon-drinks',{label:'Agua'})]},
 // Jamaica Mike Cuisine (Forney, 741 park) — built Dec 12, 2026. Menu/prices
// DoorDash same day; Ask items known, no price — owner sets in Menu tab.
{id:'jamaica-mike',img:'/img/jamaica-mike-hero.jpg',name:'Jamaica Mike Cuisine',cuisine:'Jamaican · Oxtails & Jerk',live:true,emoji:'🇯🇲',color:'#009b3a',
 desc:'Oxtails, jerk chicken, beef patties and done-to-order Jamaican plates in Forney. Order ahead, skip the line.',
 location:'7200 FM 741, Forney, TX 75126',address:'7200 FM 741, Forney, TX 75126',phone:'(325) 829-7590',
 hours:'Tue–Sun 11 AM–8 PM · Mon closed',
 hoursByDay:[[11,20],null,[11,20],[11,20],[11,20],[11,20],[11,20]],
 prep:20,rating:'3.8',reviews:90,stripeAccount:null,paymentMode:'both',
 categories:['Most Ordered','Mains','Done to Order','Sides','Drinks'],
 menu:[
 M('Oxtails',30.00,'Oxtails with rice and peas and cabbage','Mains','jm-oxtails',{featured:true,most:true,badge:'#1 Best seller'}),
 M('Jerk Chicken',22.50,'Jerk chicken plate','Mains','jm-jerk',{featured:true,most:true}),
 M('Smoked Turkey Leg',15.00,'Smoked turkey leg','Mains','jm-turkey',{featured:true,most:true}),
 M('Curry Goat',null,'Ask the truck for today\'s price','Mains','jm-oxtails',{askOnly:true,img:null}),
 M('Curry Chicken',null,'Ask the truck for today\'s price','Mains','jm-jerk',{askOnly:true,img:null}),
 M('Brown Stew Chicken',null,'Ask the truck for today\'s price','Mains','jm-jerk',{askOnly:true,img:null}),
 M('Jerk Pork',null,'Ask the truck for today\'s price','Mains','jm-turkey',{askOnly:true,img:null}),
 M('Callaloo Dinner',23.00,'Done to order — allow extra prep time','Done to Order','jm-sides'),
 M('Escovitch Fried Snapper',32.00,'Done to order — allow extra prep time','Done to Order','jm-oxtails'),
 M('Ackee Dinner',23.00,'Done to order — allow extra prep time','Done to Order','jm-sides'),
 M('Jamaican Beef Patty',5.00,'Flaky beef patty','Sides','jm-patty',{featured:true,most:true}),
 M('Fry Plantain',5.00,'Fried sweet plantain','Sides','jm-sides',{most:true}),
 M('Coco Bread',5.00,'Soft coco bread','Sides','jm-patty',{most:true}),
 M('Fry Dumpling',4.00,'Fried dumpling','Sides','jm-patty',{most:true}),
 M('Cabbage',5.00,'Steamed cabbage','Sides','jm-sides',{most:true}),
 M('Homemade Lemonade',4.00,'House lemonade','Drinks','jm-drinks',{most:true}),
 M('Sorrel',null,'Ask the truck for today\'s price','Drinks','jm-drinks',{askOnly:true,img:null})]},
// 53 Craft Barbecue (Forney, 741 park) — pitched in person Dec 12, 2026,
// owner interested. Direct menu Nov 2026; they raise DoorDash ~25%
// (Sampler $48 direct / $60 DoorDash) — direct-price pitch.
{id:'53-craft',img:'/img/53craft-hero.jpg',name:'53 Craft Barbecue',cuisine:'Barbecue · Mississippi Roots, Texas Smoke',live:true,emoji:'🔥',color:'#7a2e1d',
 desc:'Mississippi Roots, Texas Smoke. Prime brisket, ribs, burnt ends and Southern sides at direct prices — no app markup. Christmas preorder: order by Dec 18, pickup Dec 23/25. @53craftbbq',
 location:'7200 FM 741, Forney, TX 75126',address:'7200 FM 741, Forney, TX 75126',phone:'(214) 709-6000',
 hours:'Sat 11 AM–6 PM (verify — hours may vary)',
 hoursByDay:[null,null,null,null,null,null,[11,18]],
 prep:20,rating:'New on TruckHop',stripeAccount:null,paymentMode:'both',
 categories:['Most Ordered','Plates & Platters','Meats','Sides','Sandwiches & Potatoes','Desserts & Drinks'],
 menu:[
 M('53 Sampler',48.00,'The full spread to share — direct price, no app markup','Plates & Platters','53-sampler',{featured:true,most:true,badge:'#1 Best seller'}),
 M('Skeeter',75.00,'Big platter, no substitutions','Plates & Platters','53-sampler',{featured:true,most:true}),
 M('Half Chicken Plate',20.00,'Half chicken + 2 sides','Plates & Platters','53-plate',{most:true}),
 M('1 Meat Plate',23.00,'1/4 lb meat + 2 sides','Plates & Platters','53-plate',{most:true}),
 M('2 Meat Plate',28.00,'1/4 lb each of 2 meats + 2 sides','Plates & Platters','53-plate'),
 M('3 Meat Plate',35.00,'1/4 lb each of 3 meats + 2 sides','Plates & Platters','53-sampler',{featured:true,most:true}),
 M('Prime Brisket (1/2 lb)',19.00,'Market price — sliced prime brisket','Meats','53-brisket',{label:'Prime Brisket 1/2 lb',featured:true,most:true}),
 M('Pork Spare Ribs (1/2 lb)',14.00,'Smoked pork spare ribs','Meats','53-plate',{label:'Pork Spare Ribs 1/2 lb',most:true}),
 M('Turkey Breast (1/2 lb)',15.00,'Smoked turkey breast','Meats','53-plate',{label:'Turkey Breast 1/2 lb'}),
 M('Pork Belly Burnt Ends (1/2 lb)',16.50,'Pork belly burnt ends','Meats','53-brisket',{label:'Pork Belly Burnt Ends 1/2 lb',most:true}),
 M('Half Chicken',12.00,'Smoked half chicken','Meats','53-plate'),
 M('Sausage Link',7.50,'Smoked sausage link','Meats','53-plate'),
 M('Mac & Cheese',4.75,'Small. Medium $9.75 / Large $16.25 — ask at window','Sides','53-sides',{most:true}),
 M('Brisket Beans',4.75,'Small. Medium $9.75 / Large $16.25 — ask at window','Sides','53-sides'),
 M('Potato Salad',4.75,'Small. Medium $9.75 / Large $16.25 — ask at window','Sides','53-sides'),
 M('Corn Casserole',4.75,'Small. Medium $9.75 / Large $16.25 — ask at window','Sides','53-sides'),
 M('Collard Greens',4.75,'Small. Medium $9.75 / Large $16.25 — ask at window','Sides','53-sides'),
 M('Mississippi Yam',8.50,'Premium side','Sides','53-sides'),
 M('Cornbread',8.50,'Premium side','Sides','53-sides',{most:true}),
 M('Brisket Mac',9.75,'Premium side — mac topped with brisket','Sides','53-sides'),
 M('Brisket Potato',16.50,'Loaded baked potato with brisket','Sandwiches & Potatoes','53-sandwich',{most:true}),
 M('Plain Jane Potato',7.00,'Plain baked potato','Sandwiches & Potatoes','53-sides',{label:'Plain Jane'}),
 M('Sliced Beef Sandwich',17.50,'Sliced brisket sandwich','Sandwiches & Potatoes','53-sandwich'),
 M('Chopped Beef Sandwich',16.50,'Chopped brisket sandwich','Sandwiches & Potatoes','53-sandwich'),
 M('Biscoff Temptation',6.00,'Biscoff dessert','Desserts & Drinks','53-dessert'),
 M('Peach Cobbler',6.00,'Peach cobbler','Desserts & Drinks','53-dessert',{most:true}),
 M('Water',1.00,'Bottled water','Desserts & Drinks','53-dessert',{img:null}),
 M('Soda',1.50,'Canned soda','Desserts & Drinks','53-dessert',{img:null})]},
...[
 ['olive-ember','Olive & Ember','Mediterranean','🫒','#5b7a3a','Shawarma, falafel and fresh pita from the grill.'],
 ['sweet-hop','The Sweet Hop','Desserts','🍦','#e58bb1','Soft serve, churros and seasonal sundaes.'],
 ['noodle-van','Noodle Van','Asian Fusion','🍜','#3a6ea5','Hand-pulled noodles and bao, made to order.'],
].map(([id,name,cuisine,emoji,color,desc])=>({id,img:'/img/'+id+'-hero.jpg',name,cuisine,emoji,color,desc,live:false,location:'DFW — location coming soon',address:'DFW — location coming soon',phone:null,hours:'Coming soon',prep:15,rating:'Coming soon',stripeAccount:null,paymentMode:'prepay',categories:[],menu:[]}))
];
