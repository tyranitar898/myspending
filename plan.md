# myspending — Implementation Plan

## 1. Context

A personal spending tracker for a single user. Ingests Chase credit-card PDF statements, parses them into individual transactions, classifies each transaction into a user-defined category, and visualizes monthly spending trends. PDF-only ingest avoids storing bank credentials. Deployed on Vercel with Supabase as the backend.

End-to-end flow:
1. Owner drops a Chase PDF into the **Import** tab
2. Server hashes + stores the PDF in Supabase Storage, creates a `statements` row, runs the regex parser (LLM fallback per failed section)
3. Each parsed transaction is classified (rule-first, LLM fallback) and inserted into `transactions` with a `classification_history` audit row
4. **Records** tab shows a filterable/sortable table; changing a category writes a new rule and cascades reclassification across all rows
5. **Trends** tab aggregates monthly category totals and renders multi-line / stacked-area / small-multiples charts via Recharts (chart-style toggle)

## 2. Architecture overview

```
Browser
  │   (cookie: app_session)
  ▼
Next.js middleware  ── 401 if no cookie ──► /login
  │ pass
  ▼
App Router (RSC)
  │
  ├── Import tab ──► server action: uploadStatement(formData)
  │                     │
  │                     ├─► sha256(pdf) → check statements.pdf_hash → reject dup
  │                     ├─► supabase.storage.upload('statements/{hash}.pdf')
  │                     ├─► parseChaseStatement(buffer)   [./parse]
  │                     │     ├── pdf-parse → text
  │                     │     ├── chase regex parser
  │                     │     └── llm fallback (Haiku) per failed section
  │                     ├─► insert statements row
  │                     ├─► for each tx: classify(description) [./classify]
  │                     │     ├── rule match (DB-backed)
  │                     │     └── llm fallback (Haiku)
  │                     └─► bulk insert transactions + classification_history
  │
  ├── Records tab ──► RSC query → transactions JOIN categories
  │                  └── action: updateTransactionCategory(id, categoryId)
  │                       ├── upsert classification_rules row from merchant token
  │                       ├── update transactions row + history row
  │                       └── reclassifyAll() — rerun classifier on all rows
  │
  └── Trends tab ──► RSC query → monthly_category_totals (SQL view)
                     └── Recharts LineChart / AreaChart / grid of small charts
```

All writes go through server actions using the service role key. Anon key is not relied on (RLS disabled in v1; single-user model).

## 3. Repo layout

