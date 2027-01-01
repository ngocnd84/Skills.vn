// Dựng phần đầu (frontmatter) của SKILL.md theo đúng chuẩn Agent Skills để file nào cũng cài được:
//  - name: chữ thường, số, gạch nối; tối đa 64 ký tự; không chứa "claude", "anthropic"
//  - description: bọc trong ngoặc kép (dấu hai chấm không làm hỏng YAML), tối đa 1024 ký tự, có nói khi nào dùng
// Dữ liệu gốc trong skills.json giữ nguyên, nên việc thêm skill mới mỗi ngày không cần để ý các giới hạn này.
const RESERVED = new Set(['claude', 'anthropic']);

export function toSkillName(slug) {
  const parts = slug.split('-').filter((w) => w && !RESERVED.has(w));
  let name = '';
  for (const w of parts) {
    const next = name ? `${name}-${w}` : w;
    if (next.length > 64) break;
    name = next;
  }
  return name || 'skill';
}

// Hai skill rút gọn trùng tên thì thêm số ở cuối.
export function uniqueSkillNames(slugs) {
  const used = new Set();
  const out = new Map();
  for (const slug of slugs) {
    const base = toSkillName(slug);
    let name = base;
    for (let i = 2; used.has(name); i++) name = `${base.slice(0, 61)}-${i}`.replace(/-+/g, '-');
    used.add(name);
    out.set(slug, name);
  }
  return out;
}

export const sentence = (s) => {
  const t = String(s).trim();
  return /[.!?…:]$/.test(t) ? t : `${t}.`;
};

export function buildSkillMd(skill, name) {
  const body = skill.skillMd.replace(/^---\n[\s\S]*?\n---\n+/, '');
  const when = skill.whenToUse.map((w) => w.trim().replace(/[.;]$/, '')).join('; ');
  const description = `${sentence(skill.description)} Dùng khi: ${when}.`.replace(/[<>]/g, '').slice(0, 1024);
  return `---\nname: ${name}\ndescription: ${JSON.stringify(description)}\n---\n\n${body}\n`;
}
