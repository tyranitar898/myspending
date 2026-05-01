-- Categories: user-editable, seeded with defaults in 0002.
create table categories (
  id text primary key,
  label text not null,
  color text,
  sort_order int not null default 0,
  is_archived boolean not null default false,
  created_at timestamptz not null default now()
);

-- Statements: one row per uploaded PDF.
create table statements (
  id text primary key default gen_random_uuid()::text,
  pdf_hash text not null unique,
  storage_path text not null,
  filename text not null,
  account_last4 text,
  period_from date,
  period_to date,
  txn_count int not null default 0,
  status text not null default 'parsed',
  parser_notes jsonb,
  uploaded_at timestamptz not null default now()
);

create index statements_period_from_idx on statements(period_from);

-- Transactions: one row per parsed line item.
create table transactions (
  id text primary key default gen_random_uuid()::text,
  statement_id text not null references statements(id) on delete cascade,
  posted_date date not null,
  description_raw text not null,
  description_normalized text not null,
  amount_cents bigint not null,
  category_id text references categories(id) on delete set null,
  classification_source text not null,
  classification_confidence numeric(4,3),
  classification_rule_id text,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (statement_id, dedupe_key)
);

create index transactions_posted_date_idx on transactions(posted_date desc);
create index transactions_category_idx on transactions(category_id);
create index transactions_statement_idx on transactions(statement_id);
create index transactions_confidence_idx on transactions(classification_confidence);

-- Classification rules: keyword -> category.
create table classification_rules (
  id text primary key default gen_random_uuid()::text,
  pattern text not null,
  match_type text not null,
  category_id text not null references categories(id) on delete cascade,
  confidence numeric(4,3) not null,
  source text not null default 'manual',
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

-- Classification history: audit log.
create table classification_history (
  id bigserial primary key,
  transaction_id text not null references transactions(id) on delete cascade,
  category_id text references categories(id),
  source text not null,
  rule_id text references classification_rules(id),
  confidence numeric(4,3),
  created_at timestamptz not null default now()
);

create index classification_history_tx_idx
  on classification_history(transaction_id, created_at desc);
