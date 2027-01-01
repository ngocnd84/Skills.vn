// Kiểm tra dữ liệu trước khi đẩy lên: npm run check
// Dừng với mã lỗi 1 khi có lỗi làm hỏng trang hoặc làm skill không cài được.
import fs from 'node:fs';
import { buildSkillMd, uniqueSkillNames } from '../src/lib/skill-file.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}.json`, import.meta.url), 'utf8'));
const [skills, categories, bots, teams, products, site] = ['skills', 'categories', 'bots', 'teams', 'products', 'site'].map(read);
const errors = [];
const warns = [];
const cats = new Set(categories.map((c) => c.slug));
const seen = { slug: new Set(), name: new Set(), prompt: new Map() };
const names = uniqueSkillNames(skills.map((s) => s.slug));
const fold = (s) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

for (const s of skills) {
  for (const f of ['slug', 'name', 'emoji', 'category', 'categorySlug', 'subcategory', 'description', 'skillMd', 'examplePrompt', 'prompt', 'inputs', 'outputs']) {
    if (typeof s[f] !== 'string' || !s[f].trim()) errors.push(`${s.slug}: thiếu ${f}`);
  }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) errors.push(`${s.slug}: đường dẫn sai dạng`);
  if (!cats.has(s.categorySlug)) errors.push(`${s.slug}: ngành ${s.categorySlug} không tồn tại`);
  if (seen.slug.has(s.slug)) errors.push(`${s.slug}: trùng đường dẫn`);
  if (seen.name.has(fold(s.name))) warns.push(`${s.slug}: trùng tên "${s.name}"`);
  if (seen.prompt.has(s.prompt)) warns.push(`${s.slug}: trùng prompt với ${seen.prompt.get(s.prompt)}`);
  seen.slug.add(s.slug); seen.name.add(fold(s.name)); seen.prompt.set(s.prompt, s.slug);

  const name = names.get(s.slug);
  const md = buildSkillMd(s, name);
  const m = md.match(/^---\nname: (.+)\ndescription: (.+)\n---\n\n\S/);
  if (!m) { errors.push(`${s.slug}: phần đầu SKILL.md sai dạng`); continue; }
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name) || name.length > 64 || /claude|anthropic/.test(name)) errors.push(`${s.slug}: tên cài "${name}" không hợp lệ`);
  try { if (JSON.parse(m[2]).length > 1024) errors.push(`${s.slug}: mô tả quá 1024 ký tự`); } catch { errors.push(`${s.slug}: mô tả không đọc được`); }
}
const botSlugs = new Set(bots.map((b) => b.slug));
for (const b of bots) for (const t of b.together) if (!botSlugs.has(t)) errors.push(`bot ${b.slug}: không thấy bot ${t}`);
for (const t of teams) for (const m of t.members) if (!botSlugs.has(m)) errors.push(`team ${t.slug}: không thấy bot ${m}`);
for (const p of [...products.plans, ...products.packs]) if (!Number.isInteger(p.price) || p.price <= 0) errors.push(`sản phẩm ${p.id}: giá sai`);
if (site.orderingOpen && !site.bctApprovalUrl) warns.push('Đang mở nhận đơn nhưng chưa có đường dẫn xác nhận của Bộ Công Thương (bctApprovalUrl).');

console.log(`${skills.length} skill, ${categories.length} ngành. Lỗi: ${errors.length}. Cảnh báo: ${warns.length}.`);
errors.slice(0, 40).forEach((e) => console.error('LỖI ', e));
warns.slice(0, 40).forEach((w) => console.warn('XEM ', w));
process.exit(errors.length ? 1 : 0);
