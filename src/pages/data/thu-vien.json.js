// Chỉ mục gọn của thư viện, trình duyệt tải khi khách bắt đầu tìm hoặc lọc.
// Mỗi dòng: [slug, tên, số thứ tự ngành, nhóm, mô tả, thẻ]. Ngành: [slug, tên, biểu tượng].
import { skills, categories } from '../../lib/site.js';

export function GET() {
  const at = Object.fromEntries(categories.map((c, i) => [c.slug, i]));
  return new Response(JSON.stringify({
    c: categories.map((c) => [c.slug, c.name, c.emoji]),
    s: skills.map((s) => [s.slug, s.name, at[s.categorySlug], s.subcategory, s.description, s.tags]),
  }), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
