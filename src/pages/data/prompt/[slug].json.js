// Prompt của từng ngành, chỉ tải khi khách bấm "Chép prompt" trên thẻ.
import { categories, skillsIn } from '../../../lib/site.js';

export const getStaticPaths = () => categories.map((c) => ({ params: { slug: c.slug } }));

export function GET({ params }) {
  const data = Object.fromEntries(skillsIn(params.slug).map((s) => [s.slug, s.prompt]));
  return new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
