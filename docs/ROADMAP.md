# Budget Manager: Roadmap

Cập nhật: 2026-12-11. Người quyết định ưu tiên: chủ sản phẩm (Trọng).

Mục tiêu sản phẩm: ghi một giao dịch mất dưới 10 giây (qua web hoặc Telegram), và
mọi con số chi tiêu, dù xem ở web hay bot, đều phản ánh đúng tiền thật đã tiêu.

Cách đọc: **Now** là việc đang làm hoặc chờ duyệt, **Next** là việc kế tiếp đã đủ rõ để
làm, **Later** là ý tưởng chưa đủ bằng chứng. Mỗi mục có lý do và điều kiện hoàn thành.

## Now

| # | Hạng mục | Vì sao | Xong khi |
|---|----------|--------|----------|
| N1 | Deploy bản bù trừ khoản hoàn tiền cho bot Telegram (nhánh `feat/settlement-netting`) | Bot đang cộng cả khoản chi hộ lẫn tiền được trả lại. Tháng 9/2026 bot báo chi 54,7tr, web báo 18,8tr. | PR merge, deploy `telegram-webhook`, báo cáo `/report` tháng 9 khớp web |
| N2 | Backtest Telegram smart capture | Code đã merge (PR #38) nhưng chưa đo. Plan yêu cầu duyệt số trước khi deploy. | Danh mục đúng ≥ 80%, liên hệ đúng ≥ 89%, hoặc quyết định làm Task 3 của plan |

## Next

| # | Hạng mục | Vì sao | Xong khi |
|---|----------|--------|----------|
| X1 | Gợi ý ghép cặp hoàn tiền ngay trên web | Hiện chỉ ghép được bằng script dòng lệnh (`find-settlement-candidates.mjs`). Khoản chi hộ mới phát sinh sẽ lại làm báo cáo sai nếu quên ghép. | Khi lưu một khoản thu, web gợi ý khoản chi phù hợp để ghép bằng một chạm |
| X2 | Bù trừ trong Travel | Web Dashboard/Budgets đã bù trừ, còn Travel (web và bot) vẫn tính tiền thô. Chuyến đi hay có chi hộ bạn bè. | Tổng chi chuyến đi dùng `net_amount` ở cả web và bot |
| X3 | Tự động deploy (nhánh `codex/deploy-pipeline`, chưa có PR) | Deploy tay dễ quên bước, và migration đã từng được chạy tay không ghi lịch sử. | Merge vào `main` sẽ tự build và deploy Firebase; migration chạy qua CLI |
| X4 | Đồng bộ lịch sử migration trên prod | Migration `20260821000000` đã chạy trên prod nhưng không có trong `schema_migrations`. Lần `db push` sau có thể chạy lại hoặc báo lỗi. | `supabase migration list` khớp giữa local và prod |

## Later

- Dọn code thừa ở dashboard (`useNetWorth`, `useCashFlowWaterfall` không còn được dùng).
- Thu nhập thực khi tiền trả lại vượt khoản chi (view hiện bỏ phần dư, chỉ làm thu nhập thấp đi).
- Nhập sao kê ngân hàng (CSV) để giảm ghi tay.

## Đã phát hành

| Mảng | Tính năng | PR |
|------|-----------|----|
| Ghi giao dịch | AI quick add, thao tác hàng loạt, sắp xếp và lọc theo danh mục cha, template xăng hằng tháng | #1, #7–#12, #5, #27, #35 |
| Telegram bot | Ghi giao dịch, trí nhớ tiếng Việt, hỏi lại bằng nút chọn, template, báo cáo, cảnh báo ngân sách, coach tài chính, smart capture | #2–#4, #6, #20–#23, #29–#32, #34, #38 |
| Ngân sách & báo cáo | Budget health explorer, tóm tắt ngân sách web và bot, ẩn số tiền mặc định, múi giờ Việt Nam cho biểu đồ | #28, #33, phần còn lại commit thẳng |
| Travel | Biểu đồ donut, bảng chi tiêu chuyến đi, emoji chuyến đi | #13–#19, #26 |
| Giao diện | Chuyển HeroUI sang shadcn/Radix, làm mới toàn bộ trang, motion, i18n đầy đủ | #36, #37, #39, #40 |
| Dữ liệu | Liên kết khoản hoàn tiền với khoản chi, bù trừ trên web Dashboard và Budgets | (commit thẳng, migration 20260821) |
