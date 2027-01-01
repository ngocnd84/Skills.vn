// Ô tìm kiếm và bộ lọc của trang Thư viện. Trang chỉ dựng sẵn 24 thẻ đầu, phần còn lại lấy từ /data/thu-vien.json.
import { cardHtml } from './card.js';
import { makeDoc, search } from './search.js';

export const PAGE = 24;
const num = (n) => new Intl.NumberFormat('vi-VN').format(n);

export function expand({ c, s }) {
  return s.map(([slug, name, ci, subcategory, description, tags]) => {
    const [categorySlug, category, emoji] = c[ci];
    return { slug, name, categorySlug, category, emoji, subcategory, description, tags, doc: makeDoc([name, description, category, subcategory, ...tags].join(' , ')) };
  });
}

export function initLibrary() {
  const $ = (id) => document.getElementById(id);
  const [form, q, cat, favBtn, clear, count, list, empty, more] = ['lib-form', 'lib-q', 'lib-cat', 'lib-fav', 'lib-clear', 'lib-count', 'lib-list', 'lib-empty', 'lib-more'].map($);
  const params = new URLSearchParams(location.search);
  const state = { q: params.get('q') || '', cat: params.get('nganh') || '', fav: params.has('luu'), limit: PAGE };
  const readFav = () => { try { return JSON.parse(localStorage.getItem('skillsvn:fav') || '[]'); } catch { return []; } };

  let loading;
  const load = () => (loading ??= fetch('/data/thu-vien.json')
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then(expand)
    .catch((e) => { loading = undefined; throw e; }));

  let turn = 0;
  let shownKey = '|||24';
  async function render() {
    const mine = ++turn;
    const active = Boolean(state.q.trim() || state.cat || state.fav);
    clear.hidden = !active;
    favBtn.setAttribute('aria-pressed', String(state.fav));
    cat.value = state.cat;
    const key = [state.q.trim(), state.cat, state.fav ? readFav().join() : '', state.limit].join('|');
    if (key === shownKey) return;
    count.textContent = 'Đang tìm…';
    list.setAttribute('aria-busy', 'true');
    let all;
    try { all = await load(); } catch {
      if (mine !== turn) return;
      count.textContent = 'Chưa tải được thư viện. Kiểm tra mạng rồi thử lại.';
      list.removeAttribute('aria-busy');
      return;
    }
    if (mine !== turn) return;
    shownKey = key;
    const fav = state.fav ? new Set(readFav()) : null;
    const pool = all.filter((s) => (!state.cat || s.categorySlug === state.cat) && (!fav || fav.has(s.slug)));
    const found = search(pool, state.q);
    list.removeAttribute('aria-busy');
    list.innerHTML = found.slice(0, state.limit).map((s) => cardHtml(s, 'h2')).join('');
    count.textContent = `${num(found.length)} skill`;
    more.hidden = found.length <= state.limit;
    empty.hidden = found.length > 0;
    if (!found.length) {
      empty.innerHTML = state.fav && !state.q && !state.cat
        ? 'Bạn chưa lưu skill nào. Bấm ♡ trên thẻ skill để lưu vào trình duyệt này.'
        : 'Chưa có skill khớp. Thử từ ngắn hơn, bỏ lọc ngành, hoặc <a href="#gop-skill">gửi yêu cầu skill</a>.';
    }
    document.dispatchEvent(new CustomEvent('cards-added'));
  }
  function syncUrl() {
    const p = new URLSearchParams();
    if (state.q.trim()) p.set('q', state.q.trim());
    if (state.cat) p.set('nganh', state.cat);
    if (state.fav) p.set('luu', '1');
    history.replaceState(null, '', p.size ? `?${p}` : location.pathname);
  }
  const set = (patch) => { Object.assign(state, { limit: PAGE }, patch); render(); syncUrl(); };

  let timer;
  q.value = state.q;
  q.addEventListener('focus', () => load().catch(() => {}), { once: true });
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => set({ q: q.value }), 120); });
  form.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); set({ q: q.value }); q.blur(); });
  cat.addEventListener('change', () => set({ cat: cat.value }));
  favBtn.addEventListener('click', () => set({ fav: !state.fav }));
  clear.addEventListener('click', () => { q.value = ''; set({ q: '', cat: '', fav: false }); q.focus(); });
  more.addEventListener('click', () => { state.limit += PAGE; render(); });
  document.addEventListener('fav-change', () => { if (state.fav) render(); });
  render();
}
