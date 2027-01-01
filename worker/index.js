// Cổng vào Cloudflare Worker: /api/* chạy code, mọi đường dẫn khác trả trang tĩnh trong dist/.
import * as orders from '../functions/api/orders/index.js';
import * as orderByCode from '../functions/api/orders/[code].js';
import * as sepay from '../functions/api/sepay.js';
import * as tai from '../functions/api/tai/[code].js';
import * as leads from '../functions/api/leads.js';
import { json } from '../lib/server.js';
import { deliverPending } from '../lib/giao-hang.js';
import { trangMau } from '../lib/don-mau.js';

const routes = [
  { pattern: /^\/api\/orders\/?$/, mod: orders },
  { pattern: /^\/api\/orders\/([^/]+)\/?$/, mod: orderByCode, param: 'code' },
  { pattern: /^\/api\/tai\/([^/]+)\/?$/, mod: tai, param: 'code' },
  { pattern: /^\/api\/sepay\/?$/, mod: sepay },
  { pattern: /^\/api\/leads\/?$/, mod: leads },
];

const METHOD = { GET: 'onRequestGet', POST: 'onRequestPost' };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);

    if (env.DON_MAU && !env.DB) {
      const mau = trangMau(url.pathname, url.origin);
      if (mau) return mau;
    }

    for (const r of routes) {
      const m = url.pathname.match(r.pattern);
      if (!m) continue;
      const handler = r.mod[METHOD[request.method]];
      if (!handler) {
        const allow = Object.keys(METHOD).filter((k) => r.mod[METHOD[k]]).join(', ');
        return json({ error: 'Cách gọi không được hỗ trợ.' }, 405, { allow });
      }
      try {
        const params = r.param ? { [r.param]: m[1] } : {};
        return await handler({ request, env, params, waitUntil: (p) => ctx.waitUntil(p) });
      } catch (err) {
        console.error(err);
        return json({ error: 'Lỗi máy chủ, vui lòng thử lại.' }, 500);
      }
    }
    return json({ error: 'Không tìm thấy.' }, 404);
  },

  // Lịch 5 phút một lần (wrangler.jsonc → triggers): gửi nốt email giao hàng còn sót.
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(deliverPending(env));
  },
};
