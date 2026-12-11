# Weekly Telegram check-in: always show overall budget progress

## Why

The owner reads the Saturday check-in to decide whether to cut spending somewhere
(skip a meeting, skip an unneeded food/drink order). Today the message only lists
budgets at ≥ 80% and is not sent at all when none are, so early in the month there
is no signal, and there is never a sense of pace or of what is left per day.

## Goals

- The weekly message is always sent (when weekly alerts and budget alerts are on and
  the user has at least one budget) and opens with overall month progress.
- It shows: total spent vs total budget, % of month elapsed with a pace verdict,
  remaining amount per remaining day, total month spend including unbudgeted
  categories, and the top 3 categories by spend over the last 7 days.
- When something needs attention, the existing 📒 budget (≥ 80%) and 🎯 goal sections
  follow; otherwise one line "✅ Không có mục nào cần lưu ý."

## Non-goals

- No schedule change (stays Saturday 20:00 VN), no new settings, no schema change.
- No change to other bot commands.

## Message shape

```
📬 Check-in tuần · tháng 12

💰 Ngân sách: 8,2tr / 11,1tr (74%)
📅 Tháng đã qua 35% → 🟡 đang chi nhanh hơn lịch
👉 Còn 2,9tr cho 20 ngày ≈ 145k/ngày
🧾 Tổng chi tháng (cả mục ngoài ngân sách): 14,5tr
🔎 7 ngày qua chi nhiều nhất: Ăn uống 1,2tr · Cafe 400k · Grab 250k

✅ Không có mục nào cần lưu ý.
```

## Rules

- Amounts are `net_amount` from `transactions_net` (settled repayments netted out).
- Total budget = sum of every budget's limit; budgeted spend = sum of every budget's
  spent. Nested budgets would be double counted; none exist today (cut after audit,
  noted in code).
- Pace: 🔴 spent > budget; 🟡 spent% > elapsed% + 5; otherwise 🟢.
- Days left includes today. Per-day = max(budget − spent, 0) / days left; when over
  budget, the 👉 line says how much it is over instead.
- Top 3 over the last 7 days (today included) by category name; uncategorized → "Khác".
- Inactivity section and the closing hint stay as they are.

## Approaches

1. **Extend `buildWeeklyAlert` (chosen).** One file, reuses its queries; the math goes
   into a pure exported function so it can be unit-tested.
2. A new daily cron/message: rejected, the owner did not ask for a cadence change.
3. Reuse the web `useBudgetHealth` logic: rejected, it lives in the web bundle and the
   edge function cannot import it.

## Build notes

- File: `supabase/functions/_shared/telegram-weekly-alerts.ts`. Widen the expense query
  to `amount:net_amount,category_id,date` from `min(monthStart, today − 6)`.
- Tests: a vitest file under `web/src/features/telegram/__tests__/` for the pure function
  (pace thresholds, over budget, empty week).
- Only `telegram-weekly-alerts` imports this file; `telegram-config` calls it over HTTP.
- Deploy `telegram-weekly-alerts`, then
  dry-run the function for the owner to preview the real message.
