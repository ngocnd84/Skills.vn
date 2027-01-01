// Giao file sau thanh toán: tìm file trong kho riêng (R2), gửi email kèm link tải, tự gửi lại khi lỗi.
// Kho: mỗi bộ skill một thư mục trùng với mã sản phẩm, ví dụ "bo-video-ban-hang/goi-video-ban-hang.zip".
// Thay file trong thư mục là khách tải được bản mới, không cần sửa code.
import products from '../src/data/products.json' with { type: 'json' };
import { notifyTelegram } from './server.js';
import { emailDonHang } from './email-don.js';
import site from '../src/data/site.json' with { type: 'json' };

// Lần đầu gửi ngay khi nhận tiền. Lỗi thì thử lại sau từng này phút, hết danh sách thì thôi (khoảng 22 giờ).
const WAIT = [5, 15, 60, 180, 360, 720];
export const MAX_TRIES = WAIT.length + 1;
export const MAX_DOWNLOADS = 100;
// Địa chỉ nhận bị từ chối hẳn: gửi lại cũng vô ích.
const DEAD_ADDRESS = new Set(['E_RECIPIENT_SUPPRESSED', 'E_VALIDATION_ERROR', 'E_DELIVERY_FAILED']);
// Trục trặc thoáng qua: thử lại một lần rồi mới báo người.
const PASSING = new Set(['E_INTERNAL_SERVER_ERROR', 'E_RATE_LIMIT_EXCEEDED']);

export function newToken() {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Số tháng của gói Pro, chốt lúc đặt mua. Mua lẻ từng bộ thì null (dùng trọn đời).
export function monthsOf(productId) {
  const plan = products.plans.find((p) => p.id === productId);
  return plan ? parseInt(plan.period, 10) || 12 : null;
}

export const orderLink = (code, token) => `${site.url}/thanh-toan?ma=${code}&k=${token}`;

// Đơn kèm thông tin giao hàng.
export function findOrder(env, code) {
  return env.DB.prepare(`SELECT o.code, o.product_id, o.product_name, o.amount, o.name, o.email, o.phone, o.status, o.paid_amount,
      (o.created_at < datetime('now', '-2 days')) AS stale,
      d.token, d.months, d.status AS mail, d.tries, d.downloads,
      (d.months IS NOT NULL AND o.paid_at < datetime('now', '-' || d.months || ' months')) AS expired
    FROM orders o LEFT JOIN deliveries d ON d.order_code = o.code WHERE o.code = ?`).bind(code).first();
}

// Các file khách được tải. Trả { files, missing }: missing là bộ đã bán mà kho chưa có file.
export async function filesOf(env, order) {
  const packs = order.months === null
    ? [order.product_id]
    : order.expired ? [] : products.packs.filter((p) => p.status === 'dang-ban').map((p) => p.id);
  if (!env.KHO) return { files: [], missing: packs };
  const files = [];
  const missing = [];
  for (const pack of packs) {
    const found = (await env.KHO.list({ prefix: `${pack}/` })).objects.filter((o) => o.size > 0 && !o.key.endsWith('/'));
    if (!found.length) missing.push(pack);
    for (const o of found) files.push({ key: o.key, name: o.key.slice(o.key.lastIndexOf('/') + 1), size: o.size });
  }
  return { files, missing };
}

// Gửi email cho một đơn đã trả đủ tiền. Gọi bao nhiêu lần cũng được, mỗi lượt chỉ một nơi giành được quyền gửi.
export async function deliver(env, code) {
  const o = await findOrder(env, code);
  if (!o || o.status !== 'paid' || o.mail !== 'cho') return 'bo-qua';
  const tries = o.tries + 1;
  // Hẹn sẵn lần sau trước khi gửi: máy chủ có tắt giữa chừng thì lịch vẫn gửi lại.
  const wait = WAIT[Math.min(o.tries, WAIT.length - 1)];
  const won = await env.DB.prepare("UPDATE deliveries SET tries = ?, next_at = datetime('now', '+' || ? || ' minutes') WHERE order_code = ? AND status = 'cho' AND tries = ? AND (next_at IS NULL OR next_at <= datetime('now'))")
    .bind(tries, wait, code, o.tries).run();
  if (!won.meta?.changes) return 'bo-qua';

  const mark = (status, error) => env.DB.prepare("UPDATE deliveries SET status = ?, error = ?, sent_at = CASE WHEN ? = 'xong' THEN datetime('now') END WHERE order_code = ?").bind(status, error, status, code).run();
  const link = orderLink(code, o.token);
  const tell = (why, next) => notifyTelegram(env, `❗ Đơn ${code} đã trả tiền nhưng chưa gửi được file.\nLý do: ${why}\n${o.product_name}\n${o.name} | ${o.phone} | ${o.email}\n${next}\nLink tải của khách (có thể gửi qua Zalo): ${link}`);

  let why;
  let problem;
  try {
    if (tries > MAX_TRIES) throw Object.assign(new Error('đã thử nhiều lần'), { code: 'HET_LUOT' });
    const { files, missing } = await filesOf(env, o);
    if (!files.length) throw Object.assign(new Error(`kho chưa có file cho ${missing.join(', ') || o.product_id}`), { code: 'KHO_TRONG' });
    if (!env.EMAIL) throw Object.assign(new Error('chưa bật dịch vụ gửi email'), { code: 'CHUA_BAT_EMAIL' });
    await env.EMAIL.send({
      from: { email: site.email, name: site.name },
      replyTo: site.email,
      to: o.email,
      ...emailDonHang({ code, name: o.name, product: o.product_name, amount: o.paid_amount || o.amount, files, link }),
    });
    await mark('xong', null);
    if (missing.length) await notifyTelegram(env, `⚠️ Đơn ${code}: đã gửi link, nhưng kho còn thiếu file của ${missing.join(', ')}. Đưa file lên là khách tải được ngay bằng link cũ.`);
    return 'xong';
  } catch (err) {
    why = err?.message || String(err);
    problem = err?.code || err?.name || 'LOI';
    console.error('giao hàng lỗi', code, problem);
  }

  if (DEAD_ADDRESS.has(problem) || tries >= MAX_TRIES) {
    await mark('loi', problem);
    await tell(`${problem}: ${why}`, '→ Hệ thống KHÔNG gửi lại nữa. Anh liên hệ khách.');
    return 'loi';
  }
  await mark('cho', problem);
  if (tries === (PASSING.has(problem) ? 2 : 1)) await tell(`${problem}: ${why}`, 'Hệ thống sẽ tự gửi lại trong 22 giờ tới.');
  return 'cho';
}

// Chạy theo lịch: gửi nốt những đơn đã trả tiền mà email chưa đi.
export async function deliverPending(env) {
  if (!env.DB) return 0;
  const { results } = await env.DB.prepare("SELECT d.order_code AS code FROM deliveries d JOIN orders o ON o.code = d.order_code WHERE o.status = 'paid' AND d.status = 'cho' AND (d.next_at IS NULL OR d.next_at <= datetime('now')) ORDER BY o.paid_at LIMIT 20").all();
  for (const { code } of results) {
    try { await deliver(env, code); } catch (err) { console.error('giao hàng lỗi', code, err?.message); }
  }
  return results.length;
}
