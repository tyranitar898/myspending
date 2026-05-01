# myspending

Personal Chase credit-card statement tracker. Parse PDFs → classify transactions → visualize trends.

See [`plan.md`](./plan.md) for the full implementation plan.

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind v4
- Supabase (Postgres + Storage)
- Anthropic Claude Haiku (LLM fallbacks)
- shadcn/ui + Recharts

## Local development

```bash
cp .env.local.example .env.local   # fill in Supabase + Anthropic keys + APP_PASSWORD
npm install
npm run dev
```

## Layout

- `app/` — Next.js routes (Import / Records / Trends tabs + login + settings)
- `parse/` — Chase PDF → structured transactions
- `classify/` — transaction description → category + confidence
- `lib/` — shared utilities (env, supabase clients, normalization, money helpers)
- `db/migrations/` — SQL schema applied via Supabase CLI
