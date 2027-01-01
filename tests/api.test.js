import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import worker from '../worker/index.js';
import site from '../src/data/site.json' with { type: 'json' };
import { fakeD1 } from './d1.js';

const SECRET = 'bi-mat-thu';
function setup(t, extra = {}) {
  const sent = [];
  const jobs = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body).text); return new Response('{}'); };
  const wasOpen = site.orderingOpen;
  site.orderingOpen = true;
  t.after(() => { globalThis.fetch = real; site.orderingOpen = wasOpen; });
  const env = { DB: fakeD1(), BANK_ACCOUNT: '001', BANK_CODE: 'MBBank', SEPAY_WEBHOOK_SECRET: SECRET, TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: 'y', ...extra };
  const call = async (path, { method = 'GET', body, headers = {} } = {}) => {
    const res = await worker.fetch(new Request(`https://skills.vn${path}`, { method, body, headers }), env, { waitUntil: (p) => jobs.push(p) });
    await Promise.all(jobs);
    return { status: res.status, headers: res.headers, data: await res.json().catch(() => null) };
  };
  const form = (path, data, headers = {}) => call(path, { method: 'POST', body: JSON.stringify(data), headers: { 'content-type': 'application/json', ...headers } });
  const pay = (tx, secret = SECRET) => {
    const body = JSON.stringify({ transferType: 'in', gateway: 'MB', ...tx });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = 'sha256=' + crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
    return call('/api/sepay', { method: 'POST', body, headers: { 'x-sepay-signature': sig, 'x-sepay-timestamp': ts } });
  };
  return { env, sent, call, form, pay, db: env.DB.raw };
}
const buyer = { productId: 'pro-12-thang', name: 'Nguyễn Văn A', email: 'khach@example.com', phone: '0900000000', consent: true };
const order = async (s) => (await s.form('/api/orders', buyer)).data.code;

test('tạo đơn: lấy giá từ máy chủ, bắt buộc đồng ý điều khoản', async (t) => {
  const s = setup(t);
  assert.equal((await s.form('/api/orders', { ...buyer, consent: false })).status, 400);
  const { status, data } = await s.form('/api/orders', { ...buyer, price: 1, amount: 1 });
  assert.equal(status, 200);
  assert.equal(s.db.prepare('SELECT amount FROM orders WHERE code = ?').get(data.code).amount, 1490000);
});

test('đang tắt nhận đơn thì không tạo được đơn', async (t) => {
  const s = setup(t);
  site.orderingOpen = false;
  assert.equal((await s.form('/api/orders', buyer)).status, 503);
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM orders').get().n, 0);
});

test('chuyển đủ tiền thì báo gửi hàng đúng một lần, SePay gửi lại không báo thêm', async (t) => {
  const s = setup(t);
  const code = await order(s);
  const tx = { id: 11, transferAmount: 1490000, content: `MBVCB ${code} chuyen tien` };
  await s.pay(tx); await s.pay(tx);
  const o = (await s.call(`/api/orders/${code}`)).data;
  assert.equal(o.status, 'paid');
  assert.equal(o.bank, undefined);
  assert.equal(s.sent.filter((x) => x.includes('ĐÃ THANH TOÁN')).length, 1);
});

test('máy chủ lỗi giữa chừng: SePay gửi lại thì đơn vẫn được ghi đã thanh toán', async (t) => {
  const s = setup(t);
  const code = await order(s);
  s.db.prepare('INSERT INTO payments (sepay_id, order_code, amount) VALUES (21, ?, 1490000)').run(code);
  await s.pay({ id: 21, transferAmount: 1490000, content: code });
  assert.equal((await s.call(`/api/orders/${code}`)).data.status, 'paid');
  assert.equal(s.sent.filter((x) => x.includes('ĐÃ THANH TOÁN')).length, 1);
});

test('chuyển hai lần: mã QR lần sau chỉ còn phần thiếu, rồi cộng đủ', async (t) => {
  const s = setup(t);
  const code = await order(s);
  await s.pay({ id: 31, transferAmount: 1000000, content: code });
  const o = (await s.call(`/api/orders/${code}`)).data;
  assert.equal(o.status, 'underpaid');
  assert.equal(o.due, 490000);
  assert.match(o.qrUrl, /amount=490000/);
  await s.pay({ id: 32, transferAmount: 490000, content: code });
  assert.equal((await s.call(`/api/orders/${code}`)).data.status, 'paid');
});

