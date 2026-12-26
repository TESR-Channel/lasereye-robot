// ตัดข้อความเป็นท่อน และแปลงเป็นชิ้นตัวอักษรสำหรับค้นหา
export function tokens(text) {
  const out = new Set();
  const clean = text.normalize('NFC').toLowerCase().replace(/ํ([่-๋]?)า/g, '$1ำ').replace(/[๐-๙]/g, d => d.charCodeAt(0) - 0xe50);
  for (const [run] of clean.matchAll(/[\u0e00-\u0e7f]+|[a-z0-9]+/g)) {
    if (/^[a-z0-9]/.test(run)) { out.add(run); continue; }
    if (run.length < 3) { out.add(run); continue; }
    for (let i = 0; i + 3 <= run.length; i++) out.add(run.slice(i, i + 3));
  }
  return [...out];
}

/** ตัดตามบรรทัดก่อน บรรทัดที่ยาวเกินค่อยตัดที่ช่องว่าง */
export function chunk(text, size = 800) {
  const parts = [];
  for (let line of text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').split('\n')) {
    line = line.trim();
    while (line.length > size) {
      let at = line.lastIndexOf(' ', size);
      if (at < size / 2) at = size;
      parts.push(line.slice(0, at)); line = line.slice(at).trim();
    }
    if (line) parts.push(line);
  }
  const out = [];
  let cur = '';
  for (const p of parts) {
    if (cur && cur.length + p.length + 1 > size) { out.push(cur); cur = ''; }
    cur += (cur && '\n') + p;
  }
  if (cur) out.push(cur);
  return out;
}