```
myspending/
├── app/
│   ├── (auth)/
│   │   └── login/page.tsx                 # password form, sets app_session cookie
│   ├── (app)/
│   │   ├── layout.tsx                     # Tabs nav, Toaster
│   │   ├── page.tsx                       # redirect → /import
│   │   ├── import/
│   │   │   ├── page.tsx                   # RSC: dropzone + parse history
│   │   │   ├── upload-dropzone.tsx        # client: react-dropzone + form action
│   │   │   └── parse-history-table.tsx    # RSC: filename, date, count, period, status
│   │   ├── records/
│   │   │   ├── page.tsx                   # RSC: filters from searchParams + table
│   │   │   ├── filters-bar.tsx            # client: Select, DatePicker, Slider
│   │   │   ├── records-table.tsx          # client: shadcn Table
│   │   │   └── category-cell.tsx          # client: per-row Select fires action
│   │   ├── trends/
│   │   │   ├── page.tsx                   # RSC: range + granularity + chart toggle + side panel
│   │   │   ├── chart-toggle.tsx           # client: shadcn ToggleGroup
│   │   │   ├── granularity-toggle.tsx     # client: month / week
│   │   │   ├── range-fields.tsx           # client: from/to inputs (month or date)
│   │   │   ├── trend-chart.tsx            # client: Recharts switch on mode
│   │   │   ├── category-totals-panel.tsx  # RSC: per-category totals + MoM/WoW
│   │   │   └── persist-params.tsx         # client: mirror URL params to localStorage
│   │   ├── upload-progress.tsx            # client: layout-level upload provider + bottom progress bar
│   │   └── settings/categories/
│   │       ├── page.tsx                   # CRUD categories
│   │       └── category-form.tsx
│   ├── actions/
│   │   ├── upload-statement.ts            # parse + classify + insert
│   │   ├── update-transaction-category.ts # rule + cascade
│   │   ├── reclassify-all.ts              # idempotent re-run
│   │   ├── categories.ts                  # CRUD
│   │   └── login.ts                       # set app_session cookie
│   ├── api/health/route.ts                # cheap healthcheck
│   ├── globals.css
│   └── layout.tsx                         # root html/body/Toaster
│
├── parse/                                 # importable as @/parse
│   ├── index.ts                           # exports parseChaseStatement
│   ├── pdf-text.ts                        # pdf-parse wrapper
│   ├── chase/
│   │   ├── regex.ts                       # Chase line regexes
│   │   ├── sections.ts                    # split text into sections
│   │   ├── normalize.ts                   # date / amount → cents
│   │   └── llm-fallback.ts                # Haiku JSON extraction
│   ├── dedupe.ts                          # tx-level dedupe key
│   └── types.ts
│
├── classify/                              # importable as @/classify
│   ├── index.ts                           # exports classify()
│   ├── rules.ts                           # load/cache rules, score matches
│   ├── llm.ts                             # Haiku fallback prompt + JSON parse
│   ├── reclassify.ts                      # cascade re-run
│   ├── learn-rule.ts                      # derive new rule from manual edit
│   └── types.ts
│
├── lib/
│   ├── supabase/
│   │   ├── server.ts                      # createServiceClient()
│   │   └── browser.ts                     # createBrowserClient() (currently unused)
│   ├── anthropic.ts                       # cached SDK client
│   ├── hash.ts                            # sha256(buffer) → hex
│   ├── normalize-description.ts           # SHARED by parse + classify
│   ├── money.ts                           # dollars↔cents
│   ├── date.ts                            # parse "MM/DD" with statement year
│   └── env.ts                             # zod-validated process.env
│
├── components/
│   ├── ui/                                # shadcn generated
│   ├── tabs-nav.tsx
│   └── confidence-badge.tsx
│
├── db/
│   ├── migrations/
│   │   ├── 0001_init.sql                  # tables + indexes
│   │   ├── 0002_seed_categories.sql       # 11 default categories
│   │   ├── 0003_view_monthly_totals.sql   # monthly_category_totals view
│   │   └── 0004_view_weekly_totals.sql    # weekly_category_totals view
│   └── README.md
│
├── scripts/                               # local CLI helpers (npx tsx --env-file=.env.local)
│   ├── audit-categories.ts                # read-only summary of statements / txns / classification
│   ├── import-pdfs-local.ts               # mirrors uploadStatement; bypasses server-only
│   ├── reclassify-uncategorized.ts        # serial LLM pass over rows with category_id IS NULL
│   ├── create-bucket.ts                   # one-shot Storage bucket creation
│   └── debug-pdf-*.ts, test-llm.ts        # parser/LLM debugging scaffolding
│
├── middleware.ts
├── tailwind.config.ts
├── tsconfig.json                          # path aliases
├── next.config.ts                         # serverExternalPackages: ['pdf-parse']
├── package.json
├── .env.local.example
└── README.md
```

`tsconfig.json` paths:
```json
"paths": {
  "@/*": ["./*"],
  "@/parse/*": ["./parse/*"],
  "@/classify/*": ["./classify/*"],
  "@/lib/*": ["./lib/*"],
  "@/components/*": ["./components/*"]
}
```

## 4. Database schema

`db/migrations/0001_init.sql`:

