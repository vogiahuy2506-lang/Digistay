# Kế hoạch triển khai Gói phiên bản DIGISTAY 1.1

**Chủ đề:** Thân thiện với chủ khách sạn mới, hoàn thiện nghiệp vụ giá & tuân thủ pháp lý  
**Phụ trách chính:** Phúc (kỹ thuật) · Hiếu (kiểm thử thực tế & QA)  
**Hạn hoàn thành:** 31/12/2026 · **Mốc user testing:** trước 20/12/2026  
**Nguồn yêu cầu:** Dựng thử khách sạn mẫu *"Mái Ngói Boutique Hội An (DEMO)"* ngày 29/11/2026 (nhìn từ 4 góc: người dùng thông thường, thiết kế trải nghiệm, chuyên gia vận hành khách sạn, chuyên gia pháp lý).

---

## Tổng quan lộ trình theo tuần (Tháng 12/2026)

| Tuần | Task trọng tâm | Độ ưu tiên | Mục tiêu đầu ra |
| :--- | :--- | :--- | :--- |
| **Tuần 1 (01–07/12)** | Task 2, Task 1, Task 11 | Cao | Gộp luồng tạo lần đầu, checklist 7 bước Tổng quan, chân trang pháp lý |
| **Tuần 2 (08–14/12)** | Task 8, Task 12, Task 3 | Cao / TB | Giá mùa & gói giá, Chính sách bảo mật riêng từng KS + bằng chứng đồng ý, chế độ Khách sạn nhỏ |
| **Tuần 3 (15–21/12)** | Task 4, Task 5, **Task 7 (Hiếu)** | Cao / TB | Điền nhanh bằng AI, Upload ảnh hàng loạt + AI phân loại, **Tổng hợp 5 buổi test thực tế trước 20/12** |
| **Tuần 4 (22–31/12)** | Sửa lỗi từ Task 7 + Task 6, 9, 13 | Cao / TB | Thông báo đơn Zalo OA/ZNS, Đề xuất API Channel Manager, DPA + Mã hóa/Nhật ký/Xóa CCCD, nghiệm thu toàn bộ |

---

## Nhóm I — Trải nghiệm lần đầu của chủ khách sạn

### Task 1 `[Cao · Tuần 1/12]` — Danh sách "Việc cần làm để nhận đơn đầu tiên" (7 bước)
- **Vấn đề hiện tại:** Chủ mới tạo cơ sở xong vào trang Tổng quan chỉ thấy các ô số liệu `0`, chưa rõ bước tiếp theo.
- **Triển khai:**
  - Tại đầu trang Tổng quan cơ sở (`src/app/(dashboard)/workspace/[slug]/(property)/properties/[id]/page.tsx`), hiển thị card checklist **7 bước kèm dấu tích và thanh tiến độ**:
    1. Thông tin & ảnh khách sạn
    2. Hạng phòng, giá & ảnh phòng
    3. Chính sách hủy & đặt cọc
    4. Tài khoản nhận tiền (PayOS / SePay / Ngân hàng)
    5. Thông tin pháp lý cơ sở
    6. Xem trước & xuất bản website
    7. Đặt thử một đơn
  - Mỗi bước có **nút đi thẳng tới trang thao tác** và **nút xem đoạn video hướng dẫn tương ứng** (mở đúng chương trong video hướng dẫn ở `/help`).
  - Tự động tính trạng thái hoàn thành từ dữ liệu thật của cơ sở; **tự ẩn danh sách khi hoàn thành đủ 7 bước**.
- **Nghiệm thu:** Một người chưa từng dùng Digistay tự dựng xong khách sạn 4 hạng phòng trong tối đa **30 phút**.

