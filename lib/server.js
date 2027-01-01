// Mã dùng chung cho phần động (/api/*).
import products from '../src/data/products.json' with { type: 'json' };

export const ORDER_PREFIX = 'SKV';

export function sellable() {
  const map = new Map();
  for (const p of products.plans) if (p.buy) map.set(p.id, { id: p.id, name: p.name, price: p.price });
  for (const p of products.packs) if (p.status === 'dang-ban') map.set(p.id, { id: p.id, name: `Bộ ${p.name}`, price: p.price });
  return map;
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'x-robots-tag': 'noindex',
      ...headers,
    },
  });
}

// Một dòng: bỏ ký tự điều khiển và xuống dòng.
export function clean(v, max = 200) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

// Nhiều dòng: giữ xuống dòng và thụt đầu dòng (khách góp SKILL.md cần giữ nguyên bố cục).
export function cleanText(v, max = 2000) {
  return String(v ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max);
}

export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const digits = (s) => s.replace(/\D/g, '');

// Đọc JSON từ form trên web. Trả { body } hoặc { error } để trả thẳng cho trình duyệt.
export async function readForm(request, env, bucket, maxBytes = 20000) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return { error: json({ error: 'Yêu cầu không hợp lệ.' }, 403) };
  if (!(request.headers.get('content-type') || '').includes('application/json')) return { error: json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 415) };
  if (!(await underLimit(request, env, bucket))) return { error: json({ error: 'Bạn gửi hơi nhanh. Chờ một phút rồi thử lại.' }, 429, { 'retry-after': '60' }) };
  const raw = await request.text();
  if (raw.length > maxBytes) return { error: json({ error: 'Nội dung quá dài. Rút gọn rồi gửi lại.' }, 413) };
  try {
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('shape');
    return { body };
  } catch {
    return { error: json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, 400) };
  }
}

// Giới hạn số lần gửi mỗi phút từ một địa chỉ mạng. Địa chỉ chỉ dùng để đếm tức thời, không lưu lại.
export async function underLimit(request, env, bucket) {
  if (!env.API_LIMITER) return true;
  try {
    const { success } = await env.API_LIMITER.limit({ key: `${bucket}:${request.headers.get('cf-connecting-ip') || 'khong-ro'}` });
    return success;
  } catch (err) {
    console.error('limiter', err);
    return true;
  }
}

export function newOrderCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return ORDER_PREFIX + [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

export function maskEmail(email) {
  const [u, d] = String(email).split('@');
  if (!d) return '';
  const keep = u.length > 3 ? 2 : 1;
  return `${u.slice(0, keep)}${'*'.repeat(Math.max(2, u.length - keep))}@${d}`;
}

export function bankInfo(env) {
  return {
    name: env.BANK_NAME || env.BANK_CODE || '',
    code: env.BANK_CODE || '',
    account: env.BANK_ACCOUNT || '',
    owner: env.BANK_OWNER || '',
  };
}

export function qrUrl(env, amount, code) {
  const p = new URLSearchParams({ acc: env.BANK_ACCOUNT || '', bank: env.BANK_CODE || '', amount: String(amount), des: code });
  return `https://qr.sepay.vn/img?${p}`;
}

// Lỗi Telegram không được làm hỏng đơn hàng, nhưng phải ghi vào nhật ký để còn biết mà gửi hàng.
export async function notifyTelegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    console.error('telegram: chưa cấu hình, không báo được tin');
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error('telegram: gửi lỗi', res.status);
    return res.ok;
  } catch (err) {
    console.error('telegram: gửi lỗi', err?.name);
    return false;
  }
}

export function vnd(n) {
  return new Intl.NumberFormat('vi-VN').format(n) + 'đ';
}

// So hai chuỗi bí mật mà thời gian so không lộ chỗ khác nhau.
export function sameText(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Xác thực webhook SePay. Hỗ trợ 2 kiểu cấu hình trên my.sepay.vn:
//  - HMAC-SHA256: header X-SePay-Signature = "sha256=" + hex(HMAC(secret, timestamp + "." + body)), header X-SePay-Timestamp
//  - API Key: header Authorization = "Apikey <khoá>"
export async function verifySepay(request, env, rawBody) {
  if (env.SEPAY_WEBHOOK_SECRET) {
    const sig = request.headers.get('x-sepay-signature') || '';
    const ts = request.headers.get('x-sepay-timestamp') || '';
    const age = Math.abs(Date.now() / 1000 - Number(ts));
    if (!ts || !Number.isFinite(age) || age > 600) return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SEPAY_WEBHOOK_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${ts}.${rawBody}`));
    const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, '0')).join('');
    return sameText(sig, `sha256=${hex}`);
  }
  if (env.SEPAY_API_KEY) {
    const auth = request.headers.get('authorization') || '';
    return sameText(auth, `Apikey ${env.SEPAY_API_KEY}`);
  }
  return false;
}
