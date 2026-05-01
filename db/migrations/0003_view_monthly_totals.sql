create or replace view monthly_category_totals as
select
  date_trunc('month', posted_date)::date as month,
  category_id,
  sum(amount_cents) as total_cents,
  count(*) as txn_count
from transactions
where amount_cents > 0
group by 1, 2;
