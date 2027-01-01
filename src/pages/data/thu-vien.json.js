// Chỉ mục nhẹ cho trang /thu-vien: mỗi skill là [slug, tên, số thứ tự ngành, nhóm, mô tả, tag].
// Prompt không nằm ở đây; trình duyệt tải theo ngành từ /data/prompts/<ngành>.json khi cần.
import { skills, categories } from '../../lib/site.js';

export function GET() {
  const at = Object.fromEntries(categories.map((c, i) => [c.slug, i]));
  return new Response(JSON.stringify(skills.map((s) => [s.slug, s.name, at[s.categorySlug], s.subcategory, s.description, s.tags])), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
