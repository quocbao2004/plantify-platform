# Thiết kế hệ thống Cho thuê cây cảnh — Plantify (tài liệu kỹ thuật)

> Phiên bản: 1.0 · Ngày: 05/12/2026
> Phạm vi: toàn bộ vòng đời một hợp đồng thuê cây, từ lúc khách chọn cây đến khi quyết toán cọc.
> Tài liệu dựa trên mô hình dữ liệu hiện có trong `backend/apps/rentals`, `backend/apps/catalog`, `backend/apps/payments`, và chỉ ra những gì code còn thiếu (mục 9).

---

## 1–3. Mô hình kinh doanh, tác nhân, chính sách

Đã chuyển sang tài liệu nghiệp vụ **[quy-trinh-nghiep-vu-cho-thue-cay.md](quy-trinh-nghiep-vu-cho-thue-cay.md)** — nguồn duy nhất cho các quy tắc BR-01 → BR-30, bảng giá, phí, SLA và ví dụ minh họa. Các mục dưới đây chỉ mô tả cách hệ thống hiện thực hóa quy trình đó.

---

## 4. Tổng quan quy trình (End-to-end)

```mermaid
flowchart TD
    A[Khách chọn cây cho thuê<br/>+ gói thời hạn] --> B[Hệ thống báo giá<br/>& kiểm tra cây trống]
    B --> C[Gửi yêu cầu thuê<br/>RentalOrder = PENDING]
    C --> D{NV kinh doanh duyệt<br/>≤ 24h}
    D -- Từ chối --> X1[CANCELLED + lý do]
    D -- Cần khảo sát --> D1[Khảo sát mặt bằng<br/>ánh sáng, vị trí] --> D
    D -- Duyệt --> E[Lập HĐ<br/>Contract = DRAFT<br/>Order = APPROVED]
    E --> F{Khách xác nhận<br/>điều khoản}
    F -- Không --> X1
    F -- Ký --> G[Order = CONTRACT_SIGNED]
    G --> H{Thanh toán cọc + kỳ 1<br/>trong 48h}
    H -- Quá hạn / thất bại --> X1
    H -- Thành công --> I[Gán cây vật lý (QR)<br/>Asset = RESERVED<br/>Tạo ShipPlants DELIVERY]
    I --> J[Giao cây & lắp đặt]
    J --> K{Khách ký biên bản<br/>bàn giao}
    K -- Có vấn đề --> I
    K -- OK --> L[Contract = ACTIVE<br/>Order = ACTIVE<br/>Asset = RENTED<br/>Sinh lịch chăm sóc]
    L --> M[Trong kỳ thuê:<br/>chăm sóc định kỳ,<br/>thanh toán định kỳ,<br/>đổi cây khi cần]
    M --> N{Sắp hết hạn<br/>T−14/7/3}
    N -- Gia hạn --> M
    N -- Mua lại cây --> P1[Tạo PurchaseOrder<br/>Asset = RETIRED (đã bán)]
    N -- Trả cây --> O[ShipPlants RETURN<br/>thu hồi + kiểm định]
    P1 --> Q
    O --> Q[Quyết toán cọc<br/>cọc − nợ − bồi thường]
    Q --> R[Refund / thu thêm<br/>Contract = COMPLETED<br/>Order = COMPLETED]
    O --> S[Asset = MAINTENANCE<br/>phục hồi → AVAILABLE]
```

---

## 5. Chi tiết từng giai đoạn

### GĐ 1 — Chọn cây & báo giá
**Tác nhân:** Khách hàng, Hệ thống

1. Khách vào trang **Thuê cây**, lọc theo ánh sáng (`light_requirement`), mức chăm sóc, kích thước, ngân sách.
2. Chọn biến thể (`PlantsDetail`), số lượng, gói thời hạn, ngày bắt đầu (BR-01..03).
3. Hệ thống:
   - Kiểm tra số cây trống theo BR-14 trong khoảng `[start_date, end_date]`.
   - Tính báo giá theo mục 3 (giá) và 4.1 (cọc) của tài liệu nghiệp vụ, hiển thị bảng chi tiết.
4. Khách có thể thêm nhiều loại cây vào **giỏ thuê** (tách riêng giỏ mua).

**Đầu ra:** Báo giá (không lưu DB, tính lại khi gửi đơn).

