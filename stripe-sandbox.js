// Stripe SANDBOX adapter. No keys in code. Uses the custom.stripe-sandbox
// helper (Secure Vault credential) when available; otherwise reports
// not-configured so the app can run in explicit demo-checkout mode.
// Direct-charge model proven Dec 11, 2026: $15 -> truck $14.11,
// TruckHop $0.15 (1%), Stripe $0.74.
//
// FAIL-CLOSED RULES (Dec 14, 2026 fallback-off proof):
// - STRIPE_FALLBACK_OFF=1 (alias REQUIRE_STRIPE_SANDBOX=1): checkout must
//   fail closed. No simulated success, no order created (server returns
//   502 before persisting), clear "no charge was made" error to customer.
// - Sandbox configured but broken (helper present or STRIPE_SECRET_KEY set,
//   helper call fails): also fail closed + log. Never silently simulate a
//   paid order when a real sandbox path was expected.
// - Nothing configured and fallback allowed: explicit demo simulation only,
//   mode 'demo-sandbox-simulated', simulated:true on the order payment.
const {execFile}=require('child_process'),fs=require('fs'),os=require('os');
const DEFAULT_HELPER=os.homedir()+'/workspace/custom-connectors/custom.stripe-sandbox/bin/stripe_sandbox.py';
const helperPath=()=>process.env.STRIPE_SANDBOX_HELPER||DEFAULT_HELPER;
const truthy=v=>/^(1|true|yes|on)$/i.test(String(v||'').trim());
const fallbackOff=()=>truthy(process.env.STRIPE_FALLBACK_OFF)||truthy(process.env.REQUIRE_STRIPE_SANDBOX);
const sandboxConfigured=()=>!!process.env.STRIPE_SECRET_KEY||fs.existsSync(helperPath());
const applicationFeeCents=amountCents=>Math.round(amountCents*0.01); // 1% prepaid only
const CUSTOMER_ERROR='Payment could not be completed and no charge was made. Please try again in a moment.';
const CUSTOMER_ERROR_ES='No se pudo completar el pago y no se hizo ningún cargo. Inténtalo de nuevo en un momento.';
const testKey=()=>/^(rk|sk)_test_/.test(process.env.STRIPE_SECRET_KEY||'');
async function apiCall(method,path,params,truck,idempotencyKey){
  if(!testKey()) return {ok:false,error:'STRIPE_SECRET_KEY is not a test key'};
  const base=(process.env.STRIPE_API_BASE||'https://api.stripe.com').replace(/\/$/,'');
  if(base!=='https://api.stripe.com'&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base))
    return {ok:false,error:'refused non-Stripe API base'};
  const headers={Authorization:'Bearer '+process.env.STRIPE_SECRET_KEY};
  if(truck&&truck.stripeAccount) headers['Stripe-Account']=truck.stripeAccount;
  if(idempotencyKey) headers['Idempotency-Key']=idempotencyKey;
  let body;
  if(method==='POST'){headers['Content-Type']='application/x-www-form-urlencoded';body=new URLSearchParams(params).toString();}
  try{
    const r=await fetch(base+path,{method,headers,body,signal:AbortSignal.timeout(30000)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok) return {ok:false,error:'Stripe API '+r.status+': '+String(data?.error?.message||'request failed').slice(0,300)};
    return {ok:true,data};
  }catch(e){return {ok:false,error:String(e.message||e).slice(0,300)};}
}
function call(args){return new Promise((resolve)=>{
  execFile('python3',[helperPath(),...args],{timeout:30000},(err,stdout,stderr)=>{
    if(err) return resolve({ok:false,error:String(stderr||err.message).slice(0,400)});
    try{resolve({ok:true,data:JSON.parse(stdout)})}catch(e){resolve({ok:false,error:'unparseable stripe response'})}
  });
});}
// amountCents, truck (may have stripeAccount), idempotencyKey
async function sandboxCharge({amountCents,truck,idempotencyKey,description}){
  const fee=applicationFeeCents(amountCents);
  const args=[];
  if(truck.stripeAccount) args.push('--stripe-account',truck.stripeAccount);
  args.push('POST','/v1/payment_intents',
    `amount=${amountCents}`,'currency=usd','confirm=true','payment_method=pm_card_visa',
    'payment_method_types[]=card',`description=${description}`);
  if(truck.stripeAccount) args.push(`application_fee_amount=${fee}`);
  // NOTE: helper does not pass Idempotency-Key header; app-level idempotency
  // (order store keyed by client key) prevents duplicate orders. See DEPLOY.md.
  const r=process.env.STRIPE_SECRET_KEY
    ? await apiCall('POST','/v1/payment_intents',{
        amount:String(amountCents),currency:'usd',confirm:'true',payment_method:'pm_card_visa',
        'payment_method_types[]':'card',description,
        ...(truck.stripeAccount?{application_fee_amount:String(fee)}:{})},truck,idempotencyKey)
    : await call(args);
  if(!r.ok){
    if(fallbackOff()||sandboxConfigured()){
      console.error(`[stripe] FAIL CLOSED fallbackOff=${fallbackOff()} configured=${sandboxConfigured()} helperError=${r.error}`);
      return {ok:false,code:'stripe_unavailable',error:CUSTOMER_ERROR,errorEs:CUSTOMER_ERROR_ES};
    }
    console.warn('[stripe] sandbox not configured — explicit demo simulation, no charge');
    return {ok:true,paymentIntent:'pi_demo_'+idempotencyKey.slice(0,12),charge:null,
      applicationFeeCents:fee,mode:'demo-sandbox-simulated',simulated:true};
  }
  const pi=r.data;
  if(pi.livemode!==false){console.error('[stripe] REFUSED livemode not false');return {ok:false,error:'REFUSED: livemode not false'};}
  if(pi.status!=='succeeded') return {ok:false,error:'payment status '+pi.status,pi:pi.id};
  return {ok:true,paymentIntent:pi.id,charge:pi.latest_charge||null,applicationFeeCents:truck.stripeAccount?fee:0,
    mode:truck.stripeAccount?'direct-charge-sandbox':'platform-sandbox-no-connected-account',simulated:false};
}
async function verifyPaymentIntent(id,truck){
  const args=[]; if(truck&&truck.stripeAccount) args.push('--stripe-account',truck.stripeAccount);
  args.push('GET',`/v1/payment_intents/${id}`);
  const r=process.env.STRIPE_SECRET_KEY
    ? await apiCall('GET',`/v1/payment_intents/${encodeURIComponent(id)}`,null,truck)
    : await call(args);
  if(!r.ok) return {ok:false,error:r.error};
  return {ok:r.data.livemode===false&&r.data.status==='succeeded',status:r.data.status,livemode:r.data.livemode};
}
module.exports={sandboxCharge,verifyPaymentIntent,fallbackOff,sandboxConfigured,applicationFeeCents,testKey};
