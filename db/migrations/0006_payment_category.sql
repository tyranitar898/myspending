-- Add a 'payment' category for credit-card payments (not actual spend) and
-- move existing rows that were misclassified as 'bills'. A seed rule keeps
-- future statements from going through the LLM.

insert into categories (id, label, sort_order) values
  ('payment', 'Payment', 1000)
on conflict (id) do nothing;

insert into classification_rules (pattern, match_type, category_id, confidence, source)
select 'PAYMENT THANK YOU', 'prefix', 'payment', 1.000, 'seed'
where not exists (
  select 1 from classification_rules
  where pattern = 'PAYMENT THANK YOU' and match_type = 'prefix' and is_active
);

update transactions
set category_id = 'payment'
where description_normalized like 'PAYMENT THANK YOU%';
