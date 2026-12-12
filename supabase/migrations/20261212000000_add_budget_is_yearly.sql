-- A yearly budget is entered as a monthly amount but tracked against
-- 12 x amount over the calendar year (see budget-period helpers).
alter table public.budgets
    add column if not exists is_yearly boolean not null default false;
