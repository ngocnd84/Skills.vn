import { json, clean, cleanText, readForm, isEmail, digits, notifyTelegram } from '../../lib/server.js';

// Loại yêu cầu hợp lệ: ba dịch vụ trong products.json và các form trên web.
const TYPES = new Set(['cai-dat', 'viet-rieng', 'workshop', 'gioi-thieu-skill', 'khac', 'gop-skill', 'cho-ra-mat']);

export async function onRequestPost({ request, env, waitUntil }) {
  if (!env.DB) return json({ error: 'Hệ thống chưa được cấu hình.' }, 503);
  const { body: b, error } = await readForm(request, env, 'leads', 40000);
  if (error) return error;
  // Ô ẩn "xac_nhan_phu": người thật không thấy, chỉ máy tự điền. Trả như thành công để máy không thử lại.
  if (clean(b.xac_nhan_phu)) return json({ ok: true });

  const lead = {
    type: TYPES.has(b.type) ? b.type : 'khac',
    name: clean(b.name, 80),
    phone: clean(b.phone, 20),
    email: clean(b.email, 120).toLowerCase(),
    company: clean(b.company, 120),
    need: cleanText(b.need, b.type === 'gop-skill' ? 8000 : 1500),
  };
  if (!lead.name || (digits(lead.phone).length < 9 && !isEmail(lead.email))) {
    return json({ error: 'Cần họ tên và số điện thoại hoặc email.' }, 400);
  }

  // Bấm gửi hai lần thì chỉ lưu một.
  const same = await env.DB.prepare("SELECT 1 AS x FROM leads WHERE type = ? AND phone = ? AND email = ? AND need = ? AND created_at > datetime('now', '-1 day') LIMIT 1")
    .bind(lead.type, lead.phone, lead.email, lead.need).first();
  if (same) return json({ ok: true });

  await env.DB.prepare('INSERT INTO leads (type, name, phone, email, company, need) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(lead.type, lead.name, lead.phone, lead.email, lead.company, lead.need).run();
  waitUntil(notifyTelegram(env, `📩 Khách mới (${lead.type})\n${lead.name} | ${lead.phone} | ${lead.email}\n${lead.company}\n${lead.need}`));
  return json({ ok: true });
}
