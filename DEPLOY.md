# TruckHop Prod v4 — Deployment Plan

## What exists tonight
Zero-dependency Node app (`server.js`), durable JSON order store, SSE live sync,
Stripe **sandbox** direct-charge checkout via the custom.stripe-sandbox helper
(no keys in code). Build v4 in footer. `?view=customer` / `?view=operator` deep links.

Run locally: `cd ~/workspace/truckhop-prod && PORT=4173 node server.js`
- Customer: http://localhost:4173/?view=customer
- Operator: http://localhost:4173/?view=operator
- Tests: `node test.js` (41 checks, all passing Dec 12, 2026)

## Recommended host (pick one; Darren approves spend)
| Host | Cost | Notes |
|---|---|---|
| Render Web Service | $7/mo starter (free tier sleeps — bad for demo) | Easiest: connect repo/zip, `node server.js`, persistent disk $0.25/GB for data/ |
| Fly.io | ~$5/mo shared CPU + volume | Dockerfile included; `fly launch`, attach volume at /app/data |
| Railway | ~$5/mo usage | Simple, volume support |
| VPS (Hetzner/DigitalOcean) | $4–6/mo | Most control; Caddy for HTTPS; Darren owns patching |

**Recommendation: Render starter + persistent disk** for pilot (no sleep, HTTPS automatic,
one-click rollback/pause). Move to Fly/VPS if volume grows.

Persistent disk is REQUIRED: mount at `data/` or set DATA path to the volume,
otherwise orders reset on redeploy. (Code currently writes `data/orders.json` beside server.js.)

## DNS at Porkbun for gettruckhop.com (Darren executes; do NOT change until host is live)
Render example:
- `A` record: `@` → Render's assigned IP (shown in Render dashboard), TTL 600
- `CNAME`: `www` → `<service>.onrender.com`, TTL 600
- Remove Porkbun parking records for `@`/`www` only after host verifies.
Fly example: `A`/`AAAA` to Fly IPs + `CNAME www` → `<app>.fly.dev`; run `fly certs add gettruckhop.com www.gettruckhop.com`.
Keep existing MX/TXT (Google Workspace support@gettruckhop.com) untouched.

## Pause / rollback
- Pause Prod: Render → Suspend service (or Fly `fly scale count 0`). Site stops; orders preserved on disk.
- Pause ordering only: operator Pause switch per truck (built in).
- Rollback: Render Deploys → Rollback to previous; or redeploy prior zip/commit.
- Kill payments only: set env `PAYMENTS=off` (roadmap flag) / revert to sandbox mode.

## Before LIVE payments (hard gates)
1. Vision QA pass on integrated sandbox (checklist in QA.md).
2. Stripe Connect live: enable on ElyriaSoft live account, Express onboarding per truck
   (Crab Trap first), direct charges, 1% application fee. Replace sandbox helper with
   server-side Stripe SDK + secret key in host env vars (never in code).
3. Webhook signature verification — BUILT Dec 15, 2026 (see setup below);
   remaining step is Darren registering the endpoint + pasting the secret in Render.
4. Sales tax default APPROVED Dec 15, 2026: truck is seller, tax in order total,
   truck remits; Stripe Tax optional later + CPA confirms at pilot.
5. Refund-fee defaults APPROVED Dec 15, 2026: truck-caused failure → truck bears
   Stripe fee kept on refund; app-caused → TruckHop bears it; prepaid no-show →
   charge stands, refund at truck discretion. In Terms + operator Settings.
6. Operator auth v1 built Dec 12, 2026 (per-truck PIN, owner/crew, server-scoped, audit log) — demo-grade; magic-link invite flow + PIN change + rate limiting + backups of data/ before real merchants.
7. Real truck photos/menus/hours for the 8 Coming-soon trucks as they sign; flip `live:true` in trucks.js.

