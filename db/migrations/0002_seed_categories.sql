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