test('hai khoản tới cùng lúc không đè lên nhau', async (t) => {
  const s = setup(t);
  const code = await order(s);
  await Promise.all([s.pay({ id: 41, transferAmount: 745000, content: code }), s.pay({ id: 42, transferAmount: 745000, content: code })]);
  const o = s.db.prepare('SELECT status, paid_amount FROM orders WHERE code = ?').get(code);
  assert.deepEqual({ ...o }, { status: 'paid', paid_amount: 1490000 });
  assert.equal(s.sent.filter((x) => x.includes('ĐÃ THANH TOÁN')).length, 1);
});

test('chuyển thừa và chuyển thêm sau khi xong đều có báo để hoàn tiền', async (t) => {
  const s = setup(t);
  const code = await order(s);
  await s.pay({ id: 51, transferAmount: 1500000, content: code });
  assert.ok(s.sent.some((x) => x.includes('chuyển thừa 10.000đ')));
  await s.pay({ id: 52, transferAmount: 1490000, content: code });
  assert.ok(s.sent.some((x) => x.includes('nhận thêm 1.490.000đ')));
});

test('webhook sai chữ ký, sai số tiền, thiếu mã giao dịch đều bị từ chối', async (t) => {
  const s = setup(t);
  const code = await order(s);
  assert.equal((await s.pay({ id: 61, transferAmount: 1490000, content: code }, 'sai')).status, 401);
  assert.equal((await s.pay({ id: 62, transferAmount: -5, content: code })).status, 400);
  assert.equal((await s.pay({ transferAmount: 1490000, content: code })).status, 400);
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM payments').get().n, 0);
  delete s.env.SEPAY_WEBHOOK_SECRET;
  assert.equal((await s.pay({ id: 63, transferAmount: 1490000, content: code })).status, 401);
});

test('đơn chưa trả quá 2 ngày thì ẩn, đơn đã nhận tiền thì vẫn xem được', async (t) => {
  const s = setup(t);
  const a = await order(s);
  const b = await order(s);
  await s.pay({ id: 71, transferAmount: 1000, content: b });
  s.db.exec("UPDATE orders SET created_at = datetime('now', '-3 days')");
  assert.equal((await s.call(`/api/orders/${a}`)).status, 404);
  const shown = await s.call(`/api/orders/${b}`);
  assert.equal(shown.status, 200);
  assert.ok(!JSON.stringify(shown.data).includes('khach@example.com'));
});

test('góp skill giữ nguyên xuống dòng và nội dung dài', async (t) => {
  const s = setup(t);
  const need = `Tên\n\n---\nname: a\n---\n${'- bước\n'.repeat(500)}hết`;
  assert.equal((await s.form('/api/leads', { type: 'gop-skill', name: 'B', email: 'b@example.com', need })).status, 200);
  assert.equal(s.db.prepare('SELECT need FROM leads').get().need, need);
  assert.ok(s.sent[0].length <= 4000);
});

test('form: chặn máy tự điền, gửi trùng, trang lạ, nội dung quá dài', async (t) => {
  const s = setup(t);
  const lead = { type: 'viet-rieng', name: 'C', phone: '0911111111', need: 'x' };
  const count = () => s.db.prepare('SELECT COUNT(*) n FROM leads').get().n;
  await s.form('/api/leads', { ...lead, xac_nhan_phu: 'http://spam' });
  assert.equal(count(), 0);
  await s.form('/api/leads', lead); await s.form('/api/leads', lead);
  assert.equal(count(), 1);
  assert.equal((await s.form('/api/leads', lead, { origin: 'https://trang-la.example' })).status, 403);
  assert.equal((await s.form('/api/leads', { ...lead, need: 'y'.repeat(50000) })).status, 413);
  await s.form('/api/leads', { ...lead, type: '<script>', need: 'khác' });
  assert.equal(s.db.prepare("SELECT COUNT(*) n FROM leads WHERE type = 'khac'").get().n, 1);
});

test('giới hạn số lần gửi', async (t) => {
  const s = setup(t, { API_LIMITER: { limit: async () => ({ success: false }) } });
  const r = await s.form('/api/leads', { type: 'khac', name: 'D', phone: '0911111111' });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '60');
});

test('đường dẫn lạ và cách gọi sai không làm sập máy chủ', async (t) => {
  const s = setup(t);
  assert.equal((await s.call('/api/orders/%E0%A4%A')).status, 400);
  assert.equal((await s.call('/api/khong-co')).status, 404);
  assert.equal((await s.call('/api/leads')).status, 405);
  assert.equal((await s.form('/api/leads', null)).status, 400);
});
