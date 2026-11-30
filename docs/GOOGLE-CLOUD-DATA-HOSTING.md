# Thông tin hạ tầng lưu trữ dữ liệu Digistay trên Google Cloud

**Đơn vị vận hành:** Công ty TNHH Giải pháp số DIGISO (MST: 0316725362)  
**Nền tảng:** Digistay (https://digistay.vn)  
**Mục đích tài liệu:** Cung cấp thông tin vị trí máy chủ và biện pháp bảo vệ dữ liệu cá nhân phục vụ hồ sơ tuân thủ theo **Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15** và **Nghị định 356/2025/NĐ-CP**.

---

## 1. Vị trí đặt máy chủ lưu trữ dữ liệu
- **Nhà cung cấp hạ tầng đám mây:** Google Cloud Platform (GCP)
- **Quốc gia / Khu vực đặt máy chủ (Region):** **Singapore (`asia-southeast1`)**
- **Thành phần lưu trữ tại `asia-southeast1`:**
  - Cơ sở dữ liệu chính (PostgreSQL) lưu trữ thông tin tài khoản chủ cơ sở, cấu hình cơ sở lưu trú, đơn đặt phòng và thông tin khách lưu trú.
  - Hệ thống sao lưu dự phòng tự động hằng ngày (encrypted backups) nằm cùng khu vực `asia-southeast1`.
  - Bộ nhớ đệm phiên làm việc và giới hạn truy cập (Redis).

## 2. Biện pháp bảo mật kỹ thuật
- **Mã hóa đường truyền:** 100% kết nối sử dụng giao thức **HTTPS / TLS 1.3**.
- **Mã hóa dữ liệu nhạy cảm tại tầng ứng dụng:** Số định danh cá nhân (CCCD / Hộ chiếu), ảnh giấy tờ tùy thân và các khóa tích hợp thanh toán được mã hóa bằng thuật toán **AES-256-GCM** (kèm AAD gắn chặt theo từng bản ghi).
- **Kiểm soát truy cập theo vai trò (RBAC):** Chỉ Chủ cơ sở và Quản lý được phân quyền xem số và ảnh CCCD/Hộ chiếu của khách lưu trú; mọi lượt truy cập đều được ghi **nhật ký hệ thống (Audit Log)**.
- **Lưu trữ có thời hạn & quyền xóa:** Ảnh giấy tờ tùy thân tự động xóa sau thời hạn chủ cơ sở thiết lập (mặc định 30 ngày sau khi trả phòng), đồng thời hỗ trợ xóa/ẩn danh dữ liệu cá nhân của từng khách theo yêu cầu.
