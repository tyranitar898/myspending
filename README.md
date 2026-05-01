# myspending

Personal Chase credit-card statement tracker. Parse PDFs → classify transactions → visualize trends.

See [`plan.md`](./plan.md) for the full implementation plan.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind v4
- Supabase (Postgres + Storage)
- Anthropic Claude Haiku (LLM fallbacks for parser + classifier)
- shadcn/ui + Recharts

## Setup

### 1. Create a Supabase project

- Go to [supabase.com](https://supabase.com) → new project.
- Copy the project URL, anon key, and service role key into `.env.local` (see step 3).
- Storage → New bucket → name `statements`, **private**.

### 2. Apply the database schema

Install the Supabase CLI (`brew install supabase/tap/supabase`), then:

```bash
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>
supabase db push
```

Migrations live in [`db/migrations/`](./db/migrations/).

### 3. Configure local env

```bash
cp .env.local.example .env.local
```

Required:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role key (server-only writes) |
| `APP_PASSWORD` | The single password that gates the app |
| `APP_SESSION_SECRET` | 32+ char random string used to sign the session cookie |

Optional (enables LLM fallbacks):

| Variable | Default | Purpose |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | _unset_ | Without it, sparse-section parser fallback and unmatched-rule classifier fallback are disabled |
| `ANTHROPIC_MODEL` | `claude-haiku-4-5-20251001` | Override to a different Claude model |

### 4. Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) → land at `/login` → enter `APP_PASSWORD`.

## Deploying to Vercel

1. Push this repo to GitHub.
2. Import into Vercel.
3. Set every env var from step 3 in **Project Settings → Environment Variables** (Production + Preview).
4. Deploy. The middleware will gate all routes except `/login`.

## Layout

- `app/(auth)/login/` — password gate
- `app/(app)/import/` — upload PDFs + parse history
- `app/(app)/records/` — filterable transaction table with inline category override
- `app/(app)/trends/` — monthly trends with multi-line / stacked / small-multiples toggle
- `app/(app)/settings/categories/` — category CRUD
- `app/actions/` — server actions
- `parse/` — Chase PDF → structured transactions (regex + Haiku fallback)
- `classify/` — description → category + confidence (rules + Haiku fallback)
- `lib/` — env, supabase clients, normalization, money/date helpers, session
- `components/ui/` — shadcn components
- `db/migrations/` — SQL schema applied via Supabase CLI

## Usage notes

- **Re-uploading the same PDF** is rejected based on SHA-256 of the file contents.
- **Manual category override** in the Records tab learns a prefix rule on the merchant token and cascades over historical rows. Manual edits are protected from being clobbered by lower-confidence rules.
- **Categories are user-managed** — add, archive, restore on `/settings/categories`. The `other` category is protected from archiving.
- **Confidence** comes from rule match strength (exact 1.0, prefix 0.85, contains 0.6) or the LLM's self-reported value clamped to [0, 1].
