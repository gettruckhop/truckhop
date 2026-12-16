# TruckHop Phase 1 — Staging

Branch: `staging-phase1` (local worktree `~/workspace/truckhop-staging-phase1`).
**No production deploy, no merchant invites, no live charges.** Fake lead data only.

## What was built
1. **Standalone welcome home** (`/`): “Find a Food Truck” → separate marketplace
   page `/find-a-food-truck`; “I Run a Food Truck” → merchant page `/for-trucks`
   with Request Pilot + Operator Sign In (`/operator`). No Customer/Operator/Admin
   tabs in public header; Founder Admin own sign-in at `/admin`. Existing
   logo and brand colors (#F04E23 / #2FA84F / #22252A / #FFF8F0 / #FFC531).
   EN/ES copy. Staging banner on every page.
2. **Merchant page** (`public/for-trucks.html`, clean route `/for-trucks`):
   how it works, $39/mo founding / 0% commission / 1% prepaid pricing,
   no-proprietary-tablet note, links to a live direct menu, guest ordering,
   and operator sign-in.
3. **Three-field pilot request**: truck name · mobile or email ·
   city/usual location. `POST /api/pilot-requests` validates all three,
   rate-limits (10/hr/IP), stores to `data/pilot-leads.json` (staging data
   dir), audits lead ID only. It sends **no email, no invite, no charge**.

Preserved: direct menu links (`/crab-trap`, `/la-cocina`, …), guest checkout
(no account), operator PIN sign-in (`?view=operator`), Founder Admin,
payments switch (Live locked), Stripe sandbox/webhook behavior.

Note: `sms.js` and `public/privacy.html` were untracked in the production
working tree but are required by `server.js`/footer — copied into this
branch so staging runs from a clean checkout. They should be committed to
main separately.

## Run staging locally
```bash
cd ~/workspace/truckhop-staging-phase1
TRUCKHOP_DATADIR=/tmp/th-staging-data PORT=4187 node server.js
# http://localhost:4187/            two homepage paths + marketplace
# http://localhost:4187/for-trucks  merchant page + pilot form
# http://localhost:4187/crab-trap   direct menu (guest checkout)
# http://localhost:4187/?view=operator  operator sign-in
```

## Test
```bash
# with the staging server running on PORT (founder hash env set for admin tests)
PORT=4187 FOUNDER_TEST_PASSWORD=<test-pw> node test.js
# Dec 15, 2026 result: 259 passed, 0 failed (250 prior + 9 Phase 1)
```

## Vision QA steps
1. Homepage: both path cards visible (mobile + desktop), Order food scrolls
   to trucks, Run a food truck opens merchant page. Toggle ES.
2. Merchant page: pricing reads $39 founding / 0% / 1% prepaid; direct-menu
   and operator links work.
3. Pilot form: submit empty → error; bad contact → error; fake lead
   (e.g. “Fake Tacos (test)”, test@example.com, Forney TX) → success with
   staging ref. Confirm no email/invite arrives.
4. Regression: open `/crab-trap`, guest sandbox order; operator sign-in;
   Founder Admin payments switch still Live-locked.

## Phase 2 backlog (not built)
Per Vision board: Phase 2 stays in backlog until Phase 1 QA passes.
