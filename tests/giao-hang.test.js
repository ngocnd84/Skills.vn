import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import worker from '../worker/index.js';
import site from '../src/data/site.json' with { type: 'json' };
import products from '../src/data/products.json' with { type: 'json' };
import { fakeD1, fakeR2 } from './d1.js';
import { MAX_TRIES, MAX_DOWNLOADS } from '../lib/giao-hang.js';

const SECRET = 'bi-mat-thu';
const PACK = 'bo-thu-nghiem';
function setup(t, { files = { [`${PACK}/`]: '', [`${PACK}/gói thử.zip`]: 'NOI DUNG ZIP', 'bo-khac/bi-mat.zip': 'KHONG DUOC LO' }, ...extra } = {}) {
  const told = [];
  const mails = [];
  const real = { fetch: globalThis.fetch, error: console.error };
  globalThis.fetch = async (_u, init) => { told.push(JSON.parse(init.body).text); return new Response('{}'); };
  console.error = () => {};
  site.orderingOpen = true;
  const pack = { id: PACK, name: 'Thử nghiệm', price: 100000, status: 'dang-ban' };
  products.packs.push(pack);
  t.after(() => { globalThis.fetch = real.fetch; console.error = real.error; site.orderingOpen = false; products.packs.splice(products.packs.indexOf(pack), 1); });
  const mailer = { fail: null, async send(m) { if (this.fail) throw Object.assign(new Error('hỏng'), { code: this.fail }); mails.push(m); return { messageId: '1' }; } };
  const env = { DB: fakeD1(), KHO: fakeR2(files), EMAIL: mailer, BANK_ACCOUNT: '001', BANK_CODE: 'MBBank', SEPAY_WEBHOOK_SECRET: SECRET, TELEGRAM_BOT_TOKEN: 'x', TELEGRAM_CHAT_ID: 'y', ...extra };
  const db = env.DB.raw;
  const drain = async (jobs) => { while (jobs.length) await jobs.shift(); };
  const raw = async (path, init) => {
    const jobs = [];
    const res = await worker.fetch(new Request(`https://skills.vn${path}`, init), env, { waitUntil: (p) => jobs.push(p) });
    await drain(jobs);
    return res;
  };
  const get = async (path) => (await raw(path)).json();
  const buy = async (productId = PACK) => (await raw('/api/orders', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ productId, name: 'Khách <b>A</b>', email: 'khach@example.com', phone: '0900000000', consent: true }) })).json();
  let id = 100;
  const pay = (code, amount = 100000) => {
    const body = JSON.stringify({ id: ++id, transferType: 'in', transferAmount: amount, content: code });
    const ts = String(Math.floor(Date.now() / 1000));
    return raw('/api/sepay', { method: 'POST', body, headers: { 'x-sepay-timestamp': ts, 'x-sepay-signature': 'sha256=' + crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex') } });
  };
  const tick = async () => { const jobs = []; await worker.scheduled({}, env, { waitUntil: (p) => jobs.push(p) }); await drain(jobs); };
  const later = async () => { db.exec("UPDATE deliveries SET next_at = datetime('now', '-1 minute')"); await tick(); };
  const row = (code) => ({ ...db.prepare('SELECT * FROM deliveries WHERE order_code = ?').get(code) });
  return { env, db, told, mails, mailer, raw, get, buy, pay, tick, later, row };
}

test('trả đủ tiền: email có link, trang đơn có nút tải, tải về đúng file', async (t) => {
  const s = setup(t);
  const { code, key } = await s.buy();
  assert.match(key, /^[0-9a-f]{32}$/);
  await s.pay(code);
  assert.equal(s.mails.length, 1);
  const m = s.mails[0];
  assert.equal(m.to, 'khach@example.com');
  assert.ok(m.text.includes(`https://skills.vn/thanh-toan?ma=${code}&k=${key}`));
  assert.ok(m.html.includes('Khách &lt;b&gt;A&lt;/b&gt;') && !m.html.includes('<b>A</b>'));
  const o = await s.get(`/api/orders/${code}?k=${key}`);
  assert.deepEqual(o.files.map((f) => f.name), ['gói thử.zip']);
  assert.equal(o.mail, 'xong');
  const res = await s.raw(o.files[0].url);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'NOI DUNG ZIP');
  assert.match(res.headers.get('content-disposition'), /^attachment; .*filename\*=UTF-8''g%C3%B3i%20th%E1%BB%AD\.zip$/);
  assert.equal(s.row(code).downloads, 1);
});

test('không có khoá đúng thì không thấy file, không tải được', async (t) => {
  const s = setup(t);
  const { code, key } = await s.buy();
  const f = encodeURIComponent(`${PACK}/gói thử.zip`);
  assert.equal((await s.raw(`/api/tai/${code}?k=${key}&f=${f}`)).status, 404, 'chưa trả tiền');
  await s.pay(code, 40000);
  assert.equal((await s.raw(`/api/tai/${code}?k=${key}&f=${f}`)).status, 404, 'trả thiếu');
  assert.equal(s.mails.length, 0);
  await s.pay(code, 60000);
  for (const k of ['', 'sai', key.slice(1), '0'.repeat(32)]) {
    assert.equal((await s.raw(`/api/tai/${code}?k=${k}&f=${f}`)).status, 404);
    const o = await s.get(`/api/orders/${code}?k=${k}`);
    assert.equal(o.status, 'paid');
    assert.equal(o.files, undefined);
    assert.ok(!JSON.stringify(o).includes(key));
  }
  assert.equal((await s.raw(`/api/tai/${code}?k=${key}&f=bo-khac/bi-mat.zip`)).status, 404, 'file của bộ khác');
  s.db.exec("UPDATE orders SET status = 'refunded'");
  assert.equal((await s.raw(`/api/tai/${code}?k=${key}&f=${f}`)).status, 404, 'đã hoàn tiền');
});

test('SePay gửi lại và lịch chạy chồng nhau vẫn chỉ một email', async (t) => {
  const s = setup(t);
  const { code } = await s.buy();
  await Promise.all([s.pay(code), s.tick(), s.tick()]);
  await s.pay(code, 1); await s.later(); await s.tick();
  assert.equal(s.mails.length, 1);
});

test('email lỗi thoáng qua: tự gửi lại, khách vẫn tải được ngay trên trang', async (t) => {
  const s = setup(t);
  const { code, key } = await s.buy();
  s.mailer.fail = 'E_INTERNAL_SERVER_ERROR';
  await s.pay(code);
  const o = await s.get(`/api/orders/${code}?k=${key}`);
  assert.equal(o.files.length, 1);
  assert.equal(o.mail, 'cho');
  await s.tick();
  assert.equal(s.row(code).tries, 1, 'chưa tới giờ hẹn thì chưa gửi lại');
  assert.equal(s.told.filter((x) => x.startsWith('❗')).length, 0);
  s.mailer.fail = null;
  await s.later();
  assert.equal(s.mails.length, 1);
  assert.equal(s.row(code).status, 'xong');
});

test('máy chủ tắt ngay sau khi ghi đã trả tiền: lịch gửi nốt', async (t) => {
  const s = setup(t);
  const { code } = await s.buy();
  s.db.prepare("UPDATE orders SET status = 'paid', paid_amount = 100000, paid_at = datetime('now') WHERE code = ?").run(code);
  await s.tick();
  assert.equal(s.mails.length, 1);
});

test('kho chưa có file: báo anh một lần, đưa file lên thì tự gửi', async (t) => {
  const s = setup(t, { files: {} });
  const { code } = await s.buy();
  await s.pay(code);
  await s.later();
  const alerts = s.told.filter((x) => x.startsWith('❗'));
  assert.equal(alerts.length, 1);
  assert.ok(alerts[0].includes(PACK));
  s.env.KHO.files[`${PACK}/a.zip`] = 'x';
  await s.later();
  assert.equal(s.mails.length, 1);
});

test('gửi mãi không được thì thôi và báo anh; địa chỉ bị từ chối thì báo ngay', async (t) => {
  const s = setup(t);
  const a = await s.buy();
  s.mailer.fail = 'E_SENDER_DOMAIN_NOT_CONFIGURED';
  await s.pay(a.code);
  for (let i = 0; i < 12; i++) await s.later();
  assert.equal(s.row(a.code).status, 'loi');
  assert.equal(s.row(a.code).tries, MAX_TRIES);
  const b = await s.buy();
  s.mailer.fail = 'E_RECIPIENT_SUPPRESSED';
  await s.pay(b.code);
  assert.equal(s.row(b.code).status, 'loi');
  const alerts = s.told.filter((x) => x.startsWith('❗'));
  assert.equal(alerts.length, 3);
  assert.ok(alerts[2].includes(b.key));
});

test('chưa bật email hoặc kho: đơn vẫn ghi nhận, báo anh, không sập', async (t) => {
  const s = setup(t, { EMAIL: undefined, KHO: undefined });
  const { code, key } = await s.buy();
  assert.equal((await s.pay(code)).status, 200);
  assert.deepEqual((await s.get(`/api/orders/${code}?k=${key}`)).files, []);
  assert.equal(s.told.filter((x) => x.startsWith('❗')).length, 1);
});

test('gói Pro: tải mọi bộ đang bán trong thời hạn, hết hạn thì dừng', async (t) => {
  const s = setup(t);
  const { code, key } = await s.buy('pro-12-thang');
  await s.pay(code, 1490000);
  assert.equal(s.row(code).months, 12);
  assert.deepEqual((await s.get(`/api/orders/${code}?k=${key}`)).files.map((f) => f.name), ['gói thử.zip']);
  assert.ok(s.told.some((x) => x.includes('nhóm Zalo')));
  s.db.exec("UPDATE orders SET paid_at = datetime('now', '-13 months')");
  const o = await s.get(`/api/orders/${code}?k=${key}`);
  assert.equal(o.expired, true);
  assert.deepEqual(o.files, []);
});

test('mua lẻ tải được mãi; tải quá nhiều lần thì khoá và báo', async (t) => {
  const s = setup(t);
  const { code, key } = await s.buy();
  await s.pay(code);
  s.db.exec(`UPDATE orders SET paid_at = datetime('now', '-5 years'), created_at = datetime('now', '-5 years'); UPDATE deliveries SET downloads = ${MAX_DOWNLOADS - 1}`);
  const { url } = (await s.get(`/api/orders/${code}?k=${key}`)).files[0];
  assert.equal((await s.raw(url)).status, 200);
  assert.equal((await s.raw(url)).status, 429);
  assert.equal(s.told.filter((x) => x.includes('tạm khoá')).length, 1);
});

test('đơn mẫu chỉ có ở bản xem trước', async (t) => {
  const s = setup(t);
  s.env.DON_MAU = '1';
  assert.equal((await s.raw('/api/orders/SKVMAU222?k=xemtruoc')).status, 404);
  assert.equal((await s.raw('/api/don-mau/email')).status, 404);
  delete s.env.DB;
  assert.equal((await s.get('/api/orders/SKVMAU222?k=xemtruoc')).files.length, 1);
  assert.equal((await s.raw('/api/don-mau/email')).status, 200);
  delete s.env.DON_MAU;
  assert.equal((await s.raw('/api/orders/SKVMAU222?k=xemtruoc')).status, 503);
});
