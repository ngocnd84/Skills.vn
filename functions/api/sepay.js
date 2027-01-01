// Webhook SePay gọi mỗi khi tài khoản nhận tiền. Cấu hình URL: https://skills.vn/api/sepay
import { json, verifySepay, notifyTelegram, vnd, ORDER_PREFIX } from '../../lib/server.js';
import { deliver } from '../../lib/giao-hang.js';

export async function onRequestPost({ request, env, waitUntil }) {
  const raw = await request.text();
  if (!(await verifySepay(request, env, raw))) return json({ success: false, error: 'unauthorized' }, 401);
  if (!env.DB) return json({ success: false, error: 'db' }, 500);

  let tx;
  try { tx = JSON.parse(raw); } catch { return json({ success: false, error: 'bad json' }, 400); }
  if (tx?.transferType !== 'in') return json({ success: true, ignored: 'out' });

  const sepayId = Number(tx.id);
  const amount = Math.round(Number(tx.transferAmount));
  if (!Number.isSafeInteger(sepayId) || sepayId <= 0 || !Number.isSafeInteger(amount) || amount <= 0) {
    return json({ success: false, error: 'bad transaction' }, 400);
  }
  const text = `${tx.code || ''} ${tx.content || ''} ${tx.description || ''}`.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ');
  const match = text.match(new RegExp(`${ORDER_PREFIX}\\s?([A-Z0-9]{6})`));
  const code = match ? ORDER_PREFIX + match[1] : null;
  const notify = (msg) => waitUntil(notifyTelegram(env, msg));

  // Ghi giao dịch trước. SePay gửi lại cùng id thì không ghi thêm, nhưng vẫn tính lại đơn ở dưới:
  // nếu lần trước ghi được giao dịch mà chưa kịp cập nhật đơn thì lần gửi lại sẽ hoàn tất nốt.
  const ins = await env.DB.prepare('INSERT OR IGNORE INTO payments (sepay_id, order_code, amount, content, gateway, raw) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(sepayId, code, amount, String(tx.content || '').slice(0, 500), String(tx.gateway || ''), raw.slice(0, 4000)).run();
  const fresh = Boolean(ins.meta?.changes);

  if (!code) {
    if (fresh) notify(`💸 Nhận ${vnd(amount)} nhưng không có mã đơn SKV.\nNội dung: ${tx.content || ''}`);
    return json({ success: true, matched: false });
  }
  const order = await env.DB.prepare('SELECT code, product_id, product_name, amount, name, phone, email, status FROM orders WHERE code = ?').bind(code).first();
  if (!order) {
    if (fresh) notify(`💸 Nhận ${vnd(amount)} với mã ${code} nhưng không thấy đơn này.`);
    return json({ success: true, matched: false });
  }

  // Tổng đã nhận luôn cộng lại từ bảng giao dịch, nên hai lần chuyển tới cùng lúc không đè lên nhau.
  const { total } = await env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE order_code = ?').bind(code).first();

  if (order.status === 'paid') {
    if (fresh) {
      await env.DB.prepare('UPDATE orders SET paid_amount = ? WHERE code = ?').bind(total, code).run();
      notify(`↩️ Đơn ${code} đã thanh toán rồi, nay nhận thêm ${vnd(amount)}. Kiểm tra để hoàn lại khách.\n${order.name} | ${order.phone}`);
    }
    return json({ success: true, already: true });
  }
  if (total < order.amount) {
    await env.DB.prepare("UPDATE orders SET status = 'underpaid', paid_amount = ?, sepay_id = ? WHERE code = ? AND status <> 'paid'").bind(total, sepayId, code).run();
    if (fresh) notify(`⚠️ Đơn ${code} chuyển thiếu: đã nhận ${vnd(total)} / cần ${vnd(order.amount)}.\n${order.name} | ${order.phone}`);
    return json({ success: true, underpaid: true });
  }

  // Chỉ lần đổi sang "paid" đầu tiên mới báo và gửi file.
  const done = await env.DB.prepare("UPDATE orders SET status = 'paid', paid_amount = ?, sepay_id = ?, paid_at = datetime('now') WHERE code = ? AND status <> 'paid'").bind(total, sepayId, code).run();
  if (done.meta?.changes) {
    const extra = total > order.amount ? `\nKhách chuyển thừa ${vnd(total - order.amount)}, cần hoàn lại.` : '';
    notify(`✅ ĐÃ THANH TOÁN ${code}\n${order.product_name} — ${vnd(total)}\n${order.name} | ${order.phone} | ${order.email}${extra}\nHệ thống đang tự gửi link tải cho khách.${order.product_id.startsWith('pro-') ? '\n→ Mời khách vào nhóm Zalo hỗ trợ.' : ''}`);
    waitUntil(deliver(env, code).catch((err) => console.error('giao hàng lỗi', code, err?.message)));
  }
  return json({ success: true });
}