```sql
create table categories (
  id text primary key,                       -- slug, e.g. 'restaurants'
  label text not null,
  color text,
  sort_order int not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table statements (
  id text primary key default gen_random_uuid()::text,
  pdf_hash text not null unique,             -- sha256, dedupe key
  storage_path text not null,
  filename text not null,
  account_last4 text,
  period_from date,
  period_to date,
  txn_count int not null default 0,
  status text not null default 'parsed',     -- 'parsed' | 'partial' | 'failed'
  parser_notes jsonb,                        -- which sections fell back to LLM
  uploaded_at timestamptz not null default now()
);
create index statements_period_from_idx on statements(period_from);

create table transactions (
  id text primary key default gen_random_uuid()::text,
  statement_id text not null references statements(id) on delete cascade,
  posted_date date not null,
  description_raw text not null,
  description_normalized text not null,
  amount_cents bigint not null,              -- negative = credit/refund
  category_id text references categories(id) on delete set null,
  classification_source text not null,       -- 'rule' | 'llm' | 'manual'
  classification_confidence numeric(4,3),
  classification_rule_id text,
  dedupe_key text not null,                  -- sha1(date|amount|normDesc)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (statement_id, dedupe_key)
);
create index transactions_posted_date_idx on transactions(posted_date desc);
create index transactions_category_idx on transactions(category_id);
create index transactions_statement_idx on transactions(statement_id);
create index transactions_confidence_idx on transactions(classification_confidence);

create table classification_rules (
  id text primary key default gen_random_uuid()::text,
  pattern text not null,                     -- normalized merchant token
  match_type text not null,                  -- 'exact' | 'prefix' | 'contains'
  category_id text not null references categories(id) on delete cascade,
  confidence numeric(4,3) not null,          -- 1.0 / 0.85 / 0.6
  source text not null default 'manual',     -- 'manual' | 'seed' | 'llm-promoted'
  created_at timestamptz not null default now(),
  is_active boolean not null default true
);
create unique index classification_rules_active_pattern_uq
  on classification_rules(pattern, match_type) where is_active;
create index classification_rules_pattern_idx on classification_rules(pattern);

alter table transactions
  add constraint transactions_rule_fk
  foreign key (classification_rule_id) references classification_rules(id)
  on delete set null;

create table classification_history (
  id bigserial primary key,
  transaction_id text not null references transactions(id) on delete cascade,
  category_id text references categories(id),
  source text not null,                      -- 'rule' | 'llm' | 'manual' | 'cascade'
  rule_id text references classification_rules(id),
  confidence numeric(4,3),
  created_at timestamptz not null default now()
);
create index classification_history_tx_idx
  on classification_history(transaction_id, created_at desc);
```

`db/migrations/0002_seed_categories.sql`:

```sql
insert into categories (id, label, sort_order) values
  ('clothing',       'Clothing',         10),
  ('restaurants',    'Restaurants',      20),
  ('transportation', 'Transportation',   30),
  ('online',         'Online',           40),
  ('subscription',   'Subscription',     50),
  ('gym',            'Gym',              60),
  ('entertainment',  'Entertainment',    70),
  ('groceries',      'Groceries',        80),
  ('travel',         'Travel',           90),
  ('bills',          'Bills/Utilities', 100),
  ('other',          'Other',           999)
on conflict (id) do nothing;
```

`db/migrations/0003_view_monthly_totals.sql`:

```sql
create or replace view monthly_category_totals as
select
  date_trunc('month', posted_date)::date as month,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
where amount_cents > 0    -- exclude credits/payments from spending totals
group by 1, 2;
```

`db/migrations/0004_view_weekly_totals.sql`:

```sql
-- Same shape as monthly_category_totals but bucketed by ISO week.
-- date_trunc('week', ...) returns the Monday of the week containing the date.
create or replace view weekly_category_totals as
select
  date_trunc('week', posted_date)::date as week,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
where amount_cents > 0
group by 1, 2;
```

## 5. Parsing pipeline (`./parse`)

Package: `pdf-parse@^1.1.1`. Declare `serverExternalPackages: ['pdf-parse']` in `next.config.ts`.

Public surface — `parse/index.ts`:
```ts
parseChaseStatement(buffer: Buffer): Promise<{
  transactions: Tx[],
  statementPeriod: { from: string, to: string },  // ISO
  accountLast4: string | null,
  parserNotes: { llmSections: string[], warnings: string[] }
}>
```

