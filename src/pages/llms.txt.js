// /llms.txt: bản tóm tắt dạng Markdown cho các công cụ AI (ChatGPT, Claude, Perplexity) đọc nhanh nội dung site.
import { skills, categories, bots, teams, books, skillsIn, counts, num } from '../lib/site.js';
import products from '../data/products.json';
import site from '../data/site.json';

const U = 'https://skills.vn';
export function GET() {
  const lines = [
    '# skills.vn',
    '',
    `> Thư viện Claude Skill và prompt tiếng Việt: ${num(counts.skills)} skill kèm prompt mẫu cho ${counts.categories} ngành nghề, ${counts.bots} mẫu bot, ${counts.teams} bot team và sách prompting 6 chương. Mỗi skill có file cài miễn phí cho Claude, Claude Code và prompt mẫu cho ChatGPT, Gemini. Có gói Pro gồm bộ skill chuyên sâu cho nghiệp vụ Việt Nam và dịch vụ cài đặt cho doanh nghiệp.`,
    '',
    '## Mua Skill Claude',
    `skills.vn vừa có thư viện miễn phí, vừa có bộ skill trả phí. Giá và trạng thái từng bộ: ${U}/pro`,
    ...products.packs.map((p) => `- Bộ ${p.name}: ${new Intl.NumberFormat('vi-VN').format(p.price)}đ, trả một lần (${p.status !== 'dang-ban' ? 'sắp ra mắt' : site.orderingOpen ? 'đang bán' : 'sắp mở bán'}). ${p.summary}`),
    ...products.plans.map((p) => `- ${p.name}: ${new Intl.NumberFormat('vi-VN').format(p.price)}đ cho ${p.period}.`),
    ...products.services.map((s) => `- Dịch vụ ${s.name}: ${s.price}. ${s.summary}`),
    '',
    '## Trang chính',
    `- [Thư viện skill](${U}/thu-vien): tìm và lọc toàn bộ skill, prompt`,
    `- [Skill theo ngành](${U}/nganh)`,
    `- [Bots & Teams](${U}/bots): mẫu bot ghép từ nhiều skill`,
    `- [Sách prompting](${U}/sach)`,
    `- [Claude Skill là gì và cách cài](${U}/huong-dan)`,
    `- [Gói Pro](${U}/pro): bộ skill trả phí cho nghiệp vụ Việt Nam`,
    `- [Dịch vụ cài đặt](${U}/dich-vu)`,
    '',
    ...categories.flatMap((c) => [
      `## ${c.title}`,
      `${c.intro} Đủ ${skillsIn(c.slug).length} skill: ${U}/nganh/${c.slug}`,
      ...skillsIn(c.slug).slice(0, 8).map((s) => `- [${s.name}](${U}/skill/${s.slug}): ${s.description}`),
      '',
    ]),
    '## Mẫu bot',
    ...bots.map((b) => `- ${b.name}: ${b.desc}`),
    '',
    '## Bot teams',
    ...teams.map((t) => `- ${t.name}: ${t.desc}`),
    '',
    '## Sách prompting',
    ...books.map((b) => `- [Chương ${b.number}: ${b.title}](${U}/sach/${b.slug}): ${b.desc}`),
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
