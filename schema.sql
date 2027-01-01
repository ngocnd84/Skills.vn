-- Cơ sở dữ liệu D1 cho skills.vn. Chạy một lần sau khi tạo D1:
--   npx wrangler d1 execute skillsvn --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS orders (
  code TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  paid_amount INTEGER,
  sepay_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_email ON orders(email, created_at);

CREATE TABLE IF NOT EXISTS payments (
  sepay_id INTEGER PRIMARY KEY,
  order_code TEXT,
  amount INTEGER NOT NULL,
  content TEXT,
  gateway TEXT,
  raw TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Giao file sau thanh toán. status: cho (chưa gửi xong) | xong | loi (thôi gửi, cần người xử lý).
CREATE TABLE IF NOT EXISTS deliveries (
  order_code TEXT PRIMARY KEY,
  token TEXT NOT NULL,
  months INTEGER,
  status TEXT NOT NULL DEFAULT 'cho',
  tries INTEGER NOT NULL DEFAULT 0,
  next_at TEXT,
  sent_at TEXT,
  error TEXT,
  downloads INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT,
  name TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  company TEXT,
  need TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
