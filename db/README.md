# Database

Schema for myspending. Migrations live in `migrations/` and are applied in lexicographic order.

## Apply migrations

Migrations are applied via the Supabase CLI:

```bash
# one-time
supabase login
supabase link --project-ref <YOUR_PROJECT_REF>

# every time the migrations change
supabase db push
```

For local dev against a Supabase Branch or self-hosted instance, the same command works once the project is linked.

## Storage bucket

In addition to the SQL migrations, the app expects a **private** Storage bucket named `statements`. Create it once via the Supabase dashboard (Storage → New bucket → name `statements`, public off).

## RLS

Row-level security is **disabled** on all tables. This is intentional for v1: the app is single-user, all writes go through Next.js server actions using the service role key, and the anon key is not used in the browser. If multi-user support is added later, enable RLS on every table and add a `user_id` column.

## Tables

- `categories` — user-editable category list. Seeded by `0002_seed_categories.sql`.
- `statements` — one row per uploaded PDF (hash, storage path, period, txn count, parser notes).
- `transactions` — parsed line items. Joined to `categories` via `category_id`. Unique on `(statement_id, dedupe_key)`.
- `classification_rules` — keyword -> category rules. Versioned via `created_at`; old rules are soft-deactivated by setting `is_active = false`.
- `classification_history` — audit log of every classification (rule / llm / manual / cascade).

## Views

- `monthly_category_totals` — used by the Trends tab. Sums `amount_cents` per (month, category), so refunds net against purchases in the same category and a bucket can go negative.
- `weekly_category_totals` — same shape, bucketed by ISO week (Monday). Used by Trends when granularity is set to weekly.
