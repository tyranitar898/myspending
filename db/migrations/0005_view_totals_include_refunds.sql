-- Net refunds against the same (bucket, category) so Trends shows
-- spend - refunds, not gross spend. Replaces the views from 0003 / 0004.
create or replace view monthly_category_totals as
select
  date_trunc('month', posted_date)::date as month,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
group by 1, 2;

create or replace view weekly_category_totals as
select
  date_trunc('week', posted_date)::date as week,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
group by 1, 2;
