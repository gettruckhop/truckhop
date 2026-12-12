// TruckHop marketplace data. Only `live:true` trucks can accept orders.
// Demo trucks are labeled Coming soon and cannot order (honest marketplace seeding).
const M=(name,price,desc,cat)=>({name,price,desc,cat});
module.exports=[
{id:'crab-trap',name:'The Crab Trap',cuisine:'Seafood Boils',live:true,emoji:'🦀',color:'#F04E23',
 desc:'Shrimp, crab and lobster boils loaded with corn, potatoes and sausage. Order ahead, skip the line.',
 location:'741 Food Truck Park · 7200 FM 741, Forney, TX',hours:'Fri–Sat 4–8 PM · Sun 12–5 PM',prep:20,rating:'New on TruckHop',stripeAccount:null,paymentMode:'prepay',
 menu:[M('Shrimp Box',25,'13 shrimp, 2 corn, potatoes, 1 sausage','Boxes'),M('Crab and Shrimp Box',30,'1 crab cluster, 7 shrimp, 2 corn, 2 potatoes, 1 sausage','Boxes'),M('Crab Box',35,'2 crab clusters, 2 corn, 2 potatoes, 1 sausage','Boxes'),M('Lobster Box',40,'2 lobster tails, 2 corn, 2 potatoes, 1 sausage','Boxes'),M('Sides Only',16,'2 corn, 2 potatoes, 2 sausages, 2 eggs','Boxes'),
 M('Sausage',5,'','Extras'),M('Potatoes (2)',3.5,'','Extras'),M('Corn (2)',3,'','Extras'),M('Lobster Tail',15,'','Extras'),M('Eggs (3)',4.5,'','Extras'),
 M('Shrimp Tray',150,'4 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays'),M('Crab and Shrimp Tray',180,'5 crab clusters, 2 lb shrimp, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays'),M('Crab Tray',210,'10 crab clusters, 10 corn, 10 potatoes, 5 sausages, 5 eggs','Trays'),
 M('½ lb Shrimp',11,'','By the Pound'),M('1 lb Shrimp',22,'','By the Pound'),M('½ lb Crab',13.5,'','By the Pound'),M('1 lb Crab',27,'','By the Pound')]},
{id:'la-cocina',name:'La Cocina Rodante',cuisine:'Tacos · Mexican',live:true,emoji:'🌮',color:'#2FA84F',
 desc:'Street tacos, elote, and agua fresca. Tortillas pressed to order.',
 location:'Klyde Warren Park, Dallas, TX',hours:'11:00 AM – 9:00 PM',prep:12,rating:'New on TruckHop',stripeAccount:'acct_1UlMvyQikquUHqNa',paymentMode:'prepay',
 menu:[M('Al Pastor Tacos (3)',11.99,'Pork, pineapple, onion, cilantro','Mains'),M('Baja Fish Tacos (2)',12.99,'Crispy fish, cabbage, chipotle crema','Mains'),M('Carne Asada Burrito',13.99,'Steak, rice, beans, cheese, salsa verde','Mains'),M('Chicken Tinga Quesadilla',10.99,'Chipotle chicken, Oaxaca cheese','Mains'),M('Elote',5.99,'Grilled corn, mayo, cotija, tajín, lime','Sides'),M('Chips & Guac',7.99,'Fresh guacamole, warm chips','Sides'),M('Agua Fresca',4.49,'Hibiscus or horchata','Drinks')]},
...[
 ['smokin-q','Smokin’ Q BBQ','BBQ · Brisket','🪵','#8a4b2a','Slow-smoked brisket, ribs and loaded potatoes.'],
 ['stack-roll','Stack & Roll','Burgers · Shakes','🍔','#FFC531','Smashed burgers, crinkle fries, hand-spun shakes.'],
 ['olive-ember','Olive & Ember','Mediterranean','🫒','#5b7a3a','Shawarma, falafel and fresh pita from the grill.'],
 ['don-leon','Don León','Mexican · Birria','🌯','#c0392b','Birria tacos with rich consommé for dipping.'],
 ['sweet-hop','The Sweet Hop','Desserts','🍦','#e58bb1','Soft serve, churros and seasonal sundaes.'],
 ['noodle-van','Noodle Van','Asian Fusion','🍜','#3a6ea5','Hand-pulled noodles and bao, made to order.'],
 ['bayou-bites','Bayou Bites','Cajun','🦐','#6b4e9e','Gumbo, po’ boys and blackened catfish.'],
 ['green-mile','Green Mile Kitchen','Fresh · Vegan','🥗','#2FA84F','Grain bowls, salads and cold-pressed juices.'],
].map(([id,name,cuisine,emoji,color,desc])=>({id,name,cuisine,emoji,color,desc,live:false,location:'DFW — location coming soon',hours:'Coming soon',prep:15,rating:'Coming soon',stripeAccount:null,paymentMode:'prepay',menu:[]}))
];