### GĐ 2 — Gửi yêu cầu thuê
1. Khách nhập địa chỉ lắp đặt, người nhận, SĐT, mô tả không gian (tùy chọn ảnh mặt bằng), ghi chú.
2. Hệ thống **kiểm tra lại tồn + tính lại giá** (chống sửa giá từ client), tạo:
   - `RentalOrder(status=PENDING, order_code=RO-YYYYMMDD-xxxx)`
   - `RentalOrderDetail` cho từng SKU, chốt `rental_price`, `rental_duration_days`, `total_price = rental_price × quantity × tháng × (1 − giảm giá)`.
3. Gửi thông báo cho khách và nhân viên kinh doanh.

> Ở bước này **chưa giữ cây**. Nếu đến lúc thanh toán mà hết cây → NV liên hệ đề xuất cây thay thế.

### GĐ 3 — Duyệt đơn & khảo sát
**Tác nhân:** NV kinh doanh · **SLA:** 24 giờ làm việc

- Kiểm tra: khu vực phục vụ, độ phù hợp cây với không gian (ánh sáng/điều hòa), quy mô đơn.
- Đơn lớn (≥ 10 cây hoặc doanh nghiệp) → **khảo sát tại chỗ** trước khi duyệt; NV có thể chỉnh danh sách cây (khách phải đồng ý lại).
- Kết quả:
  - **Duyệt** → `Order: PENDING → APPROVED`, tạo `RentalContract(status=DRAFT)`.
  - **Từ chối** → `Order → CANCELLED`, bắt buộc ghi lý do, thông báo khách.
- Đơn PENDING quá **72h** không xử lý → cảnh báo quản lý.

### GĐ 4 — Lập & ký hợp đồng
1. Hệ thống sinh HĐ từ mẫu: thông tin hai bên, danh sách cây (SKU, số lượng, giá), thời hạn, tổng giá trị, cọc, lịch thanh toán, tần suất chăm sóc, chính sách mục 4.6–4.7 (tài liệu nghiệp vụ).
2. Xuất PDF → `contract_file_url`.
3. Khách xem HĐ trong app, tick **"Tôi đồng ý điều khoản"** + xác nhận OTP (email/SĐT) → ghi `signed_date`.
4. `Order: APPROVED → CONTRACT_SIGNED`. HĐ vẫn `DRAFT` cho tới khi bàn giao cây.

### GĐ 5 — Thanh toán lần đầu
1. Tạo 2 `Transaction` gắn `rental_contract`:
   - `RENTAL_DEPOSIT` = tổng cọc
   - `RENTAL_RECURRING` = tiền thuê kỳ 1 (hoặc toàn bộ nếu trả trước)
   (có thể gộp một lần redirect VNPay, tách bản ghi khi IPN trả về).
2. VNPay IPN thành công (tái dùng `payments/services/vnpay.py`):
   - Hệ thống **gán cây vật lý**: chọn `PlantAsset` AVAILABLE, sức khỏe tốt nhất → `RESERVED`.
   - Tạo `ShipPlants(ship_type=DELIVERY, status=PENDING)`, đề xuất lịch giao = `start_date`.
3. Quá 48h chưa thanh toán (BR-10) → task Celery hủy đơn, thông báo.

### GĐ 6 — Chuẩn bị & giao cây
**Tác nhân:** NV kho, NV giao nhận

1. NV kho **quét QR** từng cây theo danh sách gán; kiểm tra sức khỏe, vệ sinh lá, thay chậu nếu cần. Cây không đạt → đổi cây khác cùng SKU.
2. Phân công NV giao nhận → `ShipPlants: PENDING → SHIPPING`, `PlantAsset.current_location = "Đang vận chuyển"`.
3. Tại địa điểm khách: đặt cây, hướng dẫn chăm sóc cơ bản, chụp ảnh hiện trạng từng cây.
4. **Biên bản bàn giao**: khách xác nhận trên app/thiết bị của NV (số cây, mã QR, tình trạng, ảnh).
5. Khi xác nhận:
   - `ShipPlants → DELIVERED`, ghi `delivered_date`
   - `PlantAsset → RENTED`, `current_location = địa chỉ khách`
   - `Contract: DRAFT → ACTIVE`, `Order: CONTRACT_SIGNED → ACTIVE`
   - Sinh toàn bộ `MaintenanceTask` theo BR-17 và lịch kỳ thanh toán.
6. Khách không có mặt / từ chối nhận → `ShipPlants → CANCELLED`, hẹn lại (tối đa 2 lần, sau đó áp chính sách hủy mục 4.7).

