# Phần mềm chấm công, tính lương, chi lương cho công ty cổ phần phòng khám

## Cách dùng

1. Chép `PhanMemLuong.html` vào máy tính và mở bằng Chrome, Edge hoặc Cốc Cốc. Không cần cài đặt, không cần mạng.
2. **Cài đặt**: tên công ty, mã số thuế, vùng lương tối thiểu, ngày nghỉ tuần, ngày lễ (thêm Tết Âm lịch, Giỗ Tổ và ngày lễ khác của từng năm).
3. **Nhân sự**: thêm người, chọn loại hợp đồng và diện đóng bảo hiểm.
4. **Chấm công**: chọn kỳ lương, bấm "Điền tự động", sửa các ngày nghỉ, nhập ca trực, giờ làm thêm, thưởng, tạm ứng.
5. **Tính & chi lương**: xem cảnh báo, bấm "Chốt lương", in phiếu lương, xuất danh sách chuyển khoản, đánh dấu đã chi.
6. **Cài đặt → Tải file sao lưu** sau mỗi kỳ lương.

Cột "Chi lương" chỉ ghi nhận việc đã trả. Phần mềm không tự chuyển tiền.

## File gửi ngân hàng

**Tính & chi lương → Danh sách chuyển khoản (Excel)** tạo file `.xlsx` gồm STT, số tài khoản, tên không dấu, ngân hàng, số tiền, nội dung. Người thiếu số tài khoản hoặc đã đánh dấu chi không nằm trong file. Mỗi ngân hàng có mẫu chi lương riêng: tải mẫu của ngân hàng rồi dán các cột vào đúng vị trí.

## Cổ đông làm việc tại phòng khám

- Có hợp đồng lao động: thêm ở tab Nhân sự như nhân viên, và thêm ở tab Cổ đông với cùng CCCD/MST.
- Quản lý nhưng không hưởng lương: chọn loại "Người quản lý không hưởng lương". Phần mềm tính BHXH 25% + BHYT 4,5% do người đó chịu (mức đóng nhập ở "Mức đóng BH riêng", mặc định bằng lương cơ sở).
- Chỉ góp vốn: chỉ thêm ở tab Cổ đông.

## Thuê khoán tháng

Chọn loại hợp đồng "Ngoài hợp đồng lao động" và cách trả "Khoán trọn tháng". Không đóng bảo hiểm; khấu trừ 10% khi từ 5 triệu trở lên, trừ khi có cam kết. Số tiền không đổi theo chấm công; muốn trừ thì nhập "Khấu trừ khác". Người làm có giờ giấc, chịu sự quản lý và nhận lương hằng tháng có thể bị coi là hợp đồng lao động và bị truy thu bảo hiểm.

## Lương theo thực thu

Ở tab Nhân sự nhập "% hưởng trên thực thu". Mỗi tháng nhập "Thực thu (đ)" ở bảng dưới của tab Chấm công. Phần mềm tính thực thu × %, cộng với lương cố định nếu có (để lương bằng 0 nếu chỉ hưởng %). Khoản này chịu thuế và không tính vào mức đóng bảo hiểm mặc định. Mỗi người một tỷ lệ; chưa hỗ trợ nhiều tỷ lệ theo loại dịch vụ.

## Trả theo giờ, ca chụp hình, PTTT

- **Theo giờ:** chọn cách trả "Theo giờ làm", nhập đơn giá 1 giờ; mỗi tháng nhập số giờ ở bảng dưới tab Chấm công.
- **Giờ làm, đơn giá theo mốc thời gian:** ở tab Nhân sự, chọn tháng bắt đầu áp dụng ở ô Kỳ lương rồi nhập vào bảng theo bằng cấp hoặc bảng mức riêng. Mức giữ nguyên đến mốc sau; các tháng trước mốc không đổi. Ưu tiên: mức riêng, mức bằng cấp, ô Lương. Nâng bằng: trong phiếu sửa người, chọn bằng mới và tháng áp dụng.
- **Số giờ tháng** = ngày chấm công × giờ mỗi ngày; nhập tay sẽ được ưu tiên. Giờ mỗi ngày cũng dùng tính đơn giá làm thêm (mặc định 8).
- **Nhóm dịch vụ:** mỗi dịch vụ thuộc CĐHA, PTTT hoặc khác; bảng lương tách cột theo nhóm. Mọi loại hợp đồng (trừ người quản lý không hưởng lương) đều được cộng.
- **Ca chụp, PTTT:** tab **Ca chụp & PTTT**: lập danh mục (tên, giá, %), rồi nhập từng ca theo người. Tiền hưởng = số ca × giá × %. Một ca chia cho nhiều người (chính, phụ) thì tạo mỗi vai một dịch vụ với % riêng. Giá và % được lưu theo dòng đã nhập.
- Cộng chung với lương cố định và % thực thu; tránh nhập trùng cùng một khoản thu ở cả hai.

## Nạp bảng kê và lưu chứng từ

