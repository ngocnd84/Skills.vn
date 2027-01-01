// Trang thanh toán: hiện đơn, tự hỏi lại máy chủ cho tới khi nhận đủ tiền.
const code = new URLSearchParams(location.search).get('ma') || '';
const $ = (id) => document.getElementById(id);
const fmt = (n) => new Intl.NumberFormat('vi-VN').format(n) + 'đ';
const started = Date.now();
let shown = false;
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
    status(`Cảm ơn bạn. Skill và hướng dẫn cài sẽ được gửi tới ${o.emailMasked} trong giờ làm việc, thường trong 30 phút. Chưa thấy thì bạn kiểm tra thư rác trước nhé.`, true);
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

async function load() {
  clearTimeout(timer);
  let again = true;
  try {
    const res = await fetch(`/api/orders/${encodeURIComponent(code)}`);
    if (res.ok) {
      const o = await res.json();
      paint(o);
      again = o.status !== 'paid';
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