### GĐ 7 — Trong kỳ thuê
#### 7a. Chăm sóc định kỳ
```mermaid
flowchart LR
    S[MaintenanceTask<br/>SCHEDULED] --> P[NV nhận việc<br/>IN_PROGRESS]
    P --> Q[Quét QR từng cây<br/>tưới, cắt tỉa, bón phân, lau lá]
    Q --> R{health_status}
    R -- GOOD --> C[COMPLETED + ảnh]
    R -- NEEDS_CARE --> C2[COMPLETED<br/>+ lên lịch chăm sóc bổ sung]
    R -- DAMAGED --> D[Mở yêu cầu đổi cây<br/>+ đánh giá lỗi mục 4.6]
```
- Khách nhận thông báo trước 1 ngày; có thể dời lịch (tối đa 1 lần/kỳ).
- Khách cũng có thể **chủ động báo cây yếu** từ app → tạo task chăm sóc bổ sung trong 48h.

#### 7b. Đổi cây (Replacement)
1. NV chăm sóc báo `DAMAGED` hoặc khách báo → quản lý xác định nguyên nhân (BR-19).
2. Tạo `ShipPlants(ship_type=REPLACEMENT)`: mang cây mới (asset mới RESERVED → RENTED), thu cây cũ (→ MAINTENANCE hoặc RETIRED).
3. Lỗi do khách → tạo khoản phí bồi thường, khách thanh toán hoặc trừ cọc khi quyết toán.

#### 7c. Thanh toán định kỳ
- Celery hằng ngày: tạo `RENTAL_RECURRING` cho kỳ kế tiếp (BR-12), gửi link VNPay.
- Xử lý quá hạn theo BR-13.

### GĐ 8 — Gia hạn
1. Celery nhắc T−14/T−7/T−3 (`tasks/expiration_reminders.py`).
2. Khách chọn **gia hạn** (gói mới) → tạo yêu cầu `ExtensionRequest(PENDING)`.
3. Quản lý duyệt (`APPROVED`): cập nhật `end_date` của HĐ và đơn, ghi phụ lục HĐ, sinh thêm kỳ thanh toán + task chăm sóc. Từ chối → thông báo lý do, chuyển sang thu hồi.
4. Không phản hồi đến T0 → mặc định **thu hồi** (không tự gia hạn để tránh tranh chấp).

### GĐ 9 — Kết thúc: thu hồi hoặc mua lại
**Thu hồi:**
1. Tạo `ShipPlants(ship_type=RETURN)` vào ngày `end_date` (hoặc ngày khách hẹn ≤ 3 ngày sau).
2. Tại chỗ: NV quét QR từng cây, **kiểm định** tình trạng (ảnh + mức độ hư hỏng), khách ký biên bản thu hồi.
3. Cây về kho → `PlantAsset: RENTED → MAINTENANCE` (cách ly, phục hồi 3–7 ngày) → `AVAILABLE` hoặc `RETIRED`.

**Mua lại:** tạo `PurchaseOrder` với giá theo BR-22, cây chuyển `RETIRED` (đã bán), không cần thu hồi.

### GĐ 10 — Quyết toán cọc & đóng HĐ
```
Số tiền hoàn = Tổng cọc − Nợ tiền thuê − Phí bồi thường hư hỏng/mất − Tiền mua lại cây cấn trừ cọc (BR-22) − Phí chấm dứt sớm (nếu có)
```
- Kết quả > 0 → tạo `Refund(transaction = giao dịch RENTAL_DEPOSIT, status=PENDING)` → quản lý duyệt → `COMPLETED` (BR-08).
- Kết quả < 0 → tạo giao dịch thu thêm, khách thanh toán.
- Hoàn tất: `Contract → COMPLETED` (hoặc `TERMINATED` nếu chấm dứt sớm), `Order → COMPLETED`; thông báo trong web mời khách đánh giá cây (`reviews`).

---

## 6. Máy trạng thái (State machines)

### 6.1 RentalOrder
```mermaid
stateDiagram-v2
    [*] --> PENDING: Khách gửi yêu cầu
    PENDING --> APPROVED: NV duyệt
    PENDING --> CANCELLED: Từ chối / khách hủy
    APPROVED --> CONTRACT_SIGNED: Khách ký HĐ
    APPROVED --> CANCELLED: Khách không ký
    CONTRACT_SIGNED --> ACTIVE: Bàn giao cây thành công
    CONTRACT_SIGNED --> CANCELLED: Quá hạn thanh toán / hủy trước giao
    ACTIVE --> COMPLETED: Quyết toán xong
    COMPLETED --> [*]
    CANCELLED --> [*]
```

