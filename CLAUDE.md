@AGENTS.md

# myspending

Single-user Next.js 16 app that parses Chase credit-card PDFs, classifies the transactions, and renders a Records table + a Trends chart. Storage: Supabase (Postgres + private Storage bucket). LLM fallback: Anthropic (Haiku 4.5).

## Layout

- `app/(app)/import,records,trends,settings` — pages, client components colocated.
- `app/(auth)/login` — magic-link.
- `app/actions/*` — server actions (`"use server"`). Always go through these for DB writes; do NOT call Supabase from client components.
- `parse/` — PDF parsing. Entry: `parseChaseStatement` in `parse/index.ts`. Sub-modules in `parse/chase/` (`sections.ts`, `regex.ts`, `normalize.ts`, `llm-fallback.ts`) and `parse/pdf-text.ts`.
- `classify/` — entry: `classify` in `classify/index.ts`. `rules.ts` (DB rules), `llm.ts` (Haiku fallback), `learn-rule.ts` (promote manual edits to rules), `reclassify.ts` (bulk re-run).
- `db/migrations/*.sql` — schema, applied lexicographically. `db/README.md` is the source of truth for the schema.
- `lib/supabase/{server,browser}.ts`, `lib/anthropic.ts`, `lib/normalize-description.ts` (shared by parse + classify), `lib/hash.ts`, `lib/env.ts` (zod-validated env), `lib/session.ts`.
- `scripts/` — local CLI helpers (see below).

## `server-only` is real

`parse/pdf-text.ts`, `classify/index.ts`, `classify/rules.ts`, `classify/llm.ts`, `lib/supabase/server.ts`, `lib/anthropic.ts` all `import "server-only"`. They will throw if imported from a CLI script under `tsx`. Do not refactor the marker away — instead, when you need parse/classify logic in a script, import the inner pure modules (`parse/chase/sections`, `parse/chase/regex`, `parse/chase/normalize`, `parse/dedupe`, `lib/normalize-description`) and re-implement the thin wrapper inline. `scripts/import-pdfs-local.ts` is the worked example.

## Supabase

- Project ref `wamoeyjqonbpfvisznef`, region/url in `.env.local`.
- Schema lives in `db/migrations/`, but the Supabase CLI looks at `supabase/migrations/`. To `supabase db push`, copy the files over with timestamp prefixes (`20260430190001_init.sql`, etc.) — don't move them, the canonical location is `db/migrations/`.
- Required Storage bucket: `statements`, **private**, must be created out-of-band (see `scripts/create-bucket.ts`).
- RLS is intentionally OFF on every table — single-user app, all writes go through server actions using the service role key. If you ever add a second user, RLS + a `user_id` column become mandatory.
- Categories columns: `id` (text PK like `"restaurants"`), **`label`** (display, NOT `name`), `sort_order`, `is_archived`.
- The `0002_seed_categories.sql` migration seeds **categories only** — `classification_rules` starts empty, so every txn hits the LLM until manual edits + `learnRuleFromManualEdit` populate rules.

## Chase PDF parsing — landmines

pdf-parse extracts text by visual Y-position, which is brittle on these statements:

- **Section dividers must be matched case-sensitively and end-anchored** (`/^\s*PURCHASES?\s*$/`). The summary block at the top of every statement contains mixed-case lines like `Purchases +$241.36` and `Fees Charged $0.00`; if you make the regex `/i`, those match as section headers, kick `current` away from `headerBlock`, and `extractStatementPeriod` returns null. See `parse/chase/sections.ts`.
- **Transactions often land in `headerBlock`**, not `purchases`/`payments` — for many Chase PDFs the section divider is rendered AFTER the txn rows by pdf-parse. `parseChaseStatement` scans `headerBlock` too and treats orphans as purchases (sign of the amount distinguishes credits from debits anyway).
- **Don't trust section labels for sign**. Some statements print payments as positive in the payments section — there's a sign-flip in `toTx` for `isPaymentSection`, but the orphan path skips it and relies on amounts already being signed.

## Classify pipeline — landmines

- `classify()` is rule-first, LLM-fallback. With no rules seeded, every txn is an LLM call. **Do not** run those in `Promise.all` — Anthropic rate-limits on big statements (~80+ txns) and the catch in `classify` swallows the failure and silently returns confidence 0, leaving the row uncategorized. The upload action runs them serially for this reason.
- Confidence < 0.5 from the LLM → label downgraded to `other`. Records with `confidence === 0` get `category_id = null`, which renders as "uncategorized".

## Scripts (`scripts/`)

All run via `npx tsx --env-file=.env.local scripts/<name>.ts`.

- `audit-categories.ts` — read-only summary of statements / txns / classification by source / by category, plus monthly_category_totals shape. Use to verify the pipeline after a change.
- `import-pdfs-local.ts` — full local importer; mirrors `app/actions/upload-statement.ts` but bypasses `server-only`. Useful when the browser-side flow is awkward (file_upload via the Chrome MCP is currently blocked on this machine).
- `create-bucket.ts` — one-shot Storage bucket creation.
- `reclassify-uncategorized.ts` — serial LLM pass over rows with `category_id IS NULL`.
- `debug-pdf-header.ts`, `debug-pdf-sections.ts`, `debug-parse-all.ts`, `test-llm.ts` — scaffolding for parser/LLM debugging.
- `test-import.ts` — older importer that imports `parseChaseStatement` directly; will throw under `tsx` because of `server-only`. Kept for reference; prefer `import-pdfs-local.ts`.

## Conventions

- Money is stored as `amount_cents` integers everywhere. Positive = debit/spend, negative = credit/payment.
- Dates are `YYYY-MM-DD` text. Chase's short dates (`MM/DD`) are resolved against the statement period in `parseShortDate`.
- Description normalization (in `lib/normalize-description.ts`) is **shared** by parse (for `description_normalized` + `dedupe_key`) and classify (for rule-matching). Keep it deterministic; changing it requires reclassify + re-dedupe.
- After any DB write through a server action, `revalidatePath` the affected pages (`/import`, `/records`, `/trends`).
- UI components are shadcn-style under `components/ui/`, built on `@base-ui/react`. The base-ui `Select.Value` does NOT auto-render the selected item's children — pass a render-prop child if you want a different display than the raw value. The base-ui `Slider` is fiddly; native `<input type="range">` is preferred for simple sliders.

## When in doubt

- Verify with `npx tsx --env-file=.env.local scripts/audit-categories.ts` rather than guessing.
- Read the actual migration in `db/migrations/0001_init.sql` for column names — don't infer from variable names in TypeScript.
