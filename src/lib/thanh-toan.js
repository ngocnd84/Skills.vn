// Trang thanh toán: hiện đơn, tự hỏi lại máy chủ cho tới khi nhận đủ tiền.
const params = new URLSearchParams(location.search);
const code = params.get('ma') || '';
const key = params.get('k') || '';
const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
const started = Date.now();
let shown = false;
let paidAt = 0;
let timer;

function status(text, paid = false) {
  if ($('pay-status').textContent !== text) $('pay-status').textContent = text;
  $('pay-status').classList.toggle('paid', paid);
}

function paint(o) {
  shown = true;
  $('pay-loading').hidden = true;
  $('pay').hidden = false;
  $('pay-order').textContent = o.code;
  $('pay-product').textContent = o.productName;
  const paid = o.status === 'paid';
  $('pay-qr-box').hidden = paid;
  $('pay-bank-box').hidden = paid;
  $('pay-guide').hidden = paid;
  $('pay').classList.toggle('pay-done', paid);
  if (paid) {
    $('pay-title').textContent = 'Đã nhận thanh toán';
    $('pay-amount-label').textContent = 'Đã nhận';
    $('pay-amount').textContent = fmt(o.paidAmount || o.amount);
    paidAt ||= Date.now();
    paintFiles(o);
    return;
  }
  if ($('pay-qr').getAttribute('src') !== o.qrUrl) $('pay-qr').src = o.qrUrl;
  $('pay-amount-label').textContent = o.paidAmount ? 'Còn thiếu' : 'Số tiền';
  $('pay-amount').textContent = fmt(o.due);
  $('pay-code').textContent = o.code;
  $('copy-code').dataset.copy = o.code;
  $('pay-bank').textContent = o.bank.name;
  $('pay-acc').textContent = o.bank.account;
  $('copy-acc').dataset.copy = o.bank.account;
  $('pay-owner').textContent = o.bank.owner;
  status(o.paidAmount
    ? `Đã nhận ${fmt(o.paidAmount)}, còn thiếu ${fmt(o.due)}. Quét lại mã QR mới để chuyển phần còn thiếu.`
    : 'Đang chờ chuyển khoản. Trang tự cập nhật khi nhận được tiền.');
}

const size = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1).replace('.', ',')} MB`);

function paintFiles(o) {
  const files = o.files || [];
  const list = $('pay-files');
  $('pay-files-box').hidden = !files.length;
  // Chỉ vẽ lại khi danh sách đổi, để không mất con trỏ bàn phím giữa chừng.
  const sign = files.map((f) => f.url).join();
  if (list.dataset.sign !== sign) {
    list.dataset.sign = sign;
    list.replaceChildren(...files.map((f) => {
      const a = Object.assign(document.createElement('a'), { className: 'btn btn-primary', href: f.url, textContent: `Tải ${f.name}` });
      const li = document.createElement('li');
      li.append(a, Object.assign(document.createElement('span'), { className: 'muted', textContent: size(f.size) }));
      return li;
    }));
  }
  const late = `gửi tới ${o.emailMasked} trong giờ làm việc, thường trong 30 phút`;
  const sent = `Chưa thấy email thì bạn kiểm tra thư rác trước nhé.`;
  let text;
  if (o.expired) text = 'Gói Pro này đã hết thời hạn nhận bản mới. Bạn vẫn dùng tiếp các bản đã tải.';
  else if (files.length) text = o.mail === 'xong' ? `Cảm ơn bạn. Bạn tải file ngay bên dưới. Link tải cũng đã gửi tới ${o.emailMasked}.` : 'Cảm ơn bạn. Bạn tải file ngay bên dưới.';
  else if (o.mail === 'xong') text = `Cảm ơn bạn. Link tải và hướng dẫn cài đã gửi tới ${o.emailMasked}. ${sent}`;
  else text = `Cảm ơn bạn. Skill và hướng dẫn cài sẽ được ${late}. ${sent}`;
  status(text, true);
}

async function load() {
  clearTimeout(timer);
  let again = true;
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(code)}${key ? `?k=${encodeURIComponent(key)}` : ''}`, { cache: 'no-store' });
    if (res.ok) {
      const o = await res.json();
      paint(o);
      // Trả tiền xong vẫn hỏi thêm 2 phút, để báo cho khách biết email đã đi.
      again = o.status !== 'paid' || (o.mail === 'cho' && Date.now() - paidAt < 120000);
    } else if (!shown && res.status < 500) {
      $('pay-loading').hidden = true;
      $('pay-error').hidden = false;
      again = false;
    } else {
      throw new Error(String(res.status));
    }
  } catch {
    // Mất mạng thoáng qua thì vẫn thử lại, không bỏ cuộc.
    if (shown) status('Đang mất kết nối, trang sẽ tự thử lại. Nếu bạn đã chuyển khoản thì đơn vẫn được ghi nhận.');
    else $('pay-loading').textContent = 'Chưa mở được đơn hàng, đang thử lại…';
  }
  // 10 phút đầu hỏi mỗi 4 giây, sau đó thưa dần.
  if (again && !document.hidden) timer = setTimeout(load, Date.now() - started < 600000 ? 4000 : 20000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('pay-error').hidden && !$('pay').classList.contains('pay-done')) load(); });
load();
