#!/usr/bin/env node
/**
 * BBR data spike for Hushold.
 *
 * Answers one question: when a Danish homeowner types their address,
 * what does the public BBR register actually give us to prepopulate
 * their property profile with, and is it good enough to carry the
 * "your house data appears automatically" differentiator?
 *
 * Flow:
 *   1. DAWA (open, no credentials): address string -> DAR ids
 *   2. Datafordeleren GraphQL (API key required): DAR ids -> BBR Bygning + Enhed
 *
 * NOTE: This targets the MODERNIZED Datafordeleren (GraphQL). The old
 * REST services and tjenestebruger auth are being phased out (REST
 * replaced by 30 June 2026, full shutdown of non-modernized services
 * 15 Jan 2027). Do not build against the old REST API.
 *
 * Usage:
 *   DAF_API_KEY=xxx node bbr-spike.mjs "Gydevang 42, 3450 Allerød"
 *   DAF_API_KEY=xxx node bbr-spike.mjs --schema BBR_Bygning
 *   DAF_API_KEY=xxx node bbr-spike.mjs --schema BBR_Enhed
 *
 * Run --schema first. BBR field names contain Danish characters
 * (e.g. byg026Opførelsesår) which is nonstandard GraphQL, so confirm
 * the exact spelling the live schema uses, then adjust the FIELDS
 * constants below if needed.
 *
 * No dependencies. Node 18+.
 */

const DAWA_BASE = 'https://api.dataforsyningen.dk';
const DAF_GRAPHQL_BASE = 'https://graphql.datafordeler.dk';

// Candidate field lists. Verify against --schema output and prune/fix.
// Names follow the BBR grunddata model as shown in Datafordeleren's
// own GraphQL examples.
const BYGNING_FIELDS = [
  'id_lokalId',
  'byg007Bygningsnummer',
  'byg021BygningensAnvendelse',
  'byg026Opførelsesår',
  'byg027OmTilbygningsår',
  'byg032YdervæggensMateriale',
  'byg033Tagdækningsmateriale',
  'byg038SamletBygningsareal',
  'byg039BygningensSamledeBoligAreal',
  'byg041BebyggetAreal',
  'byg054AntalEtager',
  'byg056Varmeinstallation',
  'byg058SupplerendeVarme',
  'byg404Koordinat',
  'status',
  'virkningFra',
];

const ENHED_FIELDS = [
  'id_lokalId',
  'enh020SamletAreal',
  'enh023Boligtype',
  'enh026EnhedensAnvendelse',
  'enh031AntalVærelser',
  'enh065AntalVandskylledeToiletter',
  'enh066AntalBadeværelser',
  'status',
];

function fail(msg) {
  console.error(`ERROR: ${msg}`);
  process.exit(1);
}

function getApiKey() {
  const key = process.env.DAF_API_KEY;
  if (!key) {
    fail(
      'DAF_API_KEY is not set. Create an IT-system + API key at ' +
        'https://portal.datafordeler.dk (MitID login). New keys take ' +
        '~15 minutes to activate.'
    );
  }
  return key;
}

async function fetchJson(url, label) {
  let res;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch (err) {
    fail(`${label}: network error: ${err.message}`);
  }
  const body = await res.text();
  if (!res.ok) {
    fail(`${label}: HTTP ${res.status}\n${body.slice(0, 2000)}`);
  }
  try {
    return JSON.parse(body);
  } catch {
    fail(`${label}: response was not JSON:\n${body.slice(0, 2000)}`);
  }
}

/** Address string -> { adresseId, adgangsadresseId (DAR husnummer id), betegnelse } */
async function dawaLookup(query) {
  const url = `${DAWA_BASE}/adresser?q=${encodeURIComponent(query)}&struktur=mini&per_side=5`;
  const results = await fetchJson(url, 'DAWA address lookup');
  if (!Array.isArray(results) || results.length === 0) {
    fail(`DAWA: no address found for "${query}". Try "Vejnavn husnr, postnr by".`);
  }
  if (results.length > 1) {
    console.log('DAWA returned multiple matches, using the first:');
    for (const r of results) console.log(`  - ${r.betegnelse}`);
    console.log('');
  }
  const a = results[0];
  // In DAWA's mini struktur: id = DAR adresse id, adgangsadresseid = DAR husnummer id.
  return {
    adresseId: a.id,
    adgangsadresseId: a.adgangsadresseid,
    betegnelse: a.betegnelse,
  };
}

