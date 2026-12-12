# Yearly Budgets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A per-budget "Tính theo năm" switch: the card shows amount × 12 vs year-to-date spend, while the monthly total counts amount vs YTD ÷ 12.

**Architecture:** New boolean column `budgets.is_yearly`. One pure helper per runtime turns (amount, isYearly, monthSpent, ytdSpent) into card values and total contributions; every budget reader fetches month and YTD spend and uses it.

**Tech Stack:** React + Vite + TanStack Query (web), Supabase Postgres, Deno edge functions, vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-yearly-budgets-design.md`

## Global Constraints

- Year = calendar year; YTD = 1 Jan of the viewed month's year → end of the viewed month.
- Yearly card: `limit = amount * 12`, `spent = ytdSpent`. Total: `totalLimit = amount`, `totalSpent = ytdSpent / 12`.
- Monthly budgets: `limit = totalLimit = amount`, `spent = totalSpent = monthSpent`.
- `amount` is never overwritten in reader output (edit form pre-fills from it).
- All spend comes from `transactions_net.net_amount`. Readers keep their current category matching.
- Copy: vi "Tính theo năm" / "Theo năm", en "Yearly budget" / "Yearly".

## Review Focus

- Viewing a month of a past year → YTD uses that year (Task 1 test `uses the viewed year`).
- Yearly budget with no spend this year → 0%, no NaN (Task 1 test `zero spend`).
- Editing an existing budget keeps its switch state (Task 3 pre-fill check, manual).
- Dashboard sort "budget-asc/desc" sorts by the displayed limit (Task 3 uses `limit`).
- Bot command over a custom range (e.g. "tuần này") still uses the year of `range.end` (Task 4).

---

### Task 1: Migration + helpers

**Files:**
- Create: `supabase/migrations/20261212000000_add_budget_is_yearly.sql` (`alter table public.budgets add column if not exists is_yearly boolean not null default false;`)
- Create: `web/src/features/budgets/period.ts`, `supabase/functions/_shared/budget-period.ts` (same body, each with a comment naming the other)
- Modify: `web/src/types/db.ts` (Budget gets `is_yearly: boolean`; Insert type: optional)
- Test: `web/src/features/budgets/__tests__/period.test.ts`

**Interfaces — Produces:**
- `budgetFigures({ amount, isYearly, monthSpent, ytdSpent }): { limit: number; spent: number; totalLimit: number; totalSpent: number; percentage: number }` (`percentage` = spent / limit × 100, 0 when limit is 0)
- `yearToDateRange(year: number, month1to12: number): { from: string; to: string }` → `{ from: 'YYYY-01-01', to: last day of that month }`

- [ ] Step 1: tests — `monthly budget is unchanged` (50k, month 20k → limit 50k, spent 20k, totals same); `yearly card shows a year` (50k, ytd 459k → limit 600k, spent 459k, percentage 76.5, totalLimit 50k, totalSpent 38250); `zero spend` (yearly, 0 → percentage 0); `uses the viewed year` (`yearToDateRange(2025, 2)` → `{from:'2025-01-01',to:'2025-02-28'}`); `edge copy matches` (import the `_shared` copy, same inputs → `toEqual` web output).
- [ ] Step 2: run `npx vitest run src/features/budgets` in `web/` → FAIL (module missing).
- [ ] Step 3: implement both files and the migration; update `db.ts`.
- [ ] Step 4: run again → PASS. Commit `feat(budgets): add is_yearly column and budget figures helper`.

### Task 2: Web data readers

**Files:**
- Modify: `web/src/features/budgets/hooks.ts` (useBudgets; create/update carry `is_yearly`)
- Modify: `web/src/features/dashboard/hooks.ts` (useBudgetHealth)
- Modify: `web/src/features/dashboard/money.ts` (`BudgetHealthRow` adds `totalLimit`, `totalSpent`; `summarizeOverallBudget` sums those)
- Test: `web/src/features/dashboard/__tests__/money.test.ts`

**Interfaces — Consumes:** Task 1. **Produces:** each budget row = original row + `budgetFigures` output (`spent` replaced by the card value).

- [ ] Step 1: test `summarizeOverallBudget counts yearly budgets at a twelfth` — rows `[{totalLimit:50000,totalSpent:38250},{totalLimit:100000,totalSpent:20000}]` → totalBudget 150000, totalSpent 58250.
- [ ] Step 2: run → FAIL. Step 3: implement. In each reader, query month rows and YTD rows (`yearToDateRange`), per budget sum both, then spread `budgetFigures(...)`. useBudgetHealth: `percentage` and `status` from the helper's `percentage`.
- [ ] Step 4: `npx vitest run` → PASS. Commit `feat(budgets): yearly figures in web readers`.

### Task 3: Web UI

**Files:**
- Modify: `web/src/pages/Budgets.jsx` (form: replace rollover checkbox with `is_yearly` switch, pre-fill from `budget.is_yearly`; cards and status use `b.limit`; page totals use `totalLimit`/`totalSpent`; "Theo năm" label where the period text is shown, lines ~305 and ~344)
- Modify: `web/src/pages/Dashboard.jsx` (lines ~80-81, 213, 245, 710: `amount` → `limit`; show "Theo năm" next to yearly rows)
- Modify: `web/src/pages/Transactions.jsx` (~265 and ~453: `amount` → `limit`)
- Modify: `web/src/lib/i18n.js`, `web/src/lib/i18n-pages.js` (add `budgets.yearlyLabel`, `budgets.yearlyShort`; delete `rolloverLabel`, `rolloverShort`)

- [ ] Step 1: implement. Step 2: `npm run lint && npx vitest run && npm run build` in `web/` → 0 errors, all pass. Commit `feat(budgets): yearly switch in the budget form and yearly cards`.

### Task 4: Telegram

**Files:**
- Modify: `supabase/functions/_shared/telegram-weekly-alerts.ts` (select `is_yearly`; fetch expense rows from `min(1 Jan, today − 6)`; `summarizeBudgetProgress` and the ≥ 80% rows use `budgetFigures`; budgets input type gains `is_yearly?: boolean`)
- Modify: `supabase/functions/telegram-webhook/index.ts` `handleBudgetInsights` (select `is_yearly`; extra YTD query for the year of `range.end`; rows and totals from `budgetFigures`)
- Test: `web/src/features/telegram/__tests__/weekly-progress.test.ts`

- [ ] Step 1: test `counts a yearly budget at a twelfth in the total` — budgets `[{amount:50000,category_id:'grab',is_yearly:true}]`, rows: 459k grab on 2026-12-05, 120k grab on 2026-03-01, today 2026-12-12 → `totalLimit` 50000, `budgetSpent` 48250 (579000/12), `monthSpent` 459000.
- [ ] Step 2: run → FAIL. Step 3: implement. Step 4: run all tests → PASS; `tsc` the two edge files as in the previous change. Commit `feat(telegram): yearly budgets in check-in and budget command`.

### Task 5: Ship (needs owner OK for prod writes)

- [ ] Apply the migration to prod (Supabase MCP `apply_migration`), deploy `telegram-webhook` and `telegram-weekly-alerts`, push, open PR, build and deploy web to Firebase.
- [ ] With the owner's OK: set `is_yearly = true` on "Tool công việc"; verify the Dashboard card (459k / 600k) and a dry-run check-in.
