# Telegram smart capture: design

Date: 2026-12-10. Status: approved in conversation.

## Intent

The user enters transactions by messaging the Telegram bot, for example "40k đi ăn với ín". The bot should fill category, contact, wallet and transfer direction the way the user would, by learning from the user's own transaction history. It should do this for free, with no AI calls.

## Evidence (prod, 226 Telegram-entered transactions compared with their final state after web edits)

- The category was wrong in 96 of 226 (42%). The main cause is fuzzy matching of category names: the token "cho" pulls in "Cho tiền người thân" (for example "uống cà hê 49k", "ăn hủ tiếu 154k", "bơm lốp xe 20k").
- The contact was wrong in 26 of 226 (11%).
- The description drops the contact: "mua nước sâm cho ín" is saved as "mua nước sâm cho" (`cleanDescription` strips matched contacts).
- The AI path has effectively been unused since July 2026 (1 of 316 memories). Today's learning reads only the latest 250 of the ~1,540 transactions.

## Goals

1. Learn category and contact from the user's full transaction history.
2. Keep contact names in the description ("40k đi ăn với ín" is saved as description "đi ăn với ín" with contact Ín).
3. Apply the user's transfer phrases:
   - Message says "Chuyển tiền": treat it as a transfer. Take the wallets from the text (từ/sang/qua…); ask for any that are missing.
   - "Đổi tiền mặt": transfer from Tài khoản to Tiền mặt.
   - "Nạp tiền vào tk" or "Nộp tiền vào tk" (also "tài khoản"): transfer from Tiền mặt to Tài khoản.
   - Transfers default to the category "Chuyển tiền" when it exists.
   - "Nạp tiền điện thoại" stays an expense.
4. Prove the improvement before deploying with an offline backtest. Category accuracy on the 226 Telegram transactions should go from about 58% to at least 80%. Contact accuracy must not drop below the current 89%.

## Non-goals and anti-goals

- No AI calls and no new paid services. The existing AI code path is left as is.
- No web UI changes, no template changes, no schema migration.
- Never guess silently when the evidence is weak. Low confidence keeps the current button prompt.

## Approaches considered

- **A. History vote: exact/near phrase match first, then token voting weighted by IDF over all history (chosen).** Free, deterministic, explainable, and can be backtested.
- B. Nearest neighbour only (top-k similar descriptions). Simpler, but weak for new wording that shares one strong word ("bạc xĩu").
- C. Revive the AI parser. The user declined because of cost.

## Design

1. **History model** (pure function in `_shared`). Built per request from the user's transactions: description, type, category_id, contact_id, wallet_id, to_wallet_id, created_at. All rows are used, not only the latest 250. Telegram parse memories with corrections are added as extra rows with a higher weight.
2. **Category:**
   - (a) If the normalized description, with amount, date and wallet words removed, matches a past description exactly, reuse that row's fields. The most recent row wins.
   - (b) Otherwise sum IDF-weighted token votes per category, restricted to categories that fit the transaction type. Stop and filler words ("mua", "cho", "đi", "với") get near-zero weight automatically through IDF.
   - (c) Name matching only counts an exact category-name phrase found in the text. Remove the fuzzy `findBest(categories, input, 55)` fallback.
   - Confidence is the winner's share of the vote with a minimum-evidence floor. Below the threshold the field stays unmatched, and the existing button prompt lists the top 3 suggestions first.
3. **Contact:**
   - Explicit "với/cho/gửi/trả X" where X matches a contact name, accent-insensitive and accepting single short names such as "ín", is the strongest signal.
   - Duplicate contact names (Ín ×2, Mẹ ×2, Ba ×2 on prod) resolve to the contact used most in history.
   - Otherwise history votes, as for category.
4. **Description:** remove only the amount, date words and wallet phrases. Keep contact names and the connector before them.
5. **Transfer phrases:** handle these before generic type detection. Wallets are resolved by name ("Tài khoản", "Tiền mặt") among the user's own wallets. If a name is missing, fall back to history: the most common from/to pair for that phrase.
6. **Backtest script:** `scripts/backtest-telegram-parse.mjs` (read-only). For each Telegram-entered transaction, train only on rows created before it, then compare with the final saved row. It prints category, contact, wallet and type accuracy for the old and new parser.

## Left to the builder

- Exact thresholds, tuned by the backtest.
- Tokenisation details (accent folding, bigrams).
- Where the model code lives. It should be `_shared` so web tests can import it, as `telegram-parser.ts` is today.

## Deploy

Only after the backtest meets the goals and the user approves: deploy the `telegram-webhook` edge function. No DB migration is needed.