### 6.2 RentalContract (đề xuất hợp nhất)
```mermaid
stateDiagram-v2
    [*] --> DRAFT: Đơn được duyệt
    DRAFT --> PENDING_PAYMENT: Khách ký
    PENDING_PAYMENT --> PENDING_DELIVERY: Thanh toán cọc + kỳ 1
    PENDING_DELIVERY --> ACTIVE: Ký biên bản bàn giao
    ACTIVE --> ACTIVE: Gia hạn (end_date mới)
    ACTIVE --> SUSPENDED: Nợ quá 7 ngày
    SUSPENDED --> ACTIVE: Thanh toán nợ
    SUSPENDED --> RETURNING: Nợ quá 15 ngày
    ACTIVE --> RETURNING: Hết hạn / chấm dứt sớm
    RETURNING --> SETTLING: Thu hồi xong
    ACTIVE --> SETTLING: Khách mua lại cây
    SETTLING --> COMPLETED: Hoàn cọc đúng hạn
    SETTLING --> TERMINATED: Kết thúc do chấm dứt sớm/vi phạm
    DRAFT --> CANCELLED
    PENDING_PAYMENT --> CANCELLED
    PENDING_DELIVERY --> CANCELLED
```

### 6.3 PlantAsset trong vòng thuê
```mermaid
stateDiagram-v2
    AVAILABLE --> RESERVED: Gán vào HĐ đã thanh toán
    RESERVED --> AVAILABLE: Hủy trước giao
    RESERVED --> RENTED: Bàn giao
    RENTED --> MAINTENANCE: Thu hồi / đổi cây
    MAINTENANCE --> AVAILABLE: Phục hồi đạt
    MAINTENANCE --> RETIRED: Không cứu được
    RENTED --> RETIRED: Khách mua lại / mất cây
```

---

## 7. Nhắc việc & tự động hóa (Celery beat)

| Tác vụ | Lịch chạy | Hành động |
|---|---|---|
| `cancel_unpaid_rentals` | 15 phút | Hủy đơn `CONTRACT_SIGNED` quá 48h chưa thanh toán, nhả asset |
| `generate_recurring_invoices` | Hằng ngày 07:00 | Tạo `RENTAL_RECURRING` cho kỳ bắt đầu sau 5 ngày |
| `handle_overdue_payments` | Hằng ngày 08:00 | Nhắc, SUSPEND (+7), chuyển thu hồi (+15) |
| `check_rental_expirations` | Hằng ngày 08:00 | Nhắc T−14/T−7/T−3; T0 tạo `ShipPlants RETURN` |
| `remind_maintenance` | Hằng ngày 18:00 | Báo khách + NV lịch chăm sóc ngày mai |
| `escalate_stale_orders` | Mỗi giờ | Cảnh báo đơn PENDING > 72h |

---

## 8. Chỉ số theo dõi (KPI cho dashboard Admin)

- **Tỷ lệ lấp đầy cây** = asset RENTED / (tổng asset − RETIRED)
- **MRR** (doanh thu thuê định kỳ hằng tháng), số HĐ đang hiệu lực
- **Tỷ lệ gia hạn** = HĐ gia hạn / HĐ hết hạn trong kỳ
- **Tỷ lệ đổi cây** = số lần REPLACEMENT / số cây đang thuê
- **Chăm sóc đúng hạn** = task COMPLETED đúng ngày / tổng task
- **Thời gian duyệt đơn trung bình**, **tỷ lệ hủy theo lý do**
- **Công nợ quá hạn**, **tiền cọc đang giữ**

---

## 9. Đối chiếu với code hiện tại (Gap analysis)

### 9.1 Đã có
| Thành phần | Vị trí |
|---|---|
| Đơn thuê, chi tiết đơn, HĐ, task chăm sóc, vận chuyển | `backend/apps/rentals/models/` |
| Cây vật lý có mã QR | `backend/apps/catalog/models/plant_asset.py` |
| Giá thuê / tháng theo biến thể | `PlantsDetail.rental_price` |
| Giao dịch cọc & định kỳ, hoàn tiền | `Transaction.TransactionType.RENTAL_*`, `Refund` |
| Cổng VNPay + đối soát | `backend/apps/payments/services/vnpay.py` |
| CRUD API thuần | `backend/apps/rentals/views/rentals.py` |

