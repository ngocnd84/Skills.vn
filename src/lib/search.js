// Tìm kiếm trong thư viện. Dùng chung cho trang web và bài kiểm tra.
// Gõ có dấu thì khớp đúng dấu ("thuế" không ra "thuê"); gõ không dấu thì khớp mọi dấu.
export const fold = (s) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// "hoá đơn" và "hóa đơn", "thuỷ" và "thủy" là một: đưa dấu về cùng một chỗ.
const TONE = { óa: 'oá', òa: 'oà', ỏa: 'oả', õa: 'oã', ọa: 'oạ', óe: 'oé', òe: 'oè', ỏe: 'oẻ', õe: 'oẽ', ọe: 'oẹ', úy: 'uý', ùy: 'uỳ', ủy: 'uỷ', ũy: 'uỹ', ụy: 'uỵ' };
const lower = (s) => s.toLowerCase().normalize('NFC').replace(/[óòỏõọ][ae]|[úùủũụ]y/g, (m) => TONE[m]);
const words = (s) => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Cách viết tắt hay gặp.
const ALIAS = {
  bds: 'bất động sản', tmdt: 'thương mại điện tử', hd: 'hợp đồng', hđ: 'hợp đồng', hdld: 'hợp đồng lao động',
  hkd: 'hộ kinh doanh', bhxh: 'bảo hiểm xã hội', tncn: 'thu nhập cá nhân', gtgt: 'giá trị gia tăng',
  cv: 'hồ sơ xin việc', fb: 'facebook', ig: 'instagram', ytb: 'youtube', ks: 'khách sạn', cskh: 'chăm sóc khách',
};

export function makeDoc(text) {
  return { exact: ` ${words(lower(text)).join(' ')} `, plain: ` ${words(fold(text)).join(' ')} ` };
}

// Từ ngắn (tối đa 2 chữ cái) phải khớp cả từ, để "xe" không ra "xem".
const hasWord = (hay, w) => hay.includes(w.length <= 2 ? ` ${w} ` : ` ${w}`);

function match(docs, list, key) {
  // Hai từ liền nhau thường là một từ ghép ("hợp đồng"): ưu tiên mục có đúng cụm đó.
  if (list.length === 2) {
    const hit = docs.filter((d) => d.doc[key].includes(` ${list.join(' ')}`));
    if (hit.length) return hit;
  }
  const alias = list.map((w) => ALIAS[fold(w)] && ` ${words(fold(ALIAS[fold(w)])).join(' ')} `);
  return docs.filter((d) => list.every((w, i) => hasWord(d.doc[key], w) || (alias[i] && d.doc.plain.includes(alias[i]))));
}

// Trả về danh sách mục khớp, giữ nguyên thứ tự trong thư viện.
export function search(docs, query) {
  const raw = words(lower(query));
  if (!raw.length) return docs;
  const plain = raw.map(fold);
  if (plain.every((w, i) => w === raw[i])) return match(docs, plain, 'plain');
  // Gõ có dấu mà ra quá ít, có thể khách gõ sai dấu: thử lại không dấu.
  const hit = match(docs, raw, 'exact');
  return hit.length >= 3 ? hit : (match(docs, plain, 'plain').length > hit.length ? match(docs, plain, 'plain') : hit);
}