### Task 2 `[Cao · Tuần 1/12]` — Gộp bước tạo Workspace & Cơ sở + Thống nhất loại hình
- **Vấn đề hiện tại:** Người dùng mới phải hiểu 2 khái niệm `"Workspace"` và `"Cơ sở"`, đồng thời gặp 3 bảng loại hình khác nhau (lúc tạo workspace có 3 loại, lúc tạo cơ sở có 7 loại, trang Thông tin khách sạn có 8 loại).
- **Triển khai:**
  - Đổi toàn bộ nhãn `"Workspace"` trên giao diện sang **"Doanh nghiệp của bạn"** (giữ nguyên cấu trúc DB/route nội bộ để không ảnh hưởng dữ liệu hiện có).
  - Trong luồng đăng ký / lần đầu chưa có cơ sở: gom thành **1 form duy nhất** hỏi: *Tên khách sạn, Loại hình, Tỉnh/Thành, Phường/Xã, Địa chỉ, Số điện thoại* → backend tự tạo Workspace cùng tên + Property đầu tiên.
  - Chuẩn hóa **một bảng `PropertyType` duy nhất** dùng chung ở cả lúc tạo mới, danh sách cơ sở và trang Cài đặt cơ sở (`messages/dash/vi/property.json`, `prisma/schema.prisma`).
- **Nghiệm thu:** Người mới chỉ điền 1 form là có ngay khách sạn; loại hình chọn 1 lần hiển thị đúng và đồng bộ ở mọi trang.

### Task 3 `[Trung bình · Tuần 2/12]` — Chế độ "Khách sạn nhỏ" & Sắp xếp lại thanh bên
- **Triển khai:**
  - Thêm chế độ **"Khách sạn nhỏ"** (phù hợp cơ sở dưới 20 phòng, mặc định bật cho chủ mới) trong Cài đặt cơ sở.
  - Khi bật chế độ này, ẩn các mục chưa cần thiết trên thanh bên: *Nhà hàng & Thực đơn*, *Bài viết & Tin tức*, *Khách tiềm năng*, *Sổ quỹ thu chi* (thanh bên còn khoảng **10 mục** cốt lõi).
  - Đưa mục **"Trợ giúp & Hướng dẫn"** lên đầu thanh bên để chủ mới dễ thấy ngay.
  - Trong Cài đặt cơ sở, chủ có thể bật lại các mục bị ẩn bất kỳ lúc nào.

### Task 4 `[Trung bình · Tuần 3/12]` — Nút "Điền nhanh bằng AI" khi tạo cơ sở
- **Triển khai:**
  - Thêm nút **"Điền nhanh bằng AI"** (sử dụng Gemini API): chủ dán đoạn giới thiệu sẵn có của khách sạn (từ fanpage, tờ rơi, trang Google Maps của chính mình).
  - AI bóc tách ra form xem trước để chủ duyệt/sửa: *Mô tả cơ sở, Giờ nhận và trả phòng, Danh sách hạng phòng gợi ý, Tiện ích gợi ý từ mô tả* (ví dụ mô tả có *hồ bơi, bữa sáng, xe đạp* → AI gợi ý đúng 3 tiện ích này).
  - **Ràng buộc:** Chỉ hiển thị để chủ duyệt và chỉnh sửa; **tuyệt đối không tự thêm tiện ích hay hạng phòng** khi chủ chưa bấm duyệt.

### Task 5 `[Trung bình · Tuần 3/12]` — Thêm ảnh một lần cho cả khách sạn + AI phân loại
- **Triển khai:**
  - Tạo giao diện upload nhiều ảnh một lần (kéo thả hoặc chọn nhiều ảnh từ điện thoại).
  - AI tự phân loại ảnh vào các nhóm gợi ý: *Phòng, Hồ bơi, Sân vườn, Bữa sáng* và *gợi ý Ảnh bìa*; chủ chỉ cần chỉnh lại chỗ xếp sai.
  - Bấm xóa ảnh thì **hỏi xác nhận lại hoặc cho hoàn tác trong vài giây**.
- **Nghiệm thu:** Thêm đủ 20 ảnh cho khách sạn 4 hạng phòng trong **dưới 3 phút**.

