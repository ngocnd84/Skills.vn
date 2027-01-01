// Prompt của từng ngành: { "<slug skill>": "<prompt>" }. Trang /thu-vien tải khi hiện thẻ thuộc ngành đó.
import { categories, skillsIn } from '../../../lib/site.js';

export const getStaticPaths = () => categories.map((c) => ({ params: { slug: c.slug } }));
export function GET({ params }) {
  return new Response(JSON.stringify(Object.fromEntries(skillsIn(params.slug).map((s) => [s.slug, s.prompt]))), {
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}
