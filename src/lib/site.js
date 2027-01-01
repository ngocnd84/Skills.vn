import rawSkills from '../data/skills.json';
import categories from '../data/categories.json';
import bots from '../data/bots.json';
import teams from '../data/teams.json';
import books from '../data/books.json';
import { buildSkillMd, uniqueSkillNames } from './skill-file.js';
export { sentence } from './skill-file.js';

export const SITE = 'https://skills.vn';
export const PUBLISHED = '2026-11-27';

const skillNames = uniqueSkillNames(rawSkills.map((s) => s.slug));
const skills = rawSkills.map((s) => {
  const skillName = skillNames.get(s.slug);
  return { ...s, skillName, skillMd: buildSkillMd(s, skillName) };
});

export const PLATFORMS = {
  'claude-app': 'App Claude',
  'claude-code': 'Claude Code',
  codex: 'Codex',
  cursor: 'Cursor',
  n8n: 'n8n',
};

export const skillBySlug = Object.fromEntries(skills.map((s) => [s.slug, s]));
export const categoryBySlug = Object.fromEntries(categories.map((c) => [c.slug, c]));
export const botBySlug = Object.fromEntries(bots.map((b) => [b.slug, b]));
const byCategory = Map.groupBy(skills, (s) => s.categorySlug);
export const skillsIn = (slug) => byCategory.get(slug) ?? [];

// Skill gần nhất để gợi ý trên trang chi tiết: ưu tiên danh sách biên tập sẵn cùng ngành, rồi tới mục trùng nhóm và thẻ.
export function similarSkills(s, limit = 6) {
  const tags = new Set(s.tags.map((t) => t.toLowerCase()));
  return skillsIn(s.categorySlug)
    .filter((x) => x.slug !== s.slug)
    .map((x, i) => ({
      x, i,
      score: (s.related.includes(x.slug) ? 3 : 0) + (x.subcategory === s.subcategory ? 2 : 0) + 2 * x.tags.filter((t) => tags.has(t.toLowerCase())).length,
    }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((r) => r.x);
}
export const botsIn = (slug) => bots.filter((b) => b.categorySlug === slug);

// Skill nổi bật trên trang chủ: skills.vn tự chọn, ưu tiên việc hằng ngày của chủ shop, hộ kinh doanh, văn phòng.
export const featured = [
  'chuan-bi-ho-so-khai-thue-ho-kinh-doanh-theo-quy',
  'viet-kich-ban-ban-hang-livestream-tiktok-shop',
  'ra-soat-hop-dong-thuong-mai-theo-rui-ro',
  'toi-uu-tieu-de-va-tu-khoa-san-pham-tren-shopee',
  'soan-thu-nhac-cong-no-lich-su-gui-khach-hang',
  'viet-tin-nhan-zalo-oa-cham-soc-khach',
  'huong-dan-xuat-hoa-don-dien-tu-cho-ho-kinh-doanh',
  'viet-email-bao-gia-cho-khach-doanh-nghiep',
  'phan-tich-mon-ban-cham-de-cat-khoi-menu',
  'viet-bai-dang-tuyen-dung-tren-mang-xa-hoi',
  'tom-tat-bien-ban-hop-va-giao-viec',
  'viet-tin-dang-cho-thue-phong-tro-ro-dien-tich-va-gia',
].map((slug) => skillBySlug[slug]).filter(Boolean);

export const counts = {
  skills: skills.length,
  categories: categories.length,
  bots: bots.length,
  teams: teams.length,
  chapters: books.length,
};

export { skills, categories, bots, teams, books };

export const num = (n) => new Intl.NumberFormat('vi-VN').format(n);
export const vnd = (n) => num(n) + 'đ';

// Cắt mô tả cho thẻ meta ở ranh giới từ, không cắt giữa chữ.
export function clip(text, max = 158) {
  if (text.length <= max) return text;
  return text.slice(0, max).replace(/\s+\S*$/, '').replace(/[,;:.]$/, '') + '…';
}

export function breadcrumb(trail) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })),
  };
}

export function itemListLd(list, name, base = '/skill/') {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name,
    numberOfItems: list.length,
    itemListElement: list.map((it, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}${base}${it.slug}`, name: it.name || it.title })),
  };
}

export function faqLd(pairs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: pairs.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
}

// Chọn tiêu đề dài nhất mà vẫn vừa 65 ký tự sau khi Base thêm " | skills.vn".
export function fitTitle(...candidates) {
  return candidates.find((t) => t.length + 12 <= 65) ?? candidates[candidates.length - 1];
}
