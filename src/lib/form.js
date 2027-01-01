// Gửi form về /api/* và hiện kết quả ngay trong form.
export const okEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
export const okPhone = (s) => s.replace(/\D/g, '').length >= 9;

export async function post(url, data) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  } catch {
    throw new Error('Không kết nối được. Kiểm tra mạng rồi thử lại.');
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || 'Chưa gửi được. Thử lại sau ít phút.');
  return out;
}

export function say(el, text, ok = false) {
  el.textContent = text;
  el.className = `form-msg ${ok ? 'ok' : 'error'}`;
}

// Báo lỗi và đưa con trỏ về ô cần sửa.
export function fail(el, text, input) {
  say(el, text);
  if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); input.addEventListener('input', () => input.removeAttribute('aria-invalid'), { once: true }); }
}
