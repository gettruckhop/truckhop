// TruckHop marketplace data. Only `live:true` trucks can accept orders.
// Demo trucks are labeled Coming soon and cannot order (honest marketplace seeding).
const M=(name,price,desc,cat,img)=>({name,price,desc,cat,img:'/img/'+img+'.jpg'});
module.exports=[
{id:'crab-trap',img:'/img/crab-trap-hero.jpg',name:'The Crab Trap',cuisine:'Seafood Boils',live:true,emoji:'🦀',color:'#F04E23',
 desc:'Shrimp, crab and lobster boils loaded with corn, potatoes and sausage. Order ahead, skip the line.',
 location:'741 Food Truck Park · 7200 FM 741, Forney, TX',hours:'Fri–Sat 4–8 PM · Sun 12–5 PM',prep:20,rating:'New on TruckHop',stripeAccount:null,paymentMode:'prepay',
 menu:[M('Shrimp Box',25,'13 shrimp, 2 corn, potatoes, 1 sausage','Boxes','shrimp-box'),M('Crab and Shrimp Box',30,'1 crab cluster, 7 shrimp, 2 corn, 2 potatoes, 1 sausage','Boxes','crab-shrimp-box'),M('Crab Box',35,'2 crab clusters, 2 corn, 2 potatoes, 1 sausage','Boxes','crab-box'),M('Lobster Box',40,'2 lobster tails, 2 corn, 2 potatoes, 1 sausage','Boxes','lobster-box'),M('Sides Only',16,'2 corn, 2 potatoes, 2 sausages, 2 eggs','Boxes','sides-only'),
 M('Sausage',5,'','Extras','sausage'),M('Potatoes (2)',3.5,'','Extras','potatoes'),M('Corn (2)',3,'','Extras','corn'),M('Lobster Tail',15,'','Extras','lobster-tail'),M('Eggs (3)',4.5,'','Extras','eggs'),
 M('Shrimp Tray',150,'4 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','shrimp-tray'),M('Crab and Shrimp Tray',180,'5 crab clusters, 2 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','crab-shrimp-tray'),M('Crab Tray',210,'10 crab clusters, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays','crab-tray'),
 M('½ lb Shrimp',11,'','By the Pound','half-lb-shrimp'),M('1 lb Shrimp',22,'','By the Pound','1lb-shrimp'),M('½ lb Crab',13.5,'','By the Pound','half-lb-crab'),M('1 lb Crab',27,'','By the Pound','1lb-crab')]},
{id:'la-cocina',img:'/img/la-cocina-hero.jpg',name:'La Cocina Rodante',cuisine:'Tacos · Mexican',live:true,emoji:'🌮',color:'#2FA84F',
 desc:'Street tacos, elote, and agua fresca. Tortillas pressed to order.',
 location:'Klyde Warren Park, Dallas, TX',hours:'11:00 AM – 9:00 PM',prep:12,rating:'New on TruckHop',stripeAccount:'acct_1UlMvyQikquUHqNa',paymentMode:'prepay',
 menu:[M('Al Pastor Tacos (3)',11.99,'Pork, pineapple, onion, cilantro','Mains','al-pastor-tacos'),M('Baja Fish Tacos (2)',12.99,'Crispy fish, cabbage, chipotle crema','Mains','baja-fish-tacos'),M('Carne Asada Burrito',13.99,'Steak, rice, beans, cheese, salsa verde','Mains','carne-asada-burrito'),M('Chicken Tinga Quesadilla',10.99,'Chipotle chicken, Oaxaca cheese','Mains','chicken-tinga-quesadilla'),M('Elote',5.99,'Grilled corn, mayo, cotija, tajín, lime','Sides','elote'),M('Chips & Guac',7.99,'Fresh guacamole, warm chips','Sides','chips-guac'),M('Agua Fresca',4.49,'Hibiscus or horchata','Drinks','agua-fresca')]},
...[
 ['smokin-q','Smokin’ Q BBQ','BBQ · Brisket','🪵','#8a4b2a','Slow-smoked brisket, ribs and loaded potatoes.'],
 ['stack-roll','Stack & Roll','Burgers · Shakes','🍔','#FFC531','Smashed burgers, crinkle fries, hand-spun shakes.'],
 ['olive-ember','Olive & Ember','Mediterranean','🫒','#5b7a3a','Shawarma, falafel and fresh pita from the grill.'],
 ['don-leon','Don León','Mexican · Birria','🌯','#c0392b','Birria tacos with rich consommé for dipping.'],
 ['sweet-hop','The Sweet Hop','Desserts','🍦','#e58bb1','Soft serve, churros and seasonal sundaes.'],
 ['noodle-van','Noodle Van','Asian Fusion','🍜','#3a6ea5','Hand-pulled noodles and bao, made to order.'],
 ['bayou-bites','Bayou Bites','Cajun','🦐','#6b4e9e','Gumbo, po’ boys and blackened catfish.'],
 ['green-mile','Green Mile Kitchen','Fresh · Vegan','🥗','#2FA84F','Grain bowls, salads and cold-pressed juices.'],
].map(([id,name,cuisine,emoji,color,desc])=>({id,img:'/img/'+id+'-hero.jpg',name,cuisine,emoji,color,desc,live:false,location:'DFW — location coming soon',hours:'Coming soon',prep:15,rating:'Coming soon',stripeAccount:null,paymentMode:'prepay',menu:[]}))
];
