// Nội dung email giao hàng. Không có ảnh, không có mã theo dõi.
import site from '../src/data/site.json' with { type: 'json' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
export const fileSize = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`);

export function emailDonHang({ code, name, product, amount, files, link }) {
  const guide = `${site.url}/huong-dan`;
  const refund = `${site.url}/chinh-sach-hoan-tien-cham-dut-dich-vu`;
  const help = `Cần giúp, bạn trả lời email này hoặc gọi ${site.hotline} (${site.workingHours}).`;
  const text = [
    `Chào ${name},`,
    '',
    `skills.vn đã nhận ${vnd(amount)} cho đơn ${code}: ${product}.`,
    '',
    'Tải file tại đây:',
    link,
    '',
    ...files.map((f) => `- ${f.name} (${fileSize(f.size)})`),
    '',
    'Link này dành riêng cho bạn, dùng lại được khi cần tải lần nữa. Bạn đừng chuyển cho người khác.',
    '',
    `Hướng dẫn cài: ${guide}`,
    `Không cài được thì xem điều kiện hoàn tiền: ${refund}`,
    help,
    '',
    site.company,
    `MST ${site.taxCode}. ${site.address}`,
  ].join('\n');
  const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#f5f6f5;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#0b120e;font-size:16px;line-height:1.55">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e3e6e4;border-radius:14px;padding:28px">
<p style="margin:0 0 18px;font-size:20px;font-weight:bold">skills<span style="color:#00a67a">.vn</span></p>
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">Skill của bạn đã sẵn sàng</h1>
<p style="margin:0 0 16px">Chào ${esc(name)}, chúng tôi đã nhận ${vnd(amount)} cho đơn <b>${esc(code)}</b>: ${esc(product)}.</p>
<p style="margin:0 0 18px"><a href="${esc(link)}" style="display:inline-block;background:#04785a;color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 24px;border-radius:999px">Tải file</a></p>
<ul style="margin:0 0 18px;padding-left:20px">${files.map((f) => `<li>${esc(f.name)} <span style="color:#5d6661">(${fileSize(f.size)})</span></li>`).join('')}</ul>
<p style="margin:0 0 16px">Link này dành riêng cho bạn, dùng lại được khi cần tải lần nữa. Bạn đừng chuyển cho người khác.</p>
<p style="margin:0 0 16px"><a href="${guide}" style="color:#04785a">Xem hướng dẫn cài</a>. Không cài được thì xem <a href="${refund}" style="color:#04785a">điều kiện hoàn tiền</a>.</p>
<p style="margin:0 0 16px">${esc(help)}</p>
<p style="margin:0;color:#5d6661;font-size:13px">Nút không bấm được thì chép địa chỉ này vào trình duyệt:<br><span style="word-break:break-all">${esc(link)}</span></p>
<hr style="border:0;border-top:1px solid #e3e6e4;margin:20px 0">
<p style="margin:0;color:#5d6661;font-size:13px">${esc(site.company)}<br>MST ${esc(site.taxCode)}. ${esc(site.address)}</p>
</div></body></html>`;
  return { subject: `File skill của bạn, đơn ${code}`, text, html };
}
