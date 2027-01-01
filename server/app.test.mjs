import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { createApp } from './app.mjs';
import { sellable } from './lib.mjs';

// Cần một PostgreSQL thử, rỗng: TEST_DATABASE_URL=postgres://... npm test
const url = process.env.TEST_DATABASE_URL;
const env = { BANK_ACCOUNT: '000', BANK_CODE: 'TEST', SEPAY_WEBHOOK_SECRET: 'bi-mat-thu', ADMIN_PASSWORD: 'mat-khau-thu' };
const product = [...sellable().values()][0];

test('luồng đơn hàng', { skip: !url }, async (t) => {
  const db = new pg.Pool({ connectionString: url });
  await db.query(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const start = (site) => new Promise((ok) => { const s = createApp({ db, env, site }).listen(0, () => ok([s, `http://127.0.0.1:${s.address().port}`])); });
  const [srv, base] = await start({ orderingOpen: true });
  const [closed, closedBase] = await start({ orderingOpen: false });
  t.after(async () => { srv.close(); closed.close(); await db.end(); });
  const post = (b, p, body, headers = {}) => fetch(b + p, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://skills.vn', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const buy = { productId: product.id, name: 'Khách <b>Thử</b>', email: 'Thu@Example.com', phone: '0900 000 000', consent: true };
  const pay = (id, amount, content) => {
    const raw = JSON.stringify({ id, transferType: 'in', transferAmount: amount, content });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = createHmac('sha256', env.SEPAY_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest('hex');
    return post(base, '/api/sepay', raw, { 'x-sepay-timestamp': ts, 'x-sepay-signature': `sha256=${sig}` }).then((r) => r.json());
  };

  assert.equal((await post(closedBase, '/api/orders', buy)).status, 503);
  assert.equal((await post(base, '/api/orders', { ...buy, consent: false })).status, 400);
  assert.equal((await post(base, '/api/orders', '{hong')).status, 400);
  assert.equal((await post(base, '/api/orders', 'x'.repeat(70000))).status, 413);

  const r = await post(base, '/api/orders', buy);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://skills.vn');
  const { code } = await r.json();
  assert.match(code, /^SKV[A-Z0-9]{6}$/);
  assert.equal((await post(base, '/api/orders', buy, { origin: 'https://la.example' })).headers.get('access-control-allow-origin'), null);

  assert.equal((await post(base, '/api/sepay', '{}')).status, 401);
  assert.equal((await pay(1, product.price - 1000, code)).underpaid, true);
  assert.equal((await pay(1, product.price, code)).duplicate, true);
  assert.deepEqual(await pay(2, 1000, `MBVCB ${code} CK`), { success: true });
  const o = await (await fetch(`${base}/api/orders/${code.toLowerCase()}`)).json();
  assert.equal(o.status, 'paid');
  assert.equal(o.paidAmount, product.price);
  assert.equal(o.emailMasked, 'th*@example.com');
  assert.equal((await pay(3, 5000, 'khong co ma')).matched, false);

  for (let i = 0; i < 4; i++) await post(base, '/api/orders', buy);
  assert.equal((await post(base, '/api/orders', buy)).status, 429);

  assert.equal((await post(base, '/api/leads', { type: 'gop-skill', name: 'A', email: 'a@example.com', need: 'x' })).status, 200);
  assert.equal((await post(base, '/api/leads', { name: 'A' })).status, 400);
  assert.equal((await fetch(`${base}/quan-tri`)).status, 401);
  const html = await (await fetch(`${base}/quan-tri`, { headers: { authorization: `Basic ${Buffer.from('anh:mat-khau-thu').toString('base64')}` } })).text();
  assert.ok(html.includes(code) && html.includes('thu@example.com') && !html.includes('<b>Thử'));
});
