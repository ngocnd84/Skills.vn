// Đơn mẫu cho bản xem trước: chỉ chạy khi có biến DON_MAU và KHÔNG gắn cơ sở dữ liệu. Web thật không có biến này.
import { json } from './server.js';
import { emailDonHang } from './email-don.js';
import { zipOne } from '../src/lib/zip.js';

const CODE = 'SKVMAU222';
const KEY = 'xemtruoc';
const FILE = { name: 'goi-mau.zip', size: 2335223 };

export function donMau(code, key) {
  if (code !== CODE) return null;
  const order = { code, productName: 'Bộ skill mẫu (xem trước)', amount: 499000, status: 'paid', paidAmount: 499000, emailMasked: 'kh***@example.com', mail: 'xong' };
  return json(key === KEY ? { ...order, files: [{ ...FILE, url: '/api/don-mau/tai' }] } : order);
}

export function trangMau(path, origin) {
  if (path === '/api/don-mau/email') {
    const { html } = emailDonHang({ code: CODE, name: 'Nguyễn Văn A', product: 'Bộ skill mẫu (xem trước)', amount: 499000, files: [FILE], link: `${origin}/thanh-toan?ma=${CODE}&k=${KEY}` });
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex' } });
  }
  if (path === '/api/don-mau/tai') {
    return new Response(zipOne('goi-mau/SKILL.md', '---\nname: goi-mau\ndescription: File mẫu để thử nút tải.\n---\n\nĐây là file mẫu.\n'), {
      headers: { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${FILE.name}"`, 'x-robots-tag': 'noindex' },
    });
  }
  return null;
}
