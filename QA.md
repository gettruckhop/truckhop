# TruckHop Build v4 — Vision QA Checklist + Darren Demo Script

## Vision first-pass QA (integrated Stripe sandbox)
- [ ] Open customer link on phone, operator link on separate device/session
- [ ] Place sandbox order (4242) at La Cocina Rodante; exactly ONE order appears in operator queue
- [ ] Refresh operator session — order still there; refresh customer — status still there
- [ ] Operator: Start preparing → Mark ready; guest sees READY without signing in (pickup code)
- [ ] Operator: Picked up; guest status updates
- [ ] Duplicate submit / double-tap checkout — still exactly one order (idempotency)
- [ ] Pause switch: pause truck, customer order is rejected with clear message; resume works
- [ ] Coming-soon truck cannot order
- [ ] ES toggle full flow
- [ ] Confirm sandbox only: payment shows paid-sandbox, no live charge; Build v4 in footer
- [ ] Crab Trap order flow (menu/prices match real menu; sandbox platform charge until connected acct exists)

## Darren demo tomorrow (Crab Trap)
Local tonight / host URL once deployed:
- Customer: `/?view=customer`  Operator (iPad): `/?view=operator`
1. Show marketplace: 10 trucks, Crab Trap ordering open, others Coming soon (honest seeding).
2. Open Crab Trap — their real menu/prices. Order Shrimp Box on your phone, sandbox pay.
3. iPad operator queue: order appears live, no refresh. Advance Preparing → Ready.
4. Phone shows READY + pickup code. Advance Picked up.
5. Pitch: 0% commission, 1% only on prepaid in-app orders, paid before you cook, pause switch when slammed.
6. Honest close: "Payments are in sandbox testing this week; live pilot onboarding is next — your Stripe account, your money, direct to your bank."
Do NOT promise a live date until Vision QA + Crab Trap Connect onboarding are done.
