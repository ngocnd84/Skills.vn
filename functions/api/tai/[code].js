// Khách tải file đã mua: cần mã đơn, khoá riêng của đơn và tên file nằm trong đơn.
import { json, underLimit, notifyTelegram, sameText } from '../../../lib/server.js';
import { findOrder, filesOf, MAX_DOWNLOADS } from '../../../lib/giao-hang.js';
import site from '../../../src/data/site.json' with { type: 'json' };

const stop = (text, status) => new Response(`${text}\nCần giúp: ${site.hotline} hoặc ${site.email}.`, {
  status,
  headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'x-content-type-options': 'nosniff' },
});

export async function onRequestGet({ request, params, env, waitUntil }) {
  if (!env.DB || !env.KHO) return json({ error: 'Chưa cấu hình.' }, 503);
  const code = String(params.code || '').toUpperCase();
  const query = new URL(request.url).searchParams;
  if (!/^SKV[A-Z0-9]{6}$/.test(code)) return stop('Link tải không đúng.', 404);
  if (!(await underLimit(request, env, 'tai'))) return stop('Bạn tải hơi nhanh. Chờ một phút rồi thử lại.', 429);

  const order = await findOrder(env, code);
  // Sai khoá, chưa trả đủ hay đã hoàn tiền đều trả lời như nhau, để không dò được đơn.
  if (!order?.token || order.status !== 'paid' || !sameText(query.get('k') || '', order.token)) return stop('Link tải không đúng hoặc không còn dùng được.', 404);
  if (order.downloads >= MAX_DOWNLOADS) return stop('Link này đã được tải quá nhiều lần nên tạm khoá.', 429);
  const { files } = await filesOf(env, order);
  const file = files.find((f) => f.key === query.get('f'));
  const object = file && (await env.KHO.get(file.key));
  if (!object) return stop('Không tìm thấy file này trong đơn của bạn. Mở lại trang đơn hàng để lấy link mới.', 404);

  await env.DB.prepare('UPDATE deliveries SET downloads = downloads + 1 WHERE order_code = ?').bind(code).run();
  if (order.downloads + 1 === MAX_DOWNLOADS) waitUntil(notifyTelegram(env, `⚠️ Đơn ${code} đã tải ${MAX_DOWNLOADS} lần nên link tạm khoá. Có thể khách đã chia sẻ link.\n${order.name} | ${order.phone} | ${order.email}`));
  const plain = file.name.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return new Response(object.body, {
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(object.size),
      'content-disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex',
    },
  });
}
