-- weekly_category_totals: same shape as monthly_category_totals but bucketed
-- by ISO week. Postgres `date_trunc('week', ...)` returns the Monday of the
-- week containing the date, which is what the Trends weekly view renders.
create or replace view weekly_category_totals as
select
  date_trunc('week', posted_date)::date as week,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
where amount_cents > 0
group by 1, 2;
