// Stripe webhook signature verification (zero-dependency).
// Stripe-Signature: t=<unix>,v1=<hex hmac>[,v1=<rotated>...]
// Signed payload is `${t}.${rawBody}`; HMAC-SHA256 with the endpoint secret
// (whsec_...). Fail closed: missing secret, missing/malformed header, stale
// timestamp (>5 min, replay guard), or no matching v1 all reject.
const crypto=require('crypto');
const TOLERANCE_SEC=300;
function verifySignature(rawBody,header,secret,nowMs){
  if(!secret) return {ok:false,error:'webhook secret not configured'};
  if(!header||typeof header!=='string') return {ok:false,error:'missing Stripe-Signature header'};
  let t=null;const sigs=[];
  for(const part of header.split(',')){
    const i=part.indexOf('=');if(i<0)continue;
    const k=part.slice(0,i).trim(),v=part.slice(i+1).trim();
    if(k==='t')t=v;else if(k==='v1')sigs.push(v);
  }
  if(!t||!/^\d+$/.test(t)||!sigs.length) return {ok:false,error:'malformed Stripe-Signature header'};
  const ageSec=Math.abs(((nowMs||Date.now())/1000)-Number(t));
  if(ageSec>TOLERANCE_SEC) return {ok:false,error:'webhook timestamp outside tolerance'};
  const body=Buffer.isBuffer(rawBody)?rawBody:Buffer.from(String(rawBody||''),'utf8');
  const expected=crypto.createHmac('sha256',secret)
    .update(Buffer.concat([Buffer.from(t+'.','utf8'),body])).digest();
  for(const sig of sigs){
    if(!/^[0-9a-fA-F]{64}$/.test(sig))continue;
    const given=Buffer.from(sig,'hex');
    if(given.length===expected.length&&crypto.timingSafeEqual(given,expected))
      return {ok:true,timestamp:Number(t)};
  }
  return {ok:false,error:'webhook signature mismatch'};
}
module.exports={verifySignature,TOLERANCE_SEC};
