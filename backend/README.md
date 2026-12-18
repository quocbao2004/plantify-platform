# PostgreSQL / Supabase database setup

The Django backend connects to PostgreSQL directly through psycopg. No Supabase publishable, anon or service-role API key is needed for this connection. The frontend continues to call the Django API and must not contain database credentials.

## Local environment

Keep actual credentials in `backend/.env` (ignored by Git). The application reads these keys:

```dotenv
DATABASE_ENGINE=django.db.backends.postgresql
POSTGRES_HOST=db.YOUR_PROJECT_REF.supabase.co
POSTGRES_PORT=5432
POSTGRES_DB=postgres
POSTGRES_USER=postgres
POSTGRES_PASSWORD='YOUR_DATABASE_PASSWORD'
POSTGRES_SSLMODE=require
POSTGRES_CONNECT_TIMEOUT=10
POSTGRES_CONN_MAX_AGE=60
```

Passwords are passed as separate driver parameters, so a literal `@` in `POSTGRES_PASSWORD` does not need URL encoding. This backend uses the `POSTGRES_*` variables rather than a `DATABASE_URL` string.

Local and production settings both pass `sslmode` and `connect_timeout` to psycopg, reuse connections for the configured lifetime, and enable connection health checks. Test settings retain the isolated in-memory SQLite database.

## Install and verify (Windows PowerShell)

Run from the backend directory:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe scripts/check_db_connection.py
```

The connection checker runs read-only queries to confirm the database name, connected role and SSL status. It does not run migrations or modify data. It redacts the password from connection errors.

Changing `.env` requires restarting any already-running Django server.

## IPv4-only networks

Supabase direct database endpoints normally require IPv6 unless the project has an IPv4 add-on. If the direct host is unreachable from your network, open Supabase Dashboard > Connect > Session pooler, then copy the exact host, port and username to the corresponding `POSTGRES_*` variables. Keep SSL enabled. The session-pooler username differs from the direct username; do not construct or guess the pooler host from a region.

Reference: https://supabase.com/docs/guides/database/connecting-to-postgres

## Configured project

This workspace is configured through its ignored `backend/.env` to use the project's Session pooler:

- Host: `aws-0-ap-northeast-2.pooler.supabase.com`
- Port: `5432`
- Database: `postgres`
- Login: `postgres.rsexytpaiphcolffrkrv` (the pooler maps this login to the database role `postgres`)
- SSL: required and verified by the client connection checker

The password is stored only in `.env`.

Supabase's official agent skills were installed for Codex at project scope under `.agents/skills/`; `skills-lock.json` records their source.

## Migrations and demo data

Run from the backend directory, using the database configured in `.env`:

```powershell
.\.venv\Scripts\python.exe manage.py migrate --plan
.\.venv\Scripts\python.exe manage.py migrate --noinput
.\.venv\Scripts\python.exe manage.py seed_demo_data
.\.venv\Scripts\python.exe manage.py migrate --check
.\.venv\Scripts\python.exe scripts/verify_demo_data.py
```

Initial migrations cover all 13 business apps. The final `common` migration enables PostgreSQL RLS and revokes table privileges from `PUBLIC`, `anon` and `authenticated` for Django's tables, including auth, sessions, join tables and migration history. Django's database owner connection still works; authorization is handled by Django rather than Supabase Auth. New tables added by future migrations must receive the same protection. SQLite test databases skip the PostgreSQL-specific protection.

The configured Supabase project has 32 applied Django migrations and 54 Django tables, all with RLS enabled. The security advisor's informational `RLS Enabled No Policy` findings are intentional: these tables are accessed through Django, and neither Supabase API role has direct table privileges.

The seed creates 24 demo records: 4 categories, 4 plants (for sale and for rent), 4 sizes, 4 primary photos and 8 rentable plant assets (2 per size, available and healthy). Re-running it preserves existing records, prices, stock and asset status. It creates no customer orders or user accounts. Create an administrator explicitly with `manage.py createsuperuser` when needed.

Photos are not copied: the seed stores paths such as `/images/home/product-monstera.webp`, which the frontend serves from `frontend/public/images/home`.

The legacy `scripts/seed_dev_data.py` delegates to the same seed command and no longer creates an administrator with a hardcoded password.

`scripts/verify_demo_data.py` checks this four-product demo through Django's API views against the configured database, including the development media responses. It is read-only and intended for local settings after seeding.

Verify seed behavior against an isolated in-memory SQLite database:

```powershell
.\.venv\Scripts\python.exe manage.py test apps.common.tests --settings=config.settings.test
```

## Thanh toán mua cây qua VNPay

Áp dụng migration Django và đặt các biến sau trong `backend/.env`. Lấy mã kết nối và khóa bí mật từ [tài khoản merchant VNPay Sandbox](https://sandbox.vnpayment.vn/devreg/). Giữ khóa bí mật ở backend.

```dotenv
VNPAY_TMN_CODE=
VNPAY_HASH_SECRET=
VNPAY_PAYMENT_URL=https://sandbox.vnpayment.vn/paymentv2/vpcpay.html
VNPAY_QUERY_URL=https://sandbox.vnpayment.vn/merchant_webapi/api/transaction
VNPAY_RETURN_URL=https://backend.example/api/v1/payments/vnpay/return/
VNPAY_ORDERS_URL=http://127.0.0.1:3000/orders
```

Đăng ký IPN `https://backend.example/api/v1/payments/vnpay/ipn/` với VNPay. Thay tên miền ví dụ bằng backend HTTPS mà cổng thanh toán truy cập được. `VNPAY_ORDERS_URL` trỏ tới trang đơn hàng của frontend. Khởi động lại backend sau khi cập nhật `.env`. Checkout sẽ cho chọn VNPay khi đủ cấu hình. [Tài liệu VNPay PAY 2.1.0](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html)