Files:
- **`parse/pdf-text.ts`** — Wraps `pdf-parse`; imports `pdf-parse/lib/pdf-parse.js` directly to avoid the CJS test-fixture quirk. Returns `{ text, pageCount }`.
- **`parse/chase/sections.ts`** — Splits raw text by Chase headers (`PAYMENTS, CREDITS AND ADJUSTMENTS` / `PAYMENTS AND OTHER CREDITS`, `PURCHASE(S)`, `FEES CHARGED`, `INTEREST CHARGED`). Returns `{ purchases, payments, fees, interest, headerBlock }`. **Patterns are case-sensitive and end-anchored** (`/^\s*PURCHASES?\s*$/`); a case-insensitive match also fires on the mixed-case summary lines at the top of every statement (`Purchases +$241.36`, `Fees Charged $0.00`), which would push the `Opening/Closing Date` line out of `headerBlock` and break period extraction.
- **`parse/chase/regex.ts`** — Per-section line regex. Purchase line shape: `^(\d{2}/\d{2})\s+(.+?)\s+([-]?\$?[\d,]+\.\d{2})$`. Extracts statement period (`Opening/Closing Date`) and last4 from headerBlock. Exports `extractTxnLines`, `extractStatementPeriod`, `extractAccountLast4`. Note: `parseChaseStatement` scans `headerBlock` for txn lines too — pdf-parse extracts text by visual Y-position and on many Chase statements the `PURCHASES` divider lands *after* the txn rows, orphaning 50+ txns/file. Sign of the amount distinguishes credits from purchases.
- **`parse/chase/normalize.ts`** — `parseAmountToCents("$1,234.56") → 123456`; `parseShortDate("11/03", year)` handles Dec→Jan rollover using statement period.
- **`parse/chase/llm-fallback.ts`** — When a section's `$`-count is materially higher than parsed-row count (or zero rows extracted), call Haiku with section text and a strict JSON schema. `@anthropic-ai/sdk@^0.39.0`, model from `ANTHROPIC_MODEL` env. Records section name in `parserNotes.llmSections`.
- **`parse/dedupe.ts`** — `dedupeKey(tx) = sha1(posted_date|amount_cents|normalizedDescription)`. Used both in-statement (collapse identicals) and at insert time via the `unique(statement_id, dedupe_key)` constraint.
- **`parse/types.ts`** — `Tx = { posted_date, description_raw, description_normalized, amount_cents, dedupe_key }`.

Shared utility — **`lib/normalize-description.ts`**: uppercases, strips trailing store numbers (`#0123`, `STORE 0823`), collapses whitespace, removes city/state suffixes, strips `*` reference codes (`SQ*`, `TST*`, `PAYPAL*`). Used by both parser (to populate `description_normalized` and dedupe) and classifier (to match against rules).

## 6. Classifier (`./classify`)

Public surface — `classify/index.ts`:
```ts
classify(description: string): Promise<{
  label: string                  // category id
  confidence: number             // 0..1
  source: 'rule' | 'llm' | 'manual'
  rule_id?: string
}>
```

Files:
- **`classify/rules.ts`** — Loads active rules once per server-action invocation (in-memory cache keyed on `select max(created_at) from classification_rules`; cheap and avoids stale cache after a cascade). Match algorithm runs the normalized description against every rule:
  - `exact` token match → 1.0
  - `prefix` (description starts with pattern) → 0.85
  - `contains` (substring) → 0.6

  Picks highest-confidence match; ties broken by most recent `created_at` (newer manual rules win).
- **`classify/llm.ts`** — Invoked only when no rule matches. Sends description + the live category list to Haiku, asks for `{label, confidence}` JSON. Validates `label ∈ categories`. If LLM confidence < 0.5, classifies as `other` with the LLM's reported confidence. **Callers must invoke serially**, not via `Promise.all` — Anthropic rate-limits on big statements and the catch in `classify` swallows the failure, silently leaving rows uncategorized. `app/actions/upload-statement.ts` and `classify/reclassify.ts` both use a `for` loop for this reason.
- **`classify/learn-rule.ts`** — Called from `updateTransactionCategory`. Deactivates any active rule whose pattern equals the merchant token (`update ... set is_active=false`). Inserts new rule with `pattern = firstMerchantToken(normalizedDesc)`, `match_type='prefix'`, `confidence=0.85`, `source='manual'`.
- **`classify/reclassify.ts`** — `reclassifyAll()`: streams all transactions in batches of 500, runs `classify()` on each `description_normalized`, updates rows whose category changes, writes a `classification_history` row with `source='cascade'`. **Skips rows whose latest history entry is `source='manual'`** UNLESS the new rule's confidence exceeds the manual confidence — protects manual edits from being clobbered by lower-confidence rules.
- **`classify/types.ts`** — `ClassifyResult`, `Rule`, `MatchType`.

## 7. Supabase setup

- **Project**: one Supabase project, region close to Vercel deploy region.
- **Storage**: one private bucket `statements`. Path scheme: `statements/{sha256}.pdf`. Server-only access via service role.
- **RLS**: **disabled** on all tables for v1. All writes are server-action only via service role; no anon access from browser. Documented in `db/README.md` so it isn't forgotten if multi-user is added.
- **Service role usage**: `lib/supabase/server.ts` exports `createServiceClient()` reading `SUPABASE_SERVICE_ROLE_KEY` + `NEXT_PUBLIC_SUPABASE_URL`. Imported only from `app/actions/**` and RSC `page.tsx` files. Never imported from client components.
- **Migrations**: applied via Supabase CLI (`supabase db push`) against the linked project. Files in `db/migrations/` run lexicographically.

