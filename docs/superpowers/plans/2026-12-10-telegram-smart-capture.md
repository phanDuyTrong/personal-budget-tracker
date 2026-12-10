# Telegram Smart Capture Implementation Plan (trimmed after ponytail audit)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** The Telegram bot fills category, contact and transfer direction the way the user does. Contacts stay in the description, and the user's transfer phrases are applied. No AI is involved.

**Architecture:**
- Fix the root causes in `_shared/telegram-parser.ts`: the fuzzy category match, stripping contacts out of the description, and the bare "nap/rut/chuyen" transfer keywords. Add the three transfer phrases.
- Measure the result with a backtest.
- If and only if category accuracy is still below 80%, improve the existing `loadSpendingPatternProfile`: read the full history, add an exact-phrase match, use one threshold. Do not add a new model module.

**Spec:** `docs/superpowers/specs/2026-12-10-telegram-smart-capture-design.md`

## Global Constraints

- No AI, no schema migration, no web UI or template changes.
- Low confidence leaves the field in `unmatched`, so the existing button prompt asks.
- Transfer phrases:
  - "chuyển tiền" means a transfer.
  - "đổi tiền mặt" means Tài khoản → Tiền mặt.
  - "nạp/nộp tiền vào tk|tài khoản" means Tiền mặt → Tài khoản.
  - A transfer's category defaults to "Chuyển tiền".
  - "nạp tiền điện thoại" stays an expense.
- Targets on the Telegram-entered transactions: category ≥ 80% (baseline about 58%), contact ≥ 89%.
- Prod dumps stay in the scratchpad and are never committed. Deploy `telegram-webhook` only after the user approves the numbers.
- If the target is still missed after Task 3, report to the user. Do not build a new model.

## Review Focus

- "uống cà hê 49k" must not get a contact or category from a weak vote.
- "mua quà cho cháu" must not create a contact. "mua quà ín tặng" must pick Ín.
- "nạp 50k tiền điện thoại" and "nạp 4G" must stay expenses.
- An empty history must still parse.
- With duplicate names (Ín ×2, several "Tiền mặt"), pick the one used most.

### Task 1: Parser fixes (`telegram-parser.ts`, tests in `web/src/features/telegram/__tests__/parser.test.ts`)

Steps:
1. Write the failing tests:
   - "40k đi ăn với ín" → description "đi ăn với ín", contact Ín.
   - "mua nước sâm cho ín 10k tiền mặt" → description "mua nước sâm cho ín", wallet cash.
   - "uống cà hê 49k" → category null (no fuzzy match).
   - "đổi tiền mặt 500k" → transfer, account → cash, category Chuyển tiền.
   - "nạp tiền vào tk 1tr" and "nộp tiền vào tài khoản 1tr" → transfer, cash → account.
   - "chuyển tiền từ tài khoản sang tiền mặt 200k" → transfer.
   - "nạp 50k tiền điện thoại" → expense.
   - "mua quà cho cháu 100k" → no contact.
   - With duplicate Ín contacts and `context.contactUsage`, pick the more-used one.
2. Run the tests and watch them fail.
3. Implement:
   - Remove the `findBest(categories, input, 55)` fallback, keeping only an exact category-name phrase.
   - In `cleanDescription`, stop stripping contacts and the `voi|cho|with|for|to` connectors.
   - Phrase rules run before `detectType`.
   - Remove the bare `nap|rut|chuyen` from `TRANSFER_KEYWORDS` and add `rut tien`.
   - Contact: a whole-token match of the contact name in the text. Duplicates are resolved by the optional `context.contactUsage` / `context.walletUsage` (`Record<id, count>`).
4. Run the tests until they pass, then commit.

### Task 2: Backtest (`scripts/backtest-telegram-parse.mjs`, about 40 lines, run with `npx -y tsx`)

Input dump (scratchpad JSON): wallets, categories, contacts, history rows `{description,type,category_id,contact_id,wallet_id,to_wallet_id,created_at}`, and cases (non-template Telegram memories joined to their final transaction).

For each case, run parser + profile-equivalent (history before the case) → print category/contact/type/wallet accuracy and unmatched rate. Commit the script.

### Task 3 (only if category < 80%): fix the existing profile

In `telegram-webhook/index.ts` `loadSpendingPatternProfile`:
- Page through the full history, selecting only the needed columns.
- Add an exact normalized-phrase match that reuses the latest row.
- Use a single `ACCEPT` threshold.

The scoring is moved into a pure function in `_shared` so the backtest and tests can use it. Re-run the backtest, then commit.

Hand-off: report the numbers to the user, deploy `telegram-webhook` after approval, and push or open a PR only when asked.