Đơn VNPay giữ tồn kho khi tạo và chỉ chuyển sang đã thanh toán khi backend nhận kết quả hợp lệ từ VNPay, qua IPN hoặc trang trả về (cùng dữ liệu đã ký, ghi nhận một lần). Khách có 15 phút kể từ lúc đặt để thanh toán. Lượt bị hủy hoặc lỗi không hủy đơn; mỗi lần bấm "Thanh toán lại" là một mã giao dịch mới vì VNPay không nhận lại mã đã mở. Hết 15 phút mà chưa có lượt thành công thì đơn bị hủy và trả lại tồn kho, khi có người mở danh sách hoặc chi tiết đơn, hoặc khi chạy lệnh sau theo lịch:

```powershell
.\.venv\Scripts\python.exe manage.py expire_vnpay_orders
```

Nếu tiền về sau khi đơn đã hủy, giao dịch vẫn được ghi là thành công và backend ghi cảnh báo để hoàn tiền cho khách. Khi không nhận được IPN, nhân viên có thể đối soát mã giao dịch bằng lệnh sau. [Tài liệu VNPay QueryDR](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html)

```powershell
.\.venv\Scripts\python.exe manage.py reconcile_vnpay <ma-giao-dich> --server-ip <ip-cua-backend>
```

## Ký hợp đồng thuê và hạn ký

