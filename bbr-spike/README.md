# BBR Data Spike — Hushold

One script, one question: **is BBR data rich and reliable enough to carry
Hushold's "type your address, your house appears" differentiator?**

This is throwaway validation code. The learnings carry over to the MVP; the
code does not have to.

## Why GraphQL and not the REST API from the business case

The business case (v1.0) validated BBR access against Datafordeleren's REST
services with tjenestebruger (username/password) auth. That platform is being
retired:

- All REST services are replaced by GraphQL services (old ones close per
  30 June 2026).
- Non-modernized services shut down completely 15 January 2027.
- Auth moves to API key or OAuth, created at portal.datafordeler.dk.

This spike therefore targets the modernized platform:
`https://graphql.datafordeler.dk/BBR/v1`. Access is still free.

**Action item: update business case §infrastructure accordingly.**

## Prerequisites

1. Go to https://portal.datafordeler.dk, log in with MitID.
2. Create an IT-system, then create an API key for it.
   - A key is active ~15 minutes after creation and valid for 2 years.
3. Node 18+.

No npm install needed. The script has zero dependencies.

## Usage

```bash
export DAF_API_KEY=your-key-here

# Step 1: confirm field names against the live schema.
# BBR field names contain Danish characters (byg026Opførelsesår), which is
# nonstandard GraphQL. The names in the script follow Datafordeleren's own
# examples but MUST be verified before the address lookup will work.
node bbr-spike.mjs --schema BBR_Bygning
node bbr-spike.mjs --schema BBR_Enhed

# Step 2: fix the FIELDS constants at the top of bbr-spike.mjs if the
# schema output spells anything differently.

# Step 3: run real addresses.
node bbr-spike.mjs "Gydevang 42, 3450 Allerød"
```

Known uncertainty: the API key is passed as `&token=` in the URL per
Datafordeleren's guidance. If you get 401/403, check the sample URL shown
for your IT-system in the portal and adjust the parameter name in
`dafGraphql()`.

DAWA (`api.dataforsyningen.dk`) handles the address-to-DAR-id step. It is
open, no credentials. Note for later: Datafordeleren's transition material
mentions a new "adressevælger" on the modernized platform, so keep an eye
on DAWA's long-term status before the MVP build.

## Evaluation checklist

Run at least 10 addresses: your own house, a few neighbors, an older villa,
a 60s/70s parcelhus, a newer build, an apartment (etagebolig), a rækkehus,
and a rural property. For each, judge:

1. **Coverage** — which fields come back filled vs. empty? The script
   prints empty fields explicitly per building.
2. **The demo moment** — construction year, building area, roof material,
   wall material, heating installation: enough to render a credible
   prefilled property profile?
3. **Freshness** — does `virkningFra` suggest stale data? Does a known
   renovation (e.g. new roof) show up, or is BBR lagging reality?
4. **Granularity gap** — BBR knows the building, not the assets. No boiler
   age, no window state, no gutter condition. Map exactly which Hushold
   asset types BBR can seed (skeleton) vs. which need user input
   (enrichment). This defines the onboarding flow.
5. **Maintenance-plan inputs** — can tagdækningsmateriale + opførelsesår
   drive a credible first seasonal plan (e.g. tegltag from 1972 implies
   inspection cadence X)? List the rules the data can actually support.

## Decision gate

- Data is rich enough → proceed to clickable POC with real BBR shapes.
- Data is thin/stale → the differentiator weakens to "we save you 5 minutes
  of typing"; revisit the business case before building more.
