// Chín văn bản công bố bắt buộc (Điều 5-16 NĐ 248/2026/NĐ-CP, Điều 4 và Điều 12 Luật TMĐT 2025).
export const POLICY_LINKS = [
  { href: '/chinh-sach-bao-mat', label: 'Chính sách bảo mật' },
  { href: '/quyen-va-nghia-vu-cua-cac-ben', label: 'Quyền và nghĩa vụ của các bên' },
  { href: '/co-che-giai-quyet-khieu-nai', label: 'Giải quyết khiếu nại' },
  { href: '/chinh-sach-gia', label: 'Chính sách giá' },
  { href: '/chinh-sach-thanh-toan', label: 'Chính sách thanh toán' },
  { href: '/dieu-kien-cung-cap-dich-vu', label: 'Điều kiện cung cấp sản phẩm' },
  { href: '/chinh-sach-hoan-tien-cham-dut-dich-vu', label: 'Giao nhận, hoàn tiền, chấm dứt' },
  { href: '/ho-tro-truc-tuyen', label: 'Hỗ trợ trực tuyến' },
  { href: '/dieu-khoan', label: 'Điều khoản sử dụng' },
];

// Chỉ hiện logo Bộ Công Thương khi đường dẫn trỏ về cổng online.gov.vn.
export function officialBctUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'online.gov.vn' || u.hostname.endsWith('.online.gov.vn')) ? u.href : '';
  } catch { return ''; }
}
