// Tìm kiếm trong thư viện. Dùng chung cho trang web và bài kiểm tra.
// Gõ có dấu thì khớp đúng dấu ("thuế" không ra "thuê"); gõ không dấu thì khớp mọi dấu.
export const fold = (s) => s.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const lower = (s) => s.toLowerCase().normalize('NFC');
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

function compile(query) {
  const raw = words(lower(query));
  const accented = raw.some((w) => fold(w) !== w);
  const list = accented ? raw : raw.map(fold);
  const key = accented ? 'exact' : 'plain';
  return {
    key, list,
    phrase: list.length > 1 ? ` ${list.join(' ')}` : '',
    variant: list.map((w) => (ALIAS[fold(w)] ? ` ${words(fold(ALIAS[fold(w)])).join(' ')} ` : '')),
  };
}

// Trả về danh sách mục khớp, giữ nguyên thứ tự trong thư viện.
// Có mục chứa nguyên cụm từ thì chỉ lấy các mục đó; không thì lấy mục có đủ mọi từ.
export function search(docs, query) {
  const q = compile(query);
  if (!q.list.length) return docs;
  if (q.phrase) {
    const hit = docs.filter((d) => d.doc[q.key].includes(q.phrase));
    if (hit.length) return hit;
  }
  return docs.filter((d) => q.list.every((w, i) => hasWord(d.doc[q.key], w) || (q.variant[i] && d.doc.plain.includes(q.variant[i]))));
}
