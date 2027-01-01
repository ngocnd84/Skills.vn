// API nhận đơn, thanh toán và liên hệ của skills.vn, chạy trên máy chủ đặt tại Việt Nam.
// Dữ liệu cá nhân của khách chỉ nằm trong PostgreSQL ở đây. Tin báo Telegram không chứa tên, email hay số điện thoại.
import { createServer } from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { sellable, clean, newOrderCode, maskEmail, bankInfo, qrUrl, notifyTelegram, vnd, verifySepay, ORDER_PREFIX } from './lib.mjs';

const MAX_BODY = 64 * 1024;
const EMAIL = /^\S+@\S+\.\S+$/;
const digits = (v) => v.replace(/\D/g, '').length;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Nội dung gửi lên quá dài.');
    chunks.push(c);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readJson(req) {
  const raw = await readBody(req);
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === 'object') return v;
  } catch { /* báo lỗi chung bên dưới */ }
  throw new HttpError(400, 'Dữ liệu gửi lên không hợp lệ.');
}

const sameSecret = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function createApp({ db, env, site }) {
  const origins = new Set((env.ALLOWED_ORIGINS || 'https://skills.vn,https://www.skills.vn').split(',').map((s) => s.trim()));
  const open = () => site.orderingOpen && env.ORDERING_OPEN !== 'false';

  async function createOrder(req) {
    if (!open()) throw new HttpError(503, 'skills.vn đang tạm ngừng nhận đơn. Bạn để lại email, chúng tôi báo khi mở bán.');
    if (!env.BANK_ACCOUNT || !env.BANK_CODE) throw new HttpError(503, 'Chưa cấu hình tài khoản nhận tiền.');
    const b = await readJson(req);
    const product = sellable().get(clean(b.productId, 60));
    if (!product) throw new HttpError(400, 'Sản phẩm không tồn tại hoặc chưa mở bán.');
    if (b.consent !== true) throw new HttpError(400, 'Bạn cần rà soát đơn hàng và tích đồng ý điều khoản trước khi đặt mua.');
    const name = clean(b.name, 80);
    const email = clean(b.email, 120).toLowerCase();
    const phone = clean(b.phone, 20);
    if (!name || !EMAIL.test(email) || digits(phone) < 9) throw new HttpError(400, 'Kiểm tra lại họ tên, email và số điện thoại.');

    const recent = await db.query("SELECT count(*)::int AS n FROM orders WHERE email = $1 AND status = 'pending' AND created_at > now() - interval '1 hour'", [email]);
    if (recent.rows[0].n >= 5) throw new HttpError(429, 'Bạn đã tạo nhiều đơn chưa thanh toán. Hãy dùng đơn cũ hoặc thử lại sau 1 giờ.');

    for (let i = 0; i < 5; i++) {
      const code = newOrderCode();
      const r = await db.query(
        'INSERT INTO orders (code, product_id, product_name, amount, name, email, phone) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (code) DO NOTHING',
        [code, product.id, product.name, product.price, name, email, phone]);
      if (r.rowCount) {
        await notifyTelegram(env, `🧾 Đơn mới ${code}\n${product.name}: ${vnd(product.price)}\nĐang chờ chuyển khoản.`);
        return { code };
      }
    }
    throw new HttpError(500, 'Không tạo được đơn. Thử lại sau ít phút.');
  }

  async function getOrder(raw) {
    const code = raw.toUpperCase();
    if (!/^SKV[A-Z0-9]{6}$/.test(code)) throw new HttpError(400, 'Mã đơn không hợp lệ.');
    const { rows: [o] } = await db.query("SELECT *, created_at < now() - interval '2 days' AS expired FROM orders WHERE code = $1", [code]);
    if (!o || (o.status !== 'paid' && o.expired)) throw new HttpError(404, 'Không tìm thấy đơn.');
    return {
      code: o.code, productName: o.product_name, amount: o.amount, status: o.status, paidAmount: o.paid_amount,
      emailMasked: maskEmail(o.email), bank: bankInfo(env), qrUrl: qrUrl(env, o.amount, o.code),
    };
  }

  async function createLead(req) {
    const b = await readJson(req);
    const l = {
      type: clean(b.type, 40), name: clean(b.name, 80), phone: clean(b.phone, 20), email: clean(b.email, 120).toLowerCase(),
      company: clean(b.company, 120), need: clean(b.need, 1500),
    };
    if (!l.name || (digits(l.phone) < 9 && !EMAIL.test(l.email))) throw new HttpError(400, 'Cần họ tên và số điện thoại hoặc email.');
    await db.query('INSERT INTO leads (type, name, phone, email, company, need) VALUES ($1,$2,$3,$4,$5,$6)', [l.type, l.name, l.phone, l.email, l.company, l.need]);
    await notifyTelegram(env, `📩 Khách mới (${l.type || 'không rõ'}). Mở trang quản trị để xem.`);
    return { ok: true };
  }

  async function sepay(req) {
    const raw = await readBody(req);
    if (!verifySepay(req.headers, env, raw)) throw new HttpError(401, 'unauthorized');
    let tx;
    try { tx = JSON.parse(raw); } catch { throw new HttpError(400, 'bad json'); }
    if (tx?.transferType !== 'in') return { success: true, ignored: 'out' };
    const id = Number(tx.id);
    if (!Number.isSafeInteger(id)) throw new HttpError(400, 'bad id');
    const amount = Math.round(Number(tx.transferAmount) || 0);
    const text = `${tx.code || ''} ${tx.content || ''} ${tx.description || ''}`.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ');
    const m = text.match(new RegExp(`${ORDER_PREFIX}\\s?([A-Z0-9]{6})`));
    const code = m ? ORDER_PREFIX + m[1] : null;

    // Ghi giao dịch và cập nhật đơn trong cùng một transaction: lỗi giữa chừng thì SePay gửi lại vẫn đúng.
    const c = await db.connect();
    let result, note;
    try {
      await c.query('BEGIN');
      const ins = await c.query(
        'INSERT INTO payments (sepay_id, order_code, amount, content, gateway, raw) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (sepay_id) DO NOTHING',
        [id, code, amount, String(tx.content || '').slice(0, 500), String(tx.gateway || ''), raw.slice(0, 4000)]);
      if (!ins.rowCount) result = { success: true, duplicate: true };
      else if (!code) {
        result = { success: true, matched: false };
        note = `💸 Nhận ${vnd(amount)} nhưng không có mã đơn SKV. Mở trang quản trị để xem.`;
      } else {
        const { rows: [o] } = await c.query('SELECT * FROM orders WHERE code = $1 FOR UPDATE', [code]);
        if (!o) {
          result = { success: true, matched: false };
          note = `💸 Nhận ${vnd(amount)} với mã ${code} nhưng không thấy đơn này.`;
        } else if (o.status === 'paid') {
          result = { success: true, already: true };
          note = `💸 Đơn ${code} đã thanh toán nhưng vừa nhận thêm ${vnd(amount)}. Kiểm tra để hoàn lại khách.`;
        } else {
          const total = (o.paid_amount || 0) + amount;
          if (total < o.amount) {
            await c.query("UPDATE orders SET status = 'underpaid', paid_amount = $1, sepay_id = $2 WHERE code = $3", [total, id, code]);
            result = { success: true, underpaid: true };
            note = `⚠️ Đơn ${code} chuyển thiếu: đã nhận ${vnd(total)} / cần ${vnd(o.amount)}.`;
          } else {
            await c.query("UPDATE orders SET status = 'paid', paid_amount = $1, sepay_id = $2, paid_at = now() WHERE code = $3", [total, id, code]);
            result = { success: true };
            note = `✅ ĐÃ THANH TOÁN ${code}\n${o.product_name}: ${vnd(total)}\nMở trang quản trị để lấy email và gửi skill cho khách.`;
          }
        }
      }
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
    if (note) await notifyTelegram(env, note);
    return result;
  }

  async function adminPage(req) {
    if (!env.ADMIN_PASSWORD) throw new HttpError(404, 'Không tìm thấy.');
    const [, b64 = ''] = (req.headers.authorization || '').split(' ');
    const pass = Buffer.from(b64, 'base64').toString('utf8').split(':').slice(1).join(':');
    if (!sameSecret(pass, env.ADMIN_PASSWORD)) return null;
    const time = (d) => (d ? new Date(d).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '');
    const table = (head, rows) => `<table><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table>`;
    const orders = (await db.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 300')).rows;
    const leads = (await db.query('SELECT * FROM leads ORDER BY created_at DESC LIMIT 300')).rows;
    const loose = (await db.query('SELECT p.* FROM payments p LEFT JOIN orders o ON o.code = p.order_code WHERE o.code IS NULL ORDER BY p.created_at DESC LIMIT 100')).rows;
    return `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Quản trị skills.vn</title>
<style>body{font:15px system-ui;margin:24px}table{border-collapse:collapse;margin-bottom:32px}td,th{border:1px solid #ccc;padding:6px 10px;text-align:left;vertical-align:top;white-space:pre-wrap}</style>
<h1>Đơn hàng</h1>${table(['Mã', 'Trạng thái', 'Sản phẩm', 'Giá', 'Đã nhận', 'Tên', 'Email', 'Điện thoại', 'Tạo lúc', 'Trả lúc'], orders.map((o) => [o.code, o.status, o.product_name, vnd(o.amount), o.paid_amount == null ? '' : vnd(o.paid_amount), o.name, o.email, o.phone, time(o.created_at), time(o.paid_at)]))}
<h1>Liên hệ</h1>${table(['Loại', 'Tên', 'Email', 'Điện thoại', 'Công ty', 'Nội dung', 'Lúc'], leads.map((l) => [l.type, l.name, l.email, l.phone, l.company, l.need, time(l.created_at)]))}
<h1>Tiền vào chưa khớp đơn</h1>${table(['Mã', 'Số tiền', 'Nội dung', 'Lúc'], loose.map((p) => [p.order_code, vnd(p.amount), p.content, time(p.created_at)]))}</html>`;
  }

  return createServer(async (req, res) => {
    const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'Origin' };
    if (origins.has(req.headers.origin)) headers['access-control-allow-origin'] = req.headers.origin;
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { ...headers, ...extra });
      res.end(typeof body === 'string' ? body : JSON.stringify(body));
    };
    try {
      const path = new URL(req.url, 'http://x').pathname.replace(/(.)\/+$/, '$1');
      if (req.method === 'OPTIONS') return send(204, '', { 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' });
      const key = `${req.method} ${path}`;
      if (key === 'GET /health') { await db.query('SELECT 1'); return send(200, { ok: true }); }
      if (key === 'POST /api/orders') return send(200, await createOrder(req));
      if (key === 'POST /api/leads') return send(200, await createLead(req));
      if (key === 'POST /api/sepay') return send(200, await sepay(req));
      const order = req.method === 'GET' && path.match(/^\/api\/orders\/([A-Za-z0-9]+)$/);
      if (order) return send(200, await getOrder(order[1]));
      if (key === 'GET /quan-tri') {
        const html = await adminPage(req);
        return html ? send(200, html, { 'content-type': 'text/html; charset=utf-8' }) : send(401, { error: 'Cần đăng nhập.' }, { 'www-authenticate': 'Basic realm="skills.vn"' });
      }
      return send(404, { error: 'Không tìm thấy.' });
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message });
      console.error(e);
      return send(500, { error: 'Lỗi máy chủ, vui lòng thử lại.' });
    }
  });
}
