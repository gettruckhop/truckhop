// TruckHop marketplace data. Only `live:true` trucks can accept orders.
// Demo trucks are labeled Coming soon and cannot order (honest marketplace seeding).
// Item `name` is the unique key (cart/orders/sold-out); `label` is the display
// name when DoorDash-style menus reuse names across categories (Crab box/tray).
const M=(name,price,desc,cat,img,extra)=>({name,label:name,price,desc,cat,img:'/img/'+img+'.jpg',...(extra||{})});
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
 hours:'11:00 AM – 9:00 PM',prep:12,rating:'New on TruckHop',stripeAccount:'acct_1UlMvyQikquUHqNa',paymentMode:'prepay',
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
...[
 ['smokin-q','Smokin’ Q BBQ','BBQ · Brisket','🪵','#8a4b2a','Slow-smoked brisket, ribs and loaded potatoes.'],
 ['stack-roll','Stack & Roll','Burgers · Shakes','🍔','#FFC531','Smashed burgers, crinkle fries, hand-spun shakes.'],
 ['olive-ember','Olive & Ember','Mediterranean','🫒','#5b7a3a','Shawarma, falafel and fresh pita from the grill.'],
 ['sweet-hop','The Sweet Hop','Desserts','🍦','#e58bb1','Soft serve, churros and seasonal sundaes.'],
 ['noodle-van','Noodle Van','Asian Fusion','🍜','#3a6ea5','Hand-pulled noodles and bao, made to order.'],
 ['bayou-bites','Bayou Bites','Cajun','🦐','#6b4e9e','Gumbo, po’ boys and blackened catfish.'],
 ['green-mile','Green Mile Kitchen','Fresh · Vegan','🥗','#2FA84F','Grain bowls, salads and cold-pressed juices.'],
].map(([id,name,cuisine,emoji,color,desc])=>({id,img:'/img/'+id+'-hero.jpg',name,cuisine,emoji,color,desc,live:false,location:'DFW — location coming soon',address:'DFW — location coming soon',phone:null,hours:'Coming soon',prep:15,rating:'Coming soon',stripeAccount:null,paymentMode:'prepay',categories:[],menu:[]}))
];