## 8. Frontend tabs

Common chrome — `app/(app)/layout.tsx`: shadcn `Tabs` across the top with three triggers (Import / Records / Trends), shadcn `Toaster`, max-width container. Children are wrapped in `UploadProgressProvider` (`app/(app)/upload-progress.tsx`) so an in-flight `uploadStatement` survives client-side navigation between sub-tabs and shows a fixed-bottom indeterminate progress bar from any page.

### Import tab — `app/(app)/import/page.tsx`
- **Server actions**: `uploadStatement(formData)`
- **Components**:
  - `upload-dropzone.tsx` — `react-dropzone@^14.3.5` + form action. Disables on submit, shows progress.
  - `parse-history-table.tsx` — RSC reading `statements` ordered by `uploaded_at desc`. Columns: filename, uploaded_at, txn_count, period_from..period_to, status badge, "view" link to Records pre-filtered by `?statement=...`.
- **shadcn**: `Card`, `Button`, `Badge`, `Table`, `Toast`

### Records tab — `app/(app)/records/page.tsx`
- **Server actions**: `updateTransactionCategory(txId, categoryId)`
- **URL state**: `?from=&to=&category=&minConfidence=&sort=date.desc`
- **Components**:
  - `filters-bar.tsx` — Category `Select`, two `<input type="date">`s, native `<input type="range">` for min confidence. (Statement filter was removed — random-string filenames weren't useful as a UI affordance. The base-ui `Slider` was swapped for native because the wrapper didn't drive URL state reliably.) The Category `Select`'s `<SelectValue>` uses a render-prop child to display "All" instead of the literal `__all__` sentinel value; base-ui's `Select.Value` does NOT auto-render the selected item's children.
  - `records-table.tsx` — shadcn `Table`. Columns: date, description (tooltip showing raw), category (`category-cell.tsx`), amount, confidence (`<ConfidenceBadge/>`), source.
  - `category-cell.tsx` — inline `Select` of categories. On change calls `updateTransactionCategory`; toasts; `revalidatePath('/records')`.
- **shadcn**: `Table`, `Select`, `Badge`, `Tooltip`, `Toast`

### Trends tab — `app/(app)/trends/page.tsx`
- **Server actions**: none (read-only RSC queries)
- **URL state**: `?from=&to=&mode=lines|stacked|small&granularity=month|week`
- **Components**:
  - `chart-toggle.tsx` — chart-style buttons (Lines / Stacked / Small multiples).
  - `granularity-toggle.tsx` — Monthly / Weekly toggle. Switching clears `from`/`to` since they don't translate cleanly between buckets; the page picks a sensible default per granularity.
  - `range-fields.tsx` — `<input type="month">` for monthly, `<input type="date">` for weekly (page snaps to Monday via `weekStart`).
  - `trend-chart.tsx` — client component switching on `mode`:
    - `lines`: Recharts `LineChart` with one `Line` per category
    - `stacked`: Recharts `AreaChart` with `stackId="1"` per category
    - `small`: CSS grid of `LineChart` instances, one per category
  - `category-totals-panel.tsx` — RSC side panel: per-category total for selected range + delta vs prior bucket (MoM for monthly, WoW for weekly).
  - `persist-params.tsx` — mirrors `from`/`to`/`mode`/`granularity` to `localStorage` (key `myspending:trends-params`) on every change, restores on a bare `/trends` URL. Lets the user navigate away and back without losing their view.
- **Data source**: `monthly_category_totals` for monthly, `weekly_category_totals` for weekly (column names `month` / `week` respectively).
- **Recharts** (`recharts@^2.15.0`): `LineChart`, `Line`, `AreaChart`, `Area`, `XAxis`, `YAxis`, `CartesianGrid`, `Tooltip`, `Legend`, `ResponsiveContainer`

### Categories settings — `app/(app)/settings/categories/page.tsx`
Simple list + form to add/edit/archive categories. Uses `categories.ts` actions.

## 9. Server actions

All in `app/actions/`, marked `"use server"`, use `createServiceClient()`. Inputs validated with `zod@^3.24.0`. All call `revalidatePath` on affected routes.