### 9.2 Thiếu / chưa nhất quán
| # | Vấn đề | Đề xuất |
|---|---|---|
| G1 | **3 bộ trạng thái HĐ khác nhau**: model (`DRAFT/ACTIVE/COMPLETED/TERMINATED`), `constants/choices.py` (`PENDING_DELIVERY/EXTENDED/RETURNING…`), frontend `types` (`PENDING_DEPOSIT/EXPIRED/RETURNED`) | Hợp nhất theo mục 6.2, một nguồn duy nhất trong `constants/choices.py`, đồng bộ frontend |
| G2 | **Không có liên kết chi tiết đơn ↔ cây vật lý** (`RentalItemStatus` đã định nghĩa nhưng chưa có model) | Model mới `RentalAllocation(order_detail, plant_asset, status=RentalItemStatus, allocated_at, delivered_at, returned_at, return_condition)` |
| G3 | Không có model gia hạn (`ExtensionRequestStatus` có sẵn nhưng chưa dùng) | Model `RentalExtensionRequest(contract, new_end_date, months, amount, status, reviewed_by)` |
| G4 | Không có kỳ thanh toán | Model `RentalBillingCycle(contract, period_start, period_end, amount, due_date, transaction, status)` |
| G5 | Không có biên bản bàn giao / thu hồi, đánh giá hư hỏng | Thêm vào `ShipPlants`: `handover_confirmed_at`, `photos`, `condition_notes`; model `DamageAssessment(allocation, severity, fault=CUSTOMER/NATURAL, fee)` |
| G6 | `RentalOrderDetail.save()` tính `total_price = rental_price × quantity`, **bỏ qua thời hạn** | Chuyển logic tính giá vào `services/pricing.py` (mục 3 tài liệu nghiệp vụ) |
| G7 | Views chỉ là CRUD; khách có thể tự PATCH `status`, `total_rental_amount`; **mọi user đăng nhập đều đọc/sửa được HĐ, task, vận chuyển của người khác** | Khóa field nhạy cảm read-only; dùng `IsOwnerOfRentalContract` (đang so `obj.user` — sai, phải là `obj.rental_order.user`); chuyển trạng thái qua action riêng |
| G8 | `services/`, `selectors/`, `tasks/` còn trống | Viết service theo từng bước (dưới đây) |
| G9 | Trang frontend `RentalListPage` mới là banner giới thiệu | Trang thuê, giỏ thuê, chi tiết HĐ, lịch chăm sóc, màn hình admin |

### 9.3 API đề xuất (action-based thay cho PATCH status)
```
# Khách hàng
POST /api/rentals/quote/                        báo giá + kiểm tra cây trống
POST /api/rentals/orders/                       gửi yêu cầu thuê
POST /api/rentals/orders/{id}/cancel/
POST /api/rentals/contracts/{id}/sign/          ký HĐ (OTP)
POST /api/rentals/contracts/{id}/pay/           tạo link VNPay cọc + kỳ 1
POST /api/rentals/contracts/{id}/confirm-handover/
POST /api/rentals/contracts/{id}/extend/        yêu cầu gia hạn
POST /api/rentals/contracts/{id}/report-issue/  báo cây yếu
POST /api/rentals/contracts/{id}/request-return/
POST /api/rentals/contracts/{id}/buyout/

# Nhân viên / Admin
POST /api/rentals/orders/{id}/approve/ | reject/
POST /api/rentals/contracts/{id}/allocate/      gán asset (quét QR)
POST /api/rentals/ship-plants/{id}/start/ | complete/
POST /api/rentals/maintenance-tasks/{id}/start/ | complete/
POST /api/rentals/extensions/{id}/approve/ | reject/
POST /api/rentals/contracts/{id}/settle/        quyết toán cọc
```

### 9.4 Lộ trình triển khai đề xuất
1. **Nền tảng**: hợp nhất trạng thái (G1), `RentalAllocation` (G2), service tính giá (G6), sửa phân quyền (G7).
2. **Luồng chính**: báo giá → đặt thuê → duyệt → ký → thanh toán VNPay → gán cây → giao → ACTIVE.
3. **Vận hành**: sinh lịch chăm sóc, task app cho NV (quét QR), đổi cây.
4. **Tài chính**: kỳ thanh toán định kỳ (G4), quá hạn, quyết toán cọc + `Refund`.
5. **Vòng đời**: gia hạn (G3), thu hồi, mua lại, Celery tasks (mục 7).
6. **Báo cáo**: KPI dashboard (mục 8).
