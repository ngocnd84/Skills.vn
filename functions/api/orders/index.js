import { sellable, json, clean, readForm, isEmail, digits, newOrderCode, notifyTelegram, vnd } from '../../../lib/server.js';
import { newToken, monthsOf } from '../../../lib/giao-hang.js';
import site from '../../../src/data/site.json' with { type: 'json' };

export async function onRequestPost({ request, env, waitUntil }) {
  // Công tắc nhận đơn: đặt orderingOpen = false trong src/data/site.json để tạm ngừng bán.
  if (!site.orderingOpen) return json({ error: 'skills.vn đang tạm ngừng nhận đơn. Bạn để lại email, chúng tôi báo khi mở bán.' }, 503);
  if (!env.DB) return json({ error: 'Hệ thống thanh toán chưa được cấu hình.' }, 503);
  if (!env.BANK_ACCOUNT || !env.BANK_CODE) return json({ error: 'Chưa cấu hình tài khoản nhận tiền.' }, 503);

  const { body, error } = await readForm(request, env, 'orders', 5000);
  if (error) return error;

  const product = sellable().get(clean(body.productId, 60));
  if (!product) return json({ error: 'Sản phẩm không tồn tại hoặc chưa mở bán.' }, 400);

  if (body.consent !== true) return json({ error: 'Bạn cần rà soát đơn hàng và tích đồng ý điều khoản trước khi đặt mua.' }, 400);

  const name = clean(body.name, 80);
  const email = clean(body.email, 120).toLowerCase();
  const phone = clean(body.phone, 20);
  if (!name || !isEmail(email) || digits(phone).length < 9) {
    return json({ error: 'Kiểm tra lại họ tên, email và số điện thoại.' }, 400);
  }

  const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM orders WHERE email = ? AND status = 'pending' AND created_at > datetime('now', '-1 hour')").bind(email).first();
  if (recent && recent.n >= 5) return json({ error: 'Bạn đã tạo nhiều đơn chưa thanh toán. Hãy dùng đơn cũ hoặc thử lại sau 1 giờ.' }, 429);

  let code;
  const token = newToken();
  for (let i = 0; i < 5; i++) {
    code = newOrderCode();
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO orders (code, product_id, product_name, amount, name, email, phone) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(code, product.id, product.name, product.price, name, email, phone),
        env.DB.prepare('INSERT INTO deliveries (order_code, token, months) VALUES (?, ?, ?)').bind(code, token, monthsOf(product.id)),
      ]);
      break;
    } catch (err) {
      console.error('orders: ghi lỗi', err?.message);
      if (i === 4) return json({ error: 'Không tạo được đơn. Thử lại sau ít phút.' }, 500);
    }
  }

  waitUntil(notifyTelegram(env, `🧾 Đơn mới ${code}\n${product.name} — ${vnd(product.price)}\n${name} | ${phone} | ${email}\nĐang chờ chuyển khoản.`));
  // Khoá chỉ đưa cho người vừa đặt: có khoá mới tải được file.
  return json({ code, key: token });
}
