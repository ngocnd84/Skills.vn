import { readFileSync } from 'node:fs';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

const data = (f) => JSON.parse(readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
export const site = data('site.json');
const products = data('products.json');
export const ORDER_PREFIX = 'SKV';

export function sellable() {
  const map = new Map();
  for (const p of products.plans) if (p.buy) map.set(p.id, { id: p.id, name: p.name, price: p.price });
  for (const p of products.packs) if (p.status === 'dang-ban') map.set(p.id, { id: p.id, name: `Bộ ${p.name}`, price: p.price });
  return map;
}
export const clean = (v, max = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
export function newOrderCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return ORDER_PREFIX + Array.from({ length: 6 }, () => a[randomInt(a.length)]).join('');
}
export function maskEmail(email) {
  const [u, d] = String(email).split('@');
  return d ? `${u.slice(0, 2)}${'*'.repeat(Math.max(1, u.length - 2))}@${d}` : '';
}
export const bankInfo = (env) => ({ name: env.BANK_NAME || env.BANK_CODE || '', code: env.BANK_CODE || '', account: env.BANK_ACCOUNT || '', owner: env.BANK_OWNER || '' });
export const qrUrl = (env, amount, code) => `https://qr.sepay.vn/img?${new URLSearchParams({ acc: env.BANK_ACCOUNT || '', bank: env.BANK_CODE || '', amount: String(amount), des: code })}`;
export const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';

export async function notifyTelegram(env, text) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return;
  try {
    await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(5000),
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text, disable_web_page_preview: true }),
    });
  } catch { /* lỗi Telegram không được làm hỏng luồng thanh toán */ }
}

export function verifySepay(headers, env, raw) {
  if (env.SEPAY_WEBHOOK_SECRET) {
    const ts = String(headers['x-sepay-timestamp'] || '');
    const age = Math.abs(Date.now() / 1000 - Number(ts));
    if (!ts || !Number.isFinite(age) || age > 600) return false;
    const want = `sha256=${createHmac('sha256', env.SEPAY_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest('hex')}`;
    const got = Buffer.from(String(headers['x-sepay-signature'] || ''));
    return got.length === want.length && timingSafeEqual(got, Buffer.from(want));
  }
  if (env.SEPAY_API_KEY) {
    const want = Buffer.from(`Apikey ${env.SEPAY_API_KEY}`);
    const got = Buffer.from(String(headers.authorization || ''));
    return got.length === want.length && timingSafeEqual(got, want);
  }
  return false;
}