Khách ký hợp đồng thuê bằng mã 6 số gửi tới email tài khoản. Điền máy chủ email vào `backend/.env`; với Gmail cần bật xác minh 2 bước rồi tạo [mật khẩu ứng dụng](https://myaccount.google.com/apppasswords):

```dotenv
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=true
EMAIL_HOST_USER=
EMAIL_HOST_PASSWORD=
```

Khi chạy local mà để trống `EMAIL_HOST`, email kèm mã được in ra cửa sổ backend. Khởi động lại backend sau khi cập nhật `.env`.

Đơn đã duyệt mà khách không ký trong 3 ngày, hoặc đã ký mà không thanh toán lần đầu trong 48 giờ, sẽ bị hủy và nhả cây. Việc này được làm khi có người mở danh sách đơn hoặc hợp đồng thuê; để đơn được hủy đúng giờ, đặt lịch chạy lệnh sau mỗi giờ:

```powershell
.\.venv\Scripts\python.exe manage.py expire_rental_contracts
```

## Chat tư vấn cây với Gemini

Widget chat xuất hiện trên trang chủ và catalog. Chatbot dùng **Gemini function calling**: Gemini đóng vai chuyên viên bán hàng và tự gọi các công cụ trong `apps/chat/tools.py` để lấy dữ liệu thật:

- `search_products`: tìm sản phẩm còn hàng theo nhu cầu (tìm ngữ nghĩa bằng pgvector + bộ lọc ngân sách, ánh sáng, độ khó, vị trí, màu, mua/thuê, loại trừ sản phẩm đã gợi ý).
- `get_product_detail`: mô tả, hướng dẫn chăm của shop, các kích thước/chiều cao, giá bán, giá thuê, còn hàng.
- `get_care_knowledge`: tài liệu chăm cây đã kiểm duyệt (trả kèm nguồn).
- `get_store_policy`: chính sách đặt hàng, thanh toán, giao hàng, thuê cây trong `apps/chat/policies.py` (lấy từ `docs/business/quy-trinh-nghiep-vu-cho-thue-cay.md`; phí ship đơn mua đọc từ `CHECKOUT_SHIPPING_FEE_VND`).

Mỗi tin nhắn tối đa 5 vòng gọi công cụ. Frontend gửi kèm 6 lượt hội thoại gần nhất (kèm id sản phẩm đã hiển thị) để hiểu câu nối tiếp. Gemini chỉ được hiển thị thẻ của sản phẩm mà công cụ đã trả về, nên giá và tồn kho luôn lấy từ database. Khi Gemini lỗi, hết hạn mức hoặc chưa có khóa, chat báo trợ lý đang bận và dùng tìm kiếm theo từ khóa để vẫn hiện sản phẩm phù hợp. Mỗi tin nhắn tốn 2-3 request Gemini, nên gói miễn phí dễ gặp lỗi 429; production nên bật Cloud Billing.

Chat dùng RAG cho danh mục công khai và hướng dẫn chăm cây đã duyệt. Django ẩn các mẫu thông tin cá nhân thường gặp trong câu hỏi, tạo embedding rồi truy xuất bằng độ tương đồng cosine trong PostgreSQL. Truy xuất theo từ khóa và bộ lọc catalog hỗ trợ câu hỏi có mã, tên hoặc yêu cầu cụ thể. Gemini nhận câu hỏi đã xử lý cùng đoạn hướng dẫn và dữ liệu ứng viên hiện tại. Giao diện hiển thị sản phẩm và nguồn do Django xác thực.

Thêm các biến sau vào `backend/.env` rồi khởi động lại Django. Tạo khóa tại [Google AI Studio](https://aistudio.google.com/apikey) và giữ khóa trong cấu hình bí mật của backend.

```dotenv
CHAT_ENABLED=true
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
CHAT_REDIS_URL=
CHAT_TRUSTED_PROXIES=
CHAT_REQUESTS_PER_MINUTE=15
CHAT_GEMINI_DAILY_LIMIT=500
```

Trong production, điền `CHAT_REDIS_URL` trỏ tới Redis dùng chung để bật Gemini và áp dụng hạn mức qua nhiều worker. Hạn mức Gemini tính theo ngày UTC. Đặt `CHAT_GEMINI_DAILY_LIMIT=0` để dùng riêng catalog.

Nếu triển khai sau reverse proxy, đặt giới hạn body 32 KiB ở ingress. Điền `CHAT_TRUSTED_PROXIES` bằng các CIDR thực tế của proxy tin cậy, phân cách bằng dấu phẩy. Các proxy này phải ghi đè hoặc nối địa chỉ kết nối thực vào `X-Forwarded-For`. Khi biến này để trống, Django tính theo địa chỉ kết nối trực tiếp. Tắt cả `CHAT_ENABLED` và `VITE_CHAT_ENABLED` khi cần ẩn tính năng.

Bật PostgreSQL/pgvector và lập chỉ mục sau khi đặt khóa Gemini.

```powershell
.\.venv\Scripts\python.exe manage.py migrate chat
.\.venv\Scripts\python.exe manage.py index_chat_knowledge
```

**Tự đồng bộ vector.** Khi admin thêm, sửa, xóa cây hoặc sửa danh mục (đổi tên, ẩn/hiện), `apps/chat/sync.py` đưa các cây liên quan vào hàng đợi sau khi transaction commit. Một luồng nền tạo lại embedding cho cây mới hoặc có nội dung thay đổi (so bằng hash nên không tốn request khi nội dung không đổi) và xóa vector của cây bị ẩn/xóa. Trang admin không phải chờ Gemini; nếu lỗi chỉ ghi log cảnh báo. Biến `CHAT_VECTOR_SYNC`: `async` (mặc định), `inline` (chạy ngay trong request, dùng khi debug) hoặc `off`. Giá, tồn kho, kích thước không nằm trong vector nên luôn lấy trực tiếp từ database.

Các thay đổi không phát signal (`QuerySet.update`, import hàng loạt, SQL trực tiếp), thay đổi tài liệu chăm cây trong `knowledge.py`, và các lần đồng bộ bị lỗi được bù bằng lệnh `index_chat_knowledge` (chỉ xử lý phần thay đổi). Nên lên lịch chạy mỗi đêm, ví dụ trên Windows:

```powershell
schtasks /Create /SC DAILY /ST 02:00 /TN "Plantify chat index" /TR "D:\LVTN\plantify-platform\backend\.venv\Scripts\python.exe D:\LVTN\plantify-platform\backend\manage.py index_chat_knowledge"
```

Trên Linux dùng cron: `0 2 * * * cd /path/to/backend && .venv/bin/python manage.py index_chat_knowledge`. Khi dự án cài Celery, có thể chuyển hàm `schedule` trong `sync.py` thành task Celery và lịch đêm thành Celery beat.

### Lịch hằng ngày của mảng cho thuê

Lệnh `run_rental_scheduler` lo các việc theo ngày: phát hành hóa đơn tháng và nhắc nợ (BR-12, BR-13), tạo vận đơn thu hồi khi hết hạn, sinh lịch chăm sóc, phân công nhân viên, tự xác nhận phiếu chăm sóc/biên bản thu hồi và nhắc hết hạn hợp đồng. Mỗi lượt được ghi vào bảng `rental_scheduler_runs`; trang Chăm sóc & Bảo trì của admin hiện lượt gần nhất.

- `npm run dev` ở thư mục gốc đã chạy kèm `run_rental_scheduler --loop`: chạy bù ngay lượt hôm nay nếu chưa chạy, sau đó mỗi ngày lúc 00:05 (đổi bằng `--at HH:MM`). Khởi động lại trong ngày không chạy lại.
- Trên máy chủ, thay vì để tiến trình chạy nền, có thể gọi mỗi giờ với `--once-a-day` (đã chạy trong ngày thì bỏ qua):

```powershell
schtasks /Create /SC HOURLY /TN "Plantify rental scheduler" /TR "D:\LVTN\plantify-platform\backend\.venv\Scripts\python.exe D:\LVTN\plantify-platform\backend\manage.py run_rental_scheduler --once-a-day"
```

Trên Linux: `0 * * * * cd /path/to/backend && .venv/bin/python manage.py run_rental_scheduler --once-a-day`. Chạy lệnh không kèm tham số (hoặc nút "Chạy lịch tự động" trên trang admin) luôn chạy thêm một lượt thủ công.

Bảng `plantify_rag.documents` lưu vector 768 chiều của tài liệu công khai trong schema riêng. Django dùng vector truy vấn trong bộ nhớ. Hạn mức Gemini tính cả lượt tạo embedding truy vấn và lượt soạn câu trả lời. SQLite dùng truy xuất theo từ khóa và catalog.

Khi đưa vào production, chọn dự án có Cloud Billing và kiểm tra điều khoản xử lý dữ liệu cho môi trường triển khai. [Điều khoản Gemini API](https://ai.google.dev/gemini-api/terms)
