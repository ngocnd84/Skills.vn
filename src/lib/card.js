// Thẻ skill. Trang dựng sẵn và kết quả tìm kiếm trên trình duyệt dùng chung một mẫu này.
const MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => MAP[c]);

export function cardHtml(s, heading = 'h3') {
  const href = `/skill/${esc(s.slug)}`;
  return `<li class="card" data-slug="${esc(s.slug)}">
<div class="card-head"><span class="emoji" aria-hidden="true">${esc(s.emoji)}</span><div><${heading}><a href="${href}">${esc(s.name)}</a></${heading}><p class="card-sub">${esc(s.category)} · ${esc(s.subcategory)}</p></div></div>
<p class="desc">${esc(s.description)}</p>
<ul class="tags">${s.tags.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
<div class="card-actions"><button type="button" class="btn btn-ghost btn-sm" data-prompt="${esc(s.slug)}" data-prompt-cat="${esc(s.categorySlug)}">Chép prompt</button><a class="btn btn-ghost btn-sm" href="${href}#cai-dat">Cài skill</a><button type="button" class="fav" data-fav="${esc(s.slug)}" aria-pressed="false" aria-label="Lưu ${esc(s.name)} vào yêu thích">♡</button></div>
</li>`;
}
