import { json, bankInfo, qrUrl, maskEmail, sameText } from '../../../lib/server.js';
import { findOrder, filesOf } from '../../../lib/giao-hang.js';
import { donMau } from '../../../lib/don-mau.js';

export async function onRequestGet({ request, params, env }) {
  const code = String(params.code || '').toUpperCase();
  const key = new URL(request.url).searchParams.get('k') || '';
  if (!env.DB) return (env.DON_MAU && donMau(code, key)) || json({ error: 'Chưa cấu hình.' }, 503);
  if (!/^SKV[A-Z0-9]{6}$/.test(code)) return json({ error: 'Mã đơn không hợp lệ.' }, 400);

  const o = await findOrder(env, code);
  // Đơn chưa nhận đồng nào thì hết hạn sau 2 ngày. Đơn đã nhận tiền luôn xem lại được.
  if (!o || (o.status === 'pending' && o.stale)) return json({ error: 'Không tìm thấy đơn.' }, 404);

  const order = { code: o.code, productName: o.product_name, amount: o.amount, status: o.status, paidAmount: o.paid_amount || 0, emailMasked: maskEmail(o.email) };
  if (o.status !== 'paid') {
    const due = Math.max(0, o.amount - order.paidAmount);
    return json({ ...order, due, bank: bankInfo(env), qrUrl: qrUrl(env, due, o.code) });
  }
  order.mail = o.mail || 'loi';
  // Mã đơn có trong nội dung chuyển khoản nên không đủ để tải. Phải có khoá riêng mới thấy file.
  if (!o.token || !sameText(key, o.token)) return json(order);
  try {
    const { files } = await filesOf(env, o);
    order.files = files.map((f) => ({ name: f.name, size: f.size, url: `/api/tai/${o.code}?${new URLSearchParams({ k: o.token, f: f.key })}` }));
  } catch (err) {
    console.error('kho file lỗi', err?.message);
    order.files = [];
  }
  order.expired = Boolean(o.expired);
  return json(order);
}