| Action | Input | Output |
|---|---|---|
| `uploadStatement` | `FormData{ file: File }` | `{ statementId, txnCount, status: 'parsed'\|'partial' } \| { error: 'duplicate'\|'parse_failed', message }` |
| `updateTransactionCategory` | `{ transactionId, categoryId }` | `{ ok: true, cascadedCount }` |
| `reclassifyAll` | `{}` | `{ ok: true, updated }` |
| `createCategory` | `{ id, label, color?, sortOrder? }` | `{ ok: true }` |
| `updateCategory` | `{ id, patch }` | `{ ok: true }` |
| `archiveCategory` | `{ id }` | `{ ok: true }` |
| `login` | `FormData{ password }` | redirects to `/import` on success, sets `app_session` httpOnly cookie |

## 10. Env vars + secrets

`.env.local.example`:
```
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Anthropic
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-haiku-4-5-20251001

# App auth
APP_PASSWORD=
APP_SESSION_SECRET=
```

`lib/env.ts` validates with zod at startup; missing required keys throw before any handler runs.

## 11. Setup steps

1. Create empty private GitHub repo `myspending`.
2. Bootstrap: `npx create-next-app@latest myspending --typescript --tailwind --app --eslint --src-dir=false --import-alias="@/*"` in `Desktop/`. Node 20+.
3. Runtime deps: `npm i @supabase/supabase-js @anthropic-ai/sdk pdf-parse react-dropzone recharts zod date-fns clsx tailwind-merge`
4. Dev deps: `npm i -D @types/pdf-parse supabase`
5. shadcn init + add: `button card table select badge tabs toast tooltip popover calendar slider toggle-group dropdown-menu`
6. `next.config.ts`: `serverExternalPackages: ['pdf-parse']`, `experimental.serverActions.bodySizeLimit: '10mb'`
7. Configure path aliases in `tsconfig.json` (§3)
8. Scaffold `parse/` and `classify/` directories (skeletons first)
9. Create Supabase project; capture URL + service role key
10. `npx supabase login`; `npx supabase link --project-ref <ref>`. (CLI ships as a devDep; no `brew` required.)
11. Write migrations (§4). The CLI looks at `supabase/migrations/` but the canonical location is `db/migrations/` — copy each new file over with a 14-digit timestamp prefix (`20260430190001_init.sql`), then `npx supabase db push`. `/supabase/` is gitignored (CLI cache contains the project ref).
12. Create private Storage bucket `statements` (run `npx tsx --env-file=.env.local scripts/create-bucket.ts` or do it via the Supabase dashboard).
13. Author `middleware.ts` and `/login` page (§8)
14. Build Import tab end-to-end first (best verification target)
15. Build classifier with rules-only path (defer LLM until parser produces real data)
16. Build Records tab with inline category change wired to cascade
17. Add LLM fallback to both parser and classifier
18. Build Trends tab last (depends on data)
19. Push to GitHub; import into Vercel; set env vars; deploy
20. Optional: enable Vercel password protection on top of middleware (defense in depth, paid plan)

## 12. Verification

End-to-end smoke test on the deployed app:

1. **Login**: visit `/`, redirect to `/login`, enter `APP_PASSWORD`, land on `/import`.
2. **Upload**: drop a real Chase PDF. Toast shows statement period + txn count. New row appears in parse history with status `parsed`.
3. **Re-upload same file**: rejected with toast `Duplicate statement`; no new row.
4. **Records**: row count matches toast txn count. Sort default is date desc. Apply category filter; row count drops.
5. **Reclassify**: change a coffee shop row from `other` → `restaurants`. Expect:
   - Cell updates immediately, toast `Updated and reclassified N other rows`
   - `?category=restaurants` URL shows prior coffee-shop rows under restaurants
   - `classification_rules`: new active rule with `pattern=<merchant token>`; prior conflicting rule `is_active=false`
   - `classification_history`: one `manual` row + `cascade` rows for siblings
6. **Trends**: set range to last 6 months; toggle through `lines`/`stacked`/`small`; chart and side panel both update with non-zero totals + delta-vs-prior-bucket arrows. Switch granularity to Weekly; range resets to last 12 weeks; chart re-renders against `weekly_category_totals`; deltas now compare last week vs the prior week. Navigate to `/records` and back via the nav — range/mode/granularity persist (mirrored to `localStorage`).
7. **Confidence filter**: drag confidence slider to ≥0.9; only rule-matched (or LLM-high-confidence) rows remain.
8. **LLM fallback** (manual): upload a PDF with a section the regex can't parse (or temporarily break the regex). `statements.parser_notes.llmSections` contains the section name; transactions still appear in Records.

