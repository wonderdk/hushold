# Hushold

Dansk SaaS-platform til proaktiv boligvedligeholdelse for private husejere.
Differentiator: automatisk præpopulering af boligdata fra BBR via
Datafordeleren. Vi bygger inkrementelt og validerer antagelser før vi
udvider scope.

## FASER — læs dette først

Arbejdet er faseopdelt. Byg ALDRIG noget fra en senere fase uden eksplicit
besked. Spørg hvis du er i tvivl om hvilken fase vi er i.

**Fase 0 (NU): BBR data-spike.**
Formål: afgøre om BBR-data er rigt og aktuelt nok til at bære
præpopulerings-differentiatoren. Kun `bbr-spike/`. Ingen Next.js, ingen
Supabase, ingen UI, ingen npm-pakker. Output er viden, ikke produkt.

**Fase 1: Klikbar POC.**
Next.js-app med hardcodet mock-data formet som ægte BBR-svar fra Fase 0.
Ingen database, ingen auth, ingen e-mail. Formål: vise hvordan Hushold ser
ud og fungerer. Deles via Vercel preview.

**Fase 2: MVP.**
Først her gælder den fulde stack og alle regler nedenfor (Supabase, RLS,
Postmark, migrationsflow osv.).

## Fase 0-regler (aktive nu)

- Spike-koden ligger i `bbr-spike/`. Zero dependencies, plain Node 18+.
- Kør `node bbr-spike.mjs --schema BBR_Bygning` og `--schema BBR_Enhed`
  FØR adresseopslag. BBR-feltnavne indeholder danske tegn
  (byg026Opførelsesår), hvilket er ikke-standard GraphQL. Verificér
  stavning mod det levende skema og ret FIELDS-konstanterne i scriptet.
- API-nøgle læses fra env `DAF_API_KEY`. Må ALDRIG committes eller
  hardcodes. Hvis 401/403: tjek parameternavnet (`token`) mod eksempel-URL
  i portal.datafordeler.dk.
- Integrationen er Datafordelerens GraphQL
  (`https://graphql.datafordeler.dk/BBR/v1`). Byg IKKE mod de gamle
  REST-tjenester — de udfases (REST erstattet 30. juni 2026, fuldt luk af
  ikke-moderniserede tjenester 15. januar 2027).
- DAWA (`api.dataforsyningen.dk`) bruges til adresse → DAR-id. Åben, ingen
  credentials.
- Resultater og konklusioner skrives i `bbr-spike/FINDINGS.md` efter
  tjeklisten i `bbr-spike/README.md`.

## Kritiske integrationer (alle faser)

### BBR via Datafordeleren
- Adresse-id hentes via DAWA: `https://api.dataforsyningen.dk/adresser`
  (mini-struktur: `id` = DAR adresse-id, `adgangsadresseid` = DAR
  husnummer-id)
- BBR-data via GraphQL: `https://graphql.datafordeler.dk/BBR/v1`
- Bygninger slås op via husnummer-id, enheder via adresse-id, status "6"
  = opført
- Credentials i `.env.local` / env — aldrig i kode
- Fra Fase 2: cache BBR-svar i Supabase; kald ikke API ved hvert page load;
  brugeren skal altid kunne rette BBR-data manuelt

## Stack (Fase 1+)

- Frontend: Next.js 14 (App Router) + TypeScript + Tailwind CSS
- Backend: Next.js API routes (ingen separat backend)
- Database (kun Fase 2): Supabase, eu-central-1 (Frankfurt), RLS på alle
  tabeller
- Hosting: Vercel (region fra1)
- E-mail (kun Fase 2): Postmark via /lib/email.ts

## Kode-konventioner (Fase 1+)

- TypeScript strict mode — ingen `any`
- Named exports kun — ingen default exports fra moduler
- Server Components som default — `'use client'` kun når nødvendigt
- Ingen `console.log` i produktionskode (spike-scriptet er undtaget)
- Ingen nye npm-pakker uden at spørge
- Filer: kebab-case.ts, komponenter: PascalCase.tsx, funktioner/variabler:
  camelCase, konstanter: UPPER_SNAKE_CASE
- Miljøvariable i `.env.local` — ALDRIG hardcodet, ALDRIG committet

## Verifikationsflow

Inden en opgave rapporteres færdig:
- Fase 0: scriptet kørt mod mindst én rigtig adresse uden fejl
- Fase 1+: `npm run typecheck` og `npm run lint` uden fejl, og manuel test
  i browser

## Sprog

Brugervendt tekst: dansk. Kode, kommentarer og commit-beskeder: engelsk.

## Commit-format

```
type(scope): kort beskrivelse
```

Types: `feat`, `fix`, `refactor`, `style`, `docs`, `test`, `chore`
Eksempel: `feat(bbr): add schema introspection to spike`