Tab **Nạp bảng kê & chứng từ**:
- Nạp `.xlsx`, `.csv` hoặc dán từ Excel. Cột: Ngày, Người thực hiện, Dịch vụ, Số ca, Giá, %. Người được nhận theo mã nhân viên hoặc họ tên (bỏ qua dấu và học hàm); phải xem trước rồi mới nạp.
- Ảnh, PDF (dưới 10 MB) lưu trong IndexedDB của trình duyệt, gán theo người chọn hoặc theo tên file, và đi kèm file sao lưu.
- **Báo cáo HIS:** xuất ra Excel rồi nạp. Nhận các tên cột thường gặp (Bác sĩ/KTV thực hiện, Tên dịch vụ kỹ thuật, Số lượng/Số lượt, Ngày thực hiện). Mỗi dòng không có cột số lượng tính 1 lượt. Bảng xem trước có tổng lượt theo người và dịch vụ. Cột người bệnh không được đọc vào dữ liệu lương. Không nhận `.xls` cũ và báo cáo nhóm theo tên bác sĩ (tên nằm ở dòng tiêu đề nhóm).
- Khi lưu PDF **có chữ**, phần mềm đọc bảng bên trong (cần dòng tiêu đề có "Người thực hiện" và "Dịch vụ") và hiện bảng xem trước. PDF scan và ảnh không được đọc (chưa có OCR). Bảng có ô xuống dòng hoặc trộn ô có thể đọc sai: đối chiếu tổng tiền trước khi nạp.

## Bảng báo cáo thuế, BHXH

Tab **Báo cáo** có bảng theo từng người: thu nhập thực trả, miễn thuế, mức đóng BH, giảm trừ, thu nhập tính thuế, thuế, thực lĩnh. Bảng này lấy từ cùng số liệu với bảng thực trả. Phần mềm không tạo sổ lương thứ hai.

## So sánh hợp đồng và thực trả

Tab **Báo cáo**: mức theo hợp đồng khi làm đủ công, số thực trả và chênh lệch theo nguyên nhân. Đây là bảng đối chiếu nội bộ, không phải bảng lương để chi hay kê khai.

## Công nội bộ

Tab **Công nội bộ** là bảng theo dõi ngày đi làm (nhân sự và cổ đông), tách khỏi chấm công lương. Bảng này không tính tiền, không ảnh hưởng bảo hiểm và thuế. Tiền đã trả cho công việc vẫn phải vào bảng lương.

## Cách tính (kỳ lương từ 01/2026)

| Khoản | Mức |
|---|---|
| Người lao động đóng | BHXH 8%, BHYT 1,5%, BHTN 1% |
| Công ty đóng | BHXH 17% + TNLĐ-BNN 0,5%, BHYT 3%, BHTN 1%, KPCĐ 2% |
| Lương cơ sở (trần BHXH = 20 lần) | 2.340.000; từ 07/2026: 2.530.000 |
| Lương tối thiểu vùng I–IV | 2026: 5,31 / 4,73 / 4,14 / 3,70 triệu; từ 2027: 5,70 / 5,08 / 4,45 / 4,04 triệu |
| Giảm trừ gia cảnh | 15,5 triệu; người phụ thuộc 6,2 triệu |
| Biểu thuế luỹ tiến | 5% đến 10tr, 10% đến 30tr, 20% đến 60tr, 30% đến 100tr, 35% trên 100tr |
| Không ký HĐLĐ hoặc HĐLĐ dưới 3 tháng | khấu trừ 10% khi từ 2 triệu/lần; từ 07/2026: 5 triệu |
| Ăn giữa ca chi tiền, miễn thuế | từ 07/2026: tối đa 1,2 triệu/tháng |
| Cổ tức | thuế 5% |

Lương theo công = lương tháng × công hưởng lương / công chuẩn. Lương giờ = (lương + phụ cấp đóng BH) / công chuẩn / 8.

## Giả định và giới hạn — kế toán cần rà trước khi dùng thật

- Số liệu pháp lý lấy từ bài tổng hợp trên mạng (tháng 12/2026), **chưa đối chiếu văn bản gốc**: Luật 109/2025/QH15, NĐ 253/2026, NĐ 161/2026, NĐ 293/2025, NĐ 399/2026.
- Khoản 10% coi mỗi người được trả một lần trong tháng.
- Làm đêm trong giờ chính: chỉ miễn thuế phần phụ trội 30%.
- Làm thêm vượt 40 giờ/tháng: phần vượt bị tính thuế theo tỷ lệ. Giới hạn giờ theo năm không được theo dõi.
- Tiền trực tính theo đơn giá ca và chịu thuế. Giờ làm thêm khi trực phải nhập riêng.
- Với người trả theo ngày công, mức đóng BH mặc định = đơn giá ngày × công chuẩn.
- Chưa có: quyết toán thuế năm, tờ khai thuế, hồ sơ BHXH, lao động nước ngoài / không cư trú, quỹ phép năm, phân quyền đăng nhập.
- "Cộng tác viên" làm việc như nhân viên thật (có giờ giấc, chịu quản lý, trả lương) có thể bị coi là hợp đồng lao động và bị truy thu bảo hiểm.

## Phát triển

Sửa trong `src/`, rồi `node build.js` để tạo lại `PhanMemLuong.html`. Kiểm thử: `node --test test.js`.
Khi luật đổi, thêm một dòng vào bảng `LEGAL` trong `src/engine.js`.