## 13. Commit increments (v1 build sequence)

Each commit is small, reviewable, and leaves the tree in a working state. You approve before I move to the next.

1. **Bootstrap project** — `package.json`, Next.js 15 App Router scaffold, TS, Tailwind, ESLint, `tsconfig.json` path aliases, `next.config.ts`, `.env.local.example`, `.gitignore`, empty `parse/` and `classify/` directories with `index.ts` stubs, `README.md` skeleton.
2. **shadcn init + base UI components** — install shadcn, generate the components used across tabs (button, card, table, select, badge, tabs, toast, tooltip, popover, calendar, slider, toggle-group, dropdown-menu), `app/layout.tsx` with Toaster.
3. **DB schema migrations** — `db/migrations/0001_init.sql`, `0002_seed_categories.sql`, `0003_view_monthly_totals.sql`, `db/README.md` with apply instructions.
4. **lib utilities** — `lib/env.ts` (zod validation), `lib/supabase/server.ts` + `browser.ts`, `lib/anthropic.ts`, `lib/hash.ts`, `lib/normalize-description.ts`, `lib/money.ts`, `lib/date.ts`.
5. **Auth gate** — `middleware.ts`, `app/(auth)/login/page.tsx`, `app/actions/login.ts`.
6. **App shell** — `app/(app)/layout.tsx` with Tabs nav, `app/(app)/page.tsx` redirect to `/import`, `components/tabs-nav.tsx`, `components/confidence-badge.tsx`.
7. **Parser (regex-only)** — `parse/pdf-text.ts`, `parse/chase/sections.ts`, `parse/chase/regex.ts`, `parse/chase/normalize.ts`, `parse/dedupe.ts`, `parse/types.ts`, `parse/index.ts`. Unit-testable with a sample Chase PDF.
8. **Classifier (rules-only)** — `classify/rules.ts`, `classify/learn-rule.ts`, `classify/reclassify.ts`, `classify/types.ts`, `classify/index.ts`.
9. **Import tab** — `app/(app)/import/page.tsx`, `upload-dropzone.tsx`, `parse-history-table.tsx`, `app/actions/upload-statement.ts`. End-to-end: upload PDF → parse → rule-classify → DB rows visible in history.
10. **Records tab** — `app/(app)/records/page.tsx`, `filters-bar.tsx`, `records-table.tsx`, `category-cell.tsx`, `app/actions/update-transaction-category.ts`, `app/actions/reclassify-all.ts`. Inline category change writes a rule and cascades.
11. **Categories settings** — `app/(app)/settings/categories/page.tsx`, `category-form.tsx`, `app/actions/categories.ts`.
12. **Trends tab** — `app/(app)/trends/page.tsx`, `chart-toggle.tsx`, `trend-chart.tsx` (lines / stacked / small), `category-totals-panel.tsx`.
13. **LLM fallbacks** — `parse/chase/llm-fallback.ts` wired into `parse/index.ts`; `classify/llm.ts` wired into `classify/index.ts`. Adds `ANTHROPIC_API_KEY` requirement.
14. **Polish + deploy** — error toasts, empty states, loading skeletons, README usage section, Vercel deploy config, env-var checklist.

## 14. Roadmap (post-v1)

Committed backlog — out of scope for v1 build, but planned:

- **Y-axis % toggle in Trends** (share of monthly spend) — easy add, normalize per month before charting.
- **Multi-account / multi-card support** — a `cards` table, `card_id` FK on `statements` and `transactions`. Deferred until a second card is needed.
- **Mobile layout** — Trends small-multiples needs different breakpoint strategy; Records table needs horizontal scroll polish.
- **CSV export** of filtered Records.
- **Recurring-charge detection** — flag subscriptions automatically by spotting same merchant/amount monthly.
- **Confidence calibration on classification** — track per-category accuracy from manual overrides and surface a review queue for low-confidence rows.

Lower-priority ideas (not yet committed):
- Budget alerts — per-category monthly cap with email alert.

---

### Critical files for implementation
- `parse/index.ts`
- `classify/index.ts`
- `app/actions/upload-statement.ts`
- `app/actions/update-transaction-category.ts`
- `db/migrations/0001_init.sql`
