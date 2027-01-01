// Tạo file .zip không nén, đủ để app Claude nhận skill: <tên-skill>/SKILL.md
const TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

export function zipOne(path, text, now = new Date()) {
  const enc = new TextEncoder();
  const name = enc.encode(path);
  const data = enc.encode(text);
  const crc = crc32(data);
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  // Phần mô tả chung của mục: phiên bản, cờ UTF-8, không nén, giờ, ngày, crc, hai cỡ, độ dài tên, phần thêm.
  const meta = (v, at) => {
    v.setUint16(at, 20, true); v.setUint16(at + 2, 0x0800, true); v.setUint16(at + 4, 0, true);
    v.setUint16(at + 6, time, true); v.setUint16(at + 8, date, true); v.setUint32(at + 10, crc, true);
    v.setUint32(at + 14, data.length, true); v.setUint32(at + 18, data.length, true);
    v.setUint16(at + 22, name.length, true);
  };
  const local = new DataView(new ArrayBuffer(30));
  local.setUint32(0, 0x04034b50, true); meta(local, 4);
  const central = new DataView(new ArrayBuffer(46));
  central.setUint32(0, 0x02014b50, true); central.setUint16(4, 20, true); meta(central, 6);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true);
  end.setUint32(12, 46 + name.length, true); end.setUint32(16, 30 + name.length + data.length, true);
  return new Blob([local.buffer, name, data, central.buffer, name, end.buffer], { type: 'application/zip' });
}
