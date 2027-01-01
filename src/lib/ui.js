// Hành vi chung của mọi trang: menu, lưu yêu thích, chép, tải skill.
import { zipOne } from './zip.js';

const toastEl = document.getElementById('toast');
let toastTimer;
const toast = (msg) => {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toastEl.hidden = true), 2600);
};

const toggle = document.querySelector('.menu-toggle');
const nav = document.querySelector('.nav');
const setMenu = (open) => {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', String(open));
};
toggle?.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav?.classList.contains('open')) { setMenu(false); toggle.focus(); }
});

// Yêu thích: lưu trên trình duyệt của người dùng.
const FAV = 'skillsvn:fav';
const readFav = () => { try { return JSON.parse(localStorage.getItem(FAV) || '[]'); } catch { return []; } };
const writeFav = (list) => { try { localStorage.setItem(FAV, JSON.stringify(list)); } catch {} };
const paintFav = () => {
  const fav = new Set(readFav());
  document.querySelectorAll('[data-fav]').forEach((b) => {
    const on = fav.has(b.dataset.fav);
    b.setAttribute('aria-pressed', String(on));
    const long = b.dataset.favLong !== undefined;
    b.textContent = on ? (long ? '♥ Đã lưu' : '♥') : (long ? '♡ Lưu để dùng sau' : '♡');
  });
};
paintFav();
document.addEventListener('cards-added', paintFav);

async function copy(text, msg) {
  try {
    // Safari chỉ cho chép ngay trong lúc bấm, nên khi nội dung còn đang tải thì đưa vào dạng hứa hẹn.
    if (typeof text !== 'string' && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': text.then((t) => new Blob([t], { type: 'text/plain' })) })]);
    } else {
      await navigator.clipboard.writeText(await text);
    }
    toast(msg);
  } catch {
    toast('Chưa chép được. Mở trang skill rồi bôi đen để chép.');
  }
}

const prompts = {};
const promptOf = (slug, cat) => (prompts[cat] ??= fetch(`/data/prompt/${cat}.json`)
  .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
  .catch((e) => { delete prompts[cat]; throw e; })).then((all) => all[slug]);

const save = (blob, name) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const textById = (id) => document.getElementById(id)?.textContent ?? '';

document.addEventListener('click', (e) => {
  const on = (sel) => e.target.closest(sel);
  let b;
  if ((b = on('[data-fav]'))) {
    const list = readFav();
    const id = b.dataset.fav;
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    writeFav(next);
    paintFav();
    document.dispatchEvent(new CustomEvent('fav-change'));
    toast(next.includes(id) ? 'Đã lưu trên trình duyệt này' : 'Đã bỏ lưu');
  } else if ((b = on('[data-zip]'))) {
    const name = b.dataset.zip;
    save(zipOne(`${name}/SKILL.md`, textById('md-src')), `${name}.zip`);
    toast('Đã tải file cài .zip');
  } else if ((b = on('[data-download]'))) {
    save(new Blob([textById('md-src')], { type: 'text/markdown' }), b.dataset.download);
    toast('Đã tải SKILL.md');
  } else if ((b = on('[data-install]'))) {
    const dir = `~/.claude/skills/${b.dataset.install}`;
    copy(`mkdir -p ${dir} && cat > ${dir}/SKILL.md <<'HET_SKILL'\n${textById('md-src').trimEnd()}\nHET_SKILL\n`, 'Đã chép lệnh cài, dán vào Terminal');
  } else if ((b = on('[data-prompt]'))) {
    copy(promptOf(b.dataset.prompt, b.dataset.promptCat), 'Đã chép prompt');
  } else if ((b = on('[data-copy], [data-copy-from]'))) {
    copy(b.dataset.copy || textById(b.dataset.copyFrom), b.dataset.copyMsg || 'Đã chép');
  }
});