### Task 6 `[Trung bình · Tháng 12]` — Gửi thông báo đơn mới cho chủ qua Zalo (ZNS / OA)
- **Điều kiện tiên quyết:** Chuẩn bị Zalo Official Account (OA) của Digistay & đăng ký mẫu tin ZNS được Zalo duyệt từ Tuần 1–2.
- **Triển khai:**
  - Thêm cấu hình SĐT Zalo nhận thông báo của chủ cơ sở và service gửi tin Zalo (`src/lib/notifications/zalo.ts`).
  - Gửi tin tự động cho 3 sự kiện: **Đơn đặt mới**, **Khách hủy đơn**, **Khách chuyển tiền cọc**.
  - Trong tin nhắn có **nút mở thẳng tới đúng đơn** trên điện thoại.
- **Nghiệm thu:** Chủ nhận tin Zalo trong vòng **1 phút** sau khi khách đặt; bấm nút trong tin là mở đúng đơn.

### Task 7 `[Cao · Tuần 2–3/12 — Hiếu phụ trách]` — Thử nghiệm thực tế với 5 chủ khách sạn, homestay thật
- **Quy trình:**
  - Sếp giới thiệu 5 chủ khách sạn/homestay thật chưa dùng Digistay.
  - Hiếu để họ tự dựng khách sạn trên điện thoại hoặc máy tính, **không hướng dẫn**, quay màn hình, ghi lại chỗ họ dừng lại, chỗ hỏi, thời gian từng bước.
  - Gửi bảng tổng hợp 5 buổi thử (chỗ vấp, thời gian, ý kiến) cho sếp và Phúc **trước 20/12/2026**.
  - Phúc sửa dứt điểm những chỗ **từ 2 người trở lên cùng vấp** trong Tuần 4.

---

## Nhóm II — Nghiệp vụ khách sạn

### Task 8 `[Cao · Tuần 2/12]` — Hoàn thiện giá theo mùa/lễ, gói giá & giá ở dài ngày
- **Phạm vi dữ liệu & tính giá (`prisma/schema.prisma`, `src/lib/pricing/quote.ts`):**
  - Bổ sung **giá theo mùa / ngày lễ** cho từng hạng phòng: Tết, lễ 30/4, Quốc khánh, Noel (và khoảng ngày tùy chọn).
  - Bổ sung **gói giá (Rate Plan)**: *"Chỉ phòng"* và *"Kèm bữa sáng"*.
  - Bổ sung **giá ở dài ngày** (từ 3 đêm trở lên).
- **Giao diện & đồng bộ:**
  - Đặt đường dẫn và lời giải thích rõ ràng về mục **"Định giá AI"** (`src/lib/pricing/dynamic-pricing.ts`) ngay trong form hạng phòng để chủ dễ hiểu và dùng đúng chỗ.
  - Đồng bộ tính giá giữa Website đặt phòng, Đặt tại quầy và Trợ lý AI.
- **Nghiệm thu:** Chủ đặt được giá Tết cho từng hạng phòng; website và trợ lý AI tính đúng tiền theo ngày lễ và theo gói khách chọn.

### Task 9 `[Trung bình · Tháng 12]` — Lập kế hoạch kết nối sàn cho khách sạn có nhiều phòng cùng hạng
- **Thực trạng:** Trang Kênh OTA đã ghi rõ giới hạn của iCal (chỉ khóa theo từng căn, phù hợp homestay/villa nguyên căn).
- **Đầu ra:** Bản đề xuất **1–2 trang** gửi sếp trong tháng 12, phân tích chi phí, thời gian và việc cần làm cho 2 hướng:
  1. Kết nối qua **Channel Manager trung gian có API** (như Channex, Beds24, Ezee).
  2. Đăng ký làm **đối tác kết nối (Connectivity Partner)** trực tiếp với Booking.com, Agoda.

---

