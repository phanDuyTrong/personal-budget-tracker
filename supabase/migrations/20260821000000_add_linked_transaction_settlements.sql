-- Link a reimbursement/income row to the expense row it settles, so spending
-- reports can net out pass-through cash flow (lending, fronting bills, gold
-- trading via a contact) instead of counting both legs as real income/spend.
--
-- Direction: set on the repayment (income) row, pointing at the original
-- expense row. Many income rows may point at the same expense row (e.g. a
-- fronted group bill repaid by several people separately).

alter table public.transactions
    add column if not exists linked_transaction_id uuid references public.transactions(id) on delete set null;

alter table public.transactions
    add constraint transactions_linked_transaction_not_self
    check (linked_transaction_id is null or linked_transaction_id <> id);

create index if not exists transactions_linked_transaction_id_idx
    on public.transactions (linked_transaction_id);

-- Postgres FK checks run with elevated privilege and bypass RLS, so without
-- this guard a user could set linked_transaction_id to another user's
-- transaction id (which they could never SELECT) as long as they can guess
-- or otherwise learn the UUID.
create or replace function public.enforce_linked_transaction_same_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
    linked_user_id uuid;
begin
    if new.linked_transaction_id is null then
        return new;
    end if;

    select user_id into linked_user_id
    from public.transactions
    where id = new.linked_transaction_id;

    if linked_user_id is null or linked_user_id <> new.user_id then
        raise exception 'linked_transaction_id must reference a transaction owned by the same user';
    end if;

    return new;
end;
$$;

drop trigger if exists enforce_linked_transaction_same_user on public.transactions;
create trigger enforce_linked_transaction_same_user
    before insert or update of linked_transaction_id on public.transactions
    for each row
    execute function public.enforce_linked_transaction_same_user();

-- net_amount is the "reported" amount for spending/income totals:
--   * expense rows: reduced by the sum of any income rows that settle them,
--     floored at 0 (never negative, never inflates spend).
--   * income rows that are themselves a settlement (linked_transaction_id set):
--     zeroed out, since they're a repayment, not new income.
--   * everything else: unchanged.
--
-- Known simplification: if repayments overshoot the original expense, the
-- excess is dropped rather than surfaced as real income. This only ever
-- under-states net income, never overstates spending, which is the actual
-- problem being fixed.
--
-- security_invoker is required (Postgres >= 15): without it, a view runs
-- with its owner's privileges and silently bypasses RLS on the underlying
-- transactions table.
create or replace view public.transactions_net
with (security_invoker = true) as
select
    t.*,
    (t.linked_transaction_id is not null) as is_settlement,
    case
        when t.type = 'expense' then
            greatest(
                t.amount - coalesce((
                    select sum(r.amount)
                    from public.transactions r
                    where r.linked_transaction_id = t.id
                ), 0),
                0
            )
        when t.linked_transaction_id is not null then 0
        else t.amount
    end as net_amount
from public.transactions t;

grant select on public.transactions_net to authenticated;
