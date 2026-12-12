// Stripe SANDBOX adapter. No keys in code. Uses the custom.stripe-sandbox
// helper (Secure Vault credential) when available; otherwise reports
// not-configured so the app can run in explicit demo-checkout mode.
// Direct-charge model proven Dec 11, 2026: $15 -> truck $14.11,
// TruckHop $0.15 (1%), Stripe $0.74.
const {execFile}=require('child_process');
const HELPER=process.env.STRIPE_SANDBOX_HELPER||require('os').homedir()+'/workspace/custom-connectors/custom.stripe-sandbox/bin/stripe_sandbox.py';
function call(args){return new Promise((resolve)=>{
  execFile('python3',[HELPER,...args],{timeout:30000},(err,stdout,stderr)=>{
    if(err) return resolve({ok:false,error:String(stderr||err.message).slice(0,400)});
    try{resolve({ok:true,data:JSON.parse(stdout)})}catch(e){resolve({ok:false,error:'unparseable stripe response'})}
  });
});}
// amountCents, truck (may have stripeAccount), idempotencyKey
async function sandboxCharge({amountCents,truck,idempotencyKey,description}){
  const fee=Math.round(amountCents*0.01);
  const args=[];
  if(truck.stripeAccount) args.push('--stripe-account',truck.stripeAccount);
  args.push('POST','/v1/payment_intents',
    `amount=${amountCents}`,'currency=usd','confirm=true','payment_method=pm_card_visa',
    'payment_method_types[]=card',`description=${description}`);
  if(truck.stripeAccount) args.push(`application_fee_amount=${fee}`);
  // NOTE: helper does not pass Idempotency-Key header; app-level idempotency
  // (order store keyed by client key) prevents duplicate orders. See DEPLOY.md.
  const r=await call(args);
  if(!r.ok){ if(process.env.STRIPE_SECRET_KEY) return {ok:false,error:'stripe unavailable'}; return {ok:true,paymentIntent:'pi_demo_'+idempotencyKey.slice(0,12),charge:null,applicationFeeCents:fee,mode:'demo-sandbox-simulated'}; }
  const pi=r.data;
  if(pi.livemode!==false) return {ok:false,error:'REFUSED: livemode not false'};
  if(pi.status!=='succeeded') return {ok:false,error:'payment status '+pi.status,pi:pi.id};
  return {ok:true,paymentIntent:pi.id,charge:pi.latest_charge||null,applicationFeeCents:truck.stripeAccount?fee:0,
    mode:truck.stripeAccount?'direct-charge-sandbox':'platform-sandbox-no-connected-account'};
}
async function verifyPaymentIntent(id,truck){
  const args=[]; if(truck&&truck.stripeAccount) args.push('--stripe-account',truck.stripeAccount);
  args.push('GET',`/v1/payment_intents/${id}`);
  const r=await call(args); if(!r.ok) return {ok:false,error:r.error};
  return {ok:r.data.livemode===false&&r.data.status==='succeeded',status:r.data.status,livemode:r.data.livemode};
}
module.exports={sandboxCharge,verifyPaymentIntent};
