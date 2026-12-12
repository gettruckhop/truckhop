// TruckHop SMS — Twilio REST when env configured, simulated otherwise.
// Env: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER (no keys in code).
// Without env, messages are logged to order.smsLog with status 'simulated'.
const https=require('https');
const STATUS_LINK='https://truckhop.onrender.com/?view=customer';

function normalizePhone(raw){
  if(raw==null||String(raw).trim()==='') return null;
  let d=String(raw).replace(/\D/g,'');
  if(d.length===11&&d.startsWith('1')) d=d.slice(1);
  if(d.length!==10) return false;
  if(!/^[2-9]\d{2}[2-9]\d{6}$/.test(d)) return false; // NANP area + exchange
  return '+1'+d;
}
const maskPhone=p=>p?'•••'+String(p).slice(-4):null;
const money=n=>'$'+Number(n).toFixed(2);
const itemsText=o=>o.items.map(i=>`${i.qty}x ${i.name}`).join(', ');

function buildMessage(order,event){
  const es=order.lang==='es', truck=order.truckName, code=order.code;
  if(es){
    if(event==='new') return `TruckHop: Pedido confirmado en ${truck}. ${itemsText(order)}. Total ${money(order.total)}. Código de recogida: ${code}. Estado: ${STATUS_LINK} Responde STOP para cancelar.`;
    if(event==='preparing') return `TruckHop: ${truck} está preparando tu pedido ${code}. Estado: ${STATUS_LINK}`;
    if(event==='ready') return `TruckHop: ¡Tu pedido ${code} de ${truck} está LISTO para recoger! Muestra el código ${code} en la ventana.`;
    if(event==='picked_up') return `TruckHop: Pedido ${code} recogido. ¡Gracias por pedir en ${truck}!`;
  }
  if(event==='new') return `TruckHop: Order confirmed at ${truck}. ${itemsText(order)}. Total ${money(order.total)}. Pickup code: ${code}. Status: ${STATUS_LINK} Reply STOP to end.`;
  if(event==='preparing') return `TruckHop: ${truck} is preparing your order ${code}. Status: ${STATUS_LINK}`;
  if(event==='ready') return `TruckHop: Your ${truck} order ${code} is READY for pickup! Show code ${code} at the window.`;
  if(event==='picked_up') return `TruckHop: Order ${code} picked up. Thanks for ordering from ${truck}!`;
  return null;
}

function twilioSend(to,body){
  const sid=process.env.TWILIO_ACCOUNT_SID, token=process.env.TWILIO_AUTH_TOKEN, from=process.env.TWILIO_FROM_NUMBER;
  return new Promise((resolve,reject)=>{
    const data=new URLSearchParams({To:to,From:from,Body:body}).toString();
    const req=https.request({hostname:'api.twilio.com',path:`/2010-04-01/Accounts/${sid}/Messages.json`,method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded','Content-Length':Buffer.byteLength(data),
        Authorization:'Basic '+Buffer.from(`${sid}:${token}`).toString('base64')},timeout:10000},
      res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>{
        let j={};try{j=JSON.parse(d)}catch(e){}
        if(res.statusCode>=200&&res.statusCode<300) resolve({sid:j.sid,status:j.status||'queued'});
        else reject(new Error('Twilio '+res.statusCode+': '+(j.message||d.slice(0,200))));
      })});
    req.on('timeout',()=>req.destroy(new Error('Twilio timeout')));
    req.on('error',reject);req.end(data);
  });
}

// Returns a log entry (never throws). Caller appends to order.smsLog and saves.
async function sendOrderSms(order,event){
  const base={event,at:new Date().toISOString(),to:maskPhone(order.phone),lang:order.lang||'en'};
  if(!order.phone||!order.smsOptIn) return {...base,status:'skipped',reason:'no phone/opt-in'};
  const body=buildMessage(order,event);
  if(!body) return {...base,status:'skipped',reason:'unknown event'};
  const configured=process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_FROM_NUMBER;
  if(!configured) return {...base,status:'simulated',body};
  try{
    const r=await twilioSend(order.phone,body);
    return {...base,status:r.status||'sent',providerSid:r.sid||null,body};
  }catch(e){
    return {...base,status:'failed',error:String(e.message||e).slice(0,300),body};
  }
}
module.exports={normalizePhone,maskPhone,buildMessage,sendOrderSms,STATUS_LINK};
