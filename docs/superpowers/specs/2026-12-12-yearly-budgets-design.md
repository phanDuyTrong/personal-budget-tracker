# Yearly budgets (per-budget "Tính theo năm" switch)

## Why

Some categories are lumpy: nothing for months, then one purchase (e.g. "Tool công việc",
50k/month, 459k spent in one go → 918%). The owner thinks of these as a yearly allowance
of 12 × the monthly amount. The monthly view should not scream over-budget for them, and the
monthly total (used to decide whether to cut everyday spending) should not be distorted by one
purchase, while still adding up to the real yearly spend.

## Goals

- A per-budget switch "Tính theo năm". The owner still enters the monthly amount.
- When on, that budget's own card shows: limit = amount × 12, spent = this calendar year's
  spend from 1 Jan to the end of the viewed month, % and colors from those (80/100 thresholds).
  A small "Theo năm" label marks it.
- In the monthly total, a yearly budget contributes limit = amount and
  spent = (its year-to-date spend) ÷ 12. Monthly budgets are unchanged.
- Same rules on: Budgets page, Dashboard budget health (cards + total ring), the quick budget
  hint in the transaction form, the bot's budget command, the Saturday check-in.

## Non-goals / anti-goals

- No yearly amount input, no rolling 12-month window, no rollover logic.
- Do not change how monthly budgets are calculated or which categories count toward a budget
  (each reader keeps its current category matching).

## Decided

- Year = calendar year.
- Totals use YTD ÷ 12 (owner's choice over capping at the monthly amount: the sum over the
  year equals real spend). Accepted trade-off: a past month's total shifts slightly when later
  purchases happen in the same year.
- The unused "Chuyển dư sang tháng sau" (rollover) checkbox is replaced by the switch; the
  `rollover` column stays, unused.

## Approaches

1. **New column `budgets.is_yearly boolean not null default false` (chosen).** Clear, no data
   rewrite.
2. Reuse `period = 'yearly'`: rejected, `period` describes the cadence of the entered amount,
   which stays monthly.
3. Reuse `rollover`: rejected, the name would lie about the behaviour.

## Build notes

- Migration adds `is_yearly`; update `web/src/types/db.ts`.
- One small pure helper per runtime, same rule, each pointing at the other in a comment:
  `web/src/features/budgets/period.ts` and `supabase/functions/_shared/budget-period.ts`
  (the Vite dev server does not serve files outside `web/`). The web copy is fully tested;
  one parity test checks the edge copy gives the same output. Input: amount, isYearly,
  monthSpent, ytdSpent. Output: `limit`, `spent` (card values) and `totalLimit`,
  `totalSpent` (contribution to the monthly total).
- Readers always fetch YTD rows (no gating, cut after audit); the YTD range is
  1 Jan of the viewed month's year → end of the viewed month (bot command: of `range.end`).
  A month in a past year uses that year (tested).
- Readers keep `amount` untouched (the edit form pre-fills from it) and expose the helper's
  fields; UI reads `limit`/`spent` for cards and `totalLimit`/`totalSpent` for totals.
- Create/update mutations, edit pre-fill and the Insert type in `db.ts` carry `is_yearly`.
- `summarizeOverallBudget` uses `totalLimit`/`totalSpent` (+ one yearly case in
  `money.test.ts`). The transaction form's budget hint gets its own YTD query.
- i18n: switch label + "Theo năm" in vi and en; delete the dead `rolloverLabel`/`rolloverShort`.
- Migration `20261212000000_add_budget_is_yearly.sql`. Deploy order: migration, edge
  functions (`telegram-webhook`, `telegram-weekly-alerts`), then web.
- After deploy and with the owner's OK, turn the switch on for "Tool công việc" and check
  the Dashboard and a dry-run check-in.