## Stripe sandbox config checklist (current)
- [x] Sandbox platform account, Connect enabled, La Cocina Express acct charges/payouts enabled
- [x] Direct charge + 1% app fee proven ($15 → truck $14.11 / TruckHop $0.15 / Stripe $0.74)
- [x] App creates sandbox PaymentIntent, verifies livemode=false + succeeded before order creation
- [ ] Crab Trap connected account (needs Darren + Crab Trap onboarding)
- [x] Render env path Dec 14, 2026: set STRIPE_SECRET_KEY to sandbox restricted rk_test_ key + STRIPE_FALLBACK_OFF=1 in Render Environment (Darren enters key himself; never chat/code). Code refuses live keys, sends Stripe-Account + Idempotency-Key, 225/225 tests. Then sandbox-card order on La Cocina verifies PI succeeded/livemode=false.
- [ ] Webhook endpoint registered in Stripe dashboard + secret in Render (steps below)
- [ ] Wallets (Apple/Google Pay) device test
- [x] Fallback-off proof Dec 14, 2026: `STRIPE_FALLBACK_OFF=1` (alias
  `REQUIRE_STRIPE_SANDBOX=1`) makes checkout fail closed — 502, clear
  "no charge was made" EN/ES error, NO order created. Sandbox configured
  but broken (helper present or `STRIPE_SECRET_KEY` set, call fails) also
  fails closed + logs `[stripe] FAIL CLOSED`. Explicit demo simulation
  (`demo-sandbox-simulated`, `simulated:true`) only when nothing is
  configured and fallback is allowed. Set `STRIPE_FALLBACK_OFF=1` on Render
  once a real sandbox credential is configured there; leave unset only for
  labeled demo mode. `TRUCKHOP_DATADIR` overrides the data directory.

## Dec 12, 2026 additions
- Operator PIN sign-in (data/operators.json, hashed; auto-seeds demo PINs if missing on fresh disk), 12h sessions, data/audit.jsonl.
- Shift controls: sold-out + close-intake persisted in data/state.json; arrival beep/flash in operator UI.
- Privacy/Terms at /privacy.html and /terms.html (Twilio A2P URLs once deployed).
- SSE scoped: operators receive only their truck's orders; guests only their pickup code.

## Stripe webhook setup (built Dec 15, 2026 — Darren: one paste-secret step)
Endpoint: `POST https://gettruckhop.com/api/stripe/webhook`
Code verifies `Stripe-Signature` (HMAC-SHA256 over `t.rawBody`, 5-min timestamp
tolerance, timing-safe compare) and fails closed with HTTP 400 when the secret
is missing, the signature is bad, or the timestamp is stale. Events are
idempotent by event id (persisted in `state.json`, capped at 1000); duplicates
ack 200. Verified events update the matching order's payment status/history
only — they never create orders or change kitchen status. Unknown orders ack
200. Handled events:
- `payment_intent.succeeded`
- `payment_intent.payment_failed`
- `charge.refunded`
- `charge.dispute.created`

Darren's steps (sandbox first, repeat for live at pilot green-light):
1. Stripe Dashboard (sandbox) → Developers → Webhooks → Add endpoint.
2. URL: `https://gettruckhop.com/api/stripe/webhook`
3. Select the 4 events above. For Connect direct charges, enable
   "Listen to events on Connected accounts" if offered.
4. Copy the endpoint signing secret (`whsec_...`) — never paste it in chat/code.
5. Render → truckhop → Environment → add `STRIPE_WEBHOOK_SECRET` = that secret.
   Save / rebuild / deploy.
6. Stripe Dashboard → endpoint → Send test webhook; expect HTTP 200.
   A bad/missing secret shows HTTP 400 and `[stripe-webhook] REJECTED` in logs.

## Refund / tax policy defaults (approved Dec 15, 2026)
- Truck-caused failure (closed, sold out after acceptance, cannot serve):
  automatic customer refund; truck bears the Stripe processing fee kept.
- App-caused failure: customer refund; TruckHop bears the kept fee.
- Prepaid no-show: charge stands; refund at truck discretion.
- Sales tax: truck is seller, tax included in order total, truck remits.
  Stripe Tax optional later; CPA confirms at pilot.
Policy text lives in `public/terms.html` (EN + ES summary) and operator
Settings → Payments ("Refunds & tax — the defaults", EN/ES).