## Nhóm III — Pháp lý

### Task 11 `[Cao · Tuần 1/12]` — Đưa thông tin pháp lý của khách sạn lên website (Luật 19/2023/QH15)
- **Triển khai:**
  - Trong tab *"Pháp lý Doanh nghiệp"*, bổ sung ô **Loại chủ thể** (*Doanh nghiệp* hoặc *Hộ kinh doanh*) và **Số giấy chứng nhận đủ điều kiện an ninh, trật tự** (bên cạnh tên đơn vị, MST, địa chỉ, số giấy phép).
  - Hiển thị đầy đủ các thông tin này ở **Chân trang (Footer)** của website khách sạn.
  - **Nhắc chủ nhập trước khi xuất bản website** (theo **Điều 21 Luật Bảo vệ quyền lợi người tiêu dùng 19/2023/QH15**).
- **Nghiệm thu:** Mọi website khách sạn đã xuất bản đều có tên đơn vị, mã số thuế, địa chỉ ở chân trang.

### Task 12 `[Cao · Tuần 2/12]` — Chính sách bảo mật riêng cho website của từng khách sạn
- **Căn cứ:** Luật Bảo vệ dữ liệu cá nhân **91/2025/QH15**, Nghị định **356/2025/NĐ-CP**.
- **Triển khai:**
  - Tự sinh trang **"Chính sách bảo mật"** cho từng website khách sạn từ mẫu chuẩn (nêu rõ **khách sạn là bên kiểm soát dữ liệu**, **DIGISO là bên xử lý dữ liệu**).
  - Gắn đường dẫn Chính sách bảo mật ở **chân trang** và **ngay dưới nút gửi đặt phòng** kèm thông báo xử lý dữ liệu.
  - Ô nhận ưu đãi qua email, Zalo phải **để trống sẵn** cho khách tự chọn.
  - **Lưu lại thời điểm và nội dung khách đồng ý**; trang quản trị xem được bằng chứng đồng ý của từng khách.

### Task 13 `[Trung bình · Tháng 12]` — Hoàn thiện xử lý dữ liệu khách lưu trú
- **Triển khai:**
  1. **Thỏa thuận xử lý dữ liệu (DPA):** Cho chủ khách sạn bấm đồng ý DPA ngay khi tạo cơ sở và lưu lại lịch sử xác nhận.
  2. **Văn bản nơi đặt máy chủ:** Chuẩn bị văn bản xác nhận hạ tầng **Google Cloud đặt tại Singapore (`asia-southeast1`)** gửi sếp làm hồ sơ với cơ quan chuyên trách nếu cần.
  3. **Bảo vệ CCCD / Hộ chiếu:**
     - Chỉ **Chủ cơ sở và Quản lý** được xem số và ảnh CCCD, hộ chiếu.
     - **Mã hóa** số và ảnh giấy tờ khi lưu trữ.
     - Có **nhật ký truy cập** ghi lại ai đã xem giấy tờ khách.
     - **Tự động xóa ảnh giấy tờ** sau thời hạn chủ chọn.
     - Có **nút xóa dữ liệu của một khách trong 1 lần bấm** khi khách yêu cầu.

---

## Rủi ro & Phụ thuộc cần chốt sớm
1. **Task 6 (Zalo ZNS):** Thời gian Zalo duyệt OA & mẫu tin ZNS mất 3–7 ngày làm việc → cần nộp hồ sơ mẫu tin ngay từ **Tuần 1/12**.
2. **Task 7 (Mốc 20/12):** Cần chốt danh sách 5 chủ khách sạn thật từ Tuần 2 để Hiếu test kịp gửi báo cáo trước **20/12/2026**.
3. **Task 13 (Xóa dữ liệu một khách):** Khi xóa/ẩn danh thông tin định danh cá nhân theo yêu cầu, cần đảm bảo không làm sai lệch số liệu doanh thu/sổ quỹ tổng hợp của khách sạn.
