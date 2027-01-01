# api.skills.vn

Dịch vụ nhận đơn, thanh toán và liên hệ, chạy trên máy chủ đặt tại Việt Nam. Trang tĩnh vẫn ở Cloudflare và không chứa dữ liệu khách.

- Cài: `cd server && npm ci`
- Chạy: `node server/index.mjs` (cần cả repo vì đọc `src/data/products.json` và `src/data/site.json`)
- Cần Node 20.10 trở lên và PostgreSQL. Bảng tự tạo khi khởi động. Kiểm tra sống: `GET /health`
- Thử: `TEST_DATABASE_URL=postgres://... npm test` với một cơ sở dữ liệu rỗng

Biến môi trường (đặt trên trang quản lý của nhà cung cấp, không ghi vào repo):
`DATABASE_URL`, `BANK_ACCOUNT`, `BANK_CODE`, `BANK_NAME`, `BANK_OWNER`, `SEPAY_WEBHOOK_SECRET` hoặc `SEPAY_API_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `ADMIN_PASSWORD` (từ 20 ký tự, để mở `/quan-tri`).

Chuyển sang dùng:
1. Chạy dịch vụ, trỏ `api.skills.vn` về đó ở chế độ chỉ DNS (không bật proxy Cloudflare), chờ SSL, mở `/health`.
2. Đặt `"apiBase": "https://api.skills.vn"` trong `src/data/site.json` rồi đẩy `main`. Worker tự ngừng nhận dữ liệu khách.
3. Đổi địa chỉ webhook SePay sang `https://api.skills.vn/api/sepay`.
4. Chuyển dữ liệu cũ trong D1 sang PostgreSQL, kiểm lại, rồi xoá bản trong D1.