/** Run a GraphQL query against a Datafordeleren register service. */
async function dafGraphql(register, query) {
  const key = getApiKey();
  // API key is passed as a token in the URL per Datafordeleren's guidance.
  // If you get 401/403, compare with the sample URL shown for your
  // IT-system in portal.datafordeler.dk and adjust the parameter name.
  const url = `${DAF_GRAPHQL_BASE}/${register}/v1?query=${encodeURIComponent(query)}&token=${encodeURIComponent(key)}`;
  const json = await fetchJson(url, `Datafordeleren GraphQL (${register})`);
  if (json.errors) {
    console.error('GraphQL errors:');
    console.error(JSON.stringify(json.errors, null, 2));
    fail(
      'Query rejected. Likely a field-name mismatch — run --schema and ' +
        'fix the FIELDS constants at the top of this file.'
    );
  }
  return json.data;
}

/** Introspect an entity type and print its field names. */
async function printSchema(typeName) {
  const query = `{ __type(name: "${typeName}") { name fields { name type { name kind ofType { name } } } } }`;
  const data = await dafGraphql('BBR', query);
  const t = data && data.__type;
  if (!t) fail(`Type ${typeName} not found in BBR schema.`);
  console.log(`Fields on ${t.name}:`);
  for (const f of t.fields) {
    const typeLabel = f.type.name || (f.type.ofType && f.type.ofType.name) || f.type.kind;
    console.log(`  ${f.name}  (${typeLabel})`);
  }
}

function printSection(title, rows) {
  console.log(`\n=== ${title} (${rows.length}) ===`);
  if (rows.length === 0) {
    console.log('  (none returned)');
    return;
  }
  for (const row of rows) {
    console.log('');
    const entries = Object.entries(row);
    const filled = entries.filter(([, v]) => v !== null && v !== undefined && v !== '');
    for (const [k, v] of filled) console.log(`  ${k}: ${v}`);
    const empty = entries.filter(([, v]) => v === null || v === undefined || v === '');
    if (empty.length > 0) {
      console.log(`  -- empty fields: ${empty.map(([k]) => k).join(', ')}`);
    }
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    fail('Usage: node bbr-spike.mjs "<address>"  |  node bbr-spike.mjs --schema <TypeName>');
  }

  if (args[0] === '--schema') {
    await printSchema(args[1] || 'BBR_Bygning');
    return;
  }

  const address = args.join(' ');
  console.log(`Looking up: ${address}\n`);

  const dar = await dawaLookup(address);
  console.log(`Address:            ${dar.betegnelse}`);
  console.log(`DAR adresse id:     ${dar.adresseId}`);
  console.log(`DAR husnummer id:   ${dar.adgangsadresseId}`);

  // Buildings on this husnummer. status "6" = constructed/in use ("opført").
  const bygQuery = `{
    BBR_Bygning(where: { husnummer: { eq: "${dar.adgangsadresseId}" }, status: { eq: "6" } }) {
      ${BYGNING_FIELDS.join('\n      ')}
    }
  }`;
  const bygData = await dafGraphql('BBR', bygQuery);
  printSection('BBR Bygninger', (bygData && bygData.BBR_Bygning) || []);

  // Units on this specific address.
  const enhQuery = `{
    BBR_Enhed(where: { adresseIdentificerer: { eq: "${dar.adresseId}" }, status: { eq: "6" } }) {
      ${ENHED_FIELDS.join('\n      ')}
    }
  }`;
  const enhData = await dafGraphql('BBR', enhQuery);
  printSection('BBR Enheder', (enhData && enhData.BBR_Enhed) || []);

  console.log('\nDone. Evaluate against the checklist in README.md.');
}

main().catch((err) => fail(err.stack || String(err)));
