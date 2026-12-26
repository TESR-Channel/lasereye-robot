// อ่านไฟล์ที่เจ้าของเลือก ให้เป็นข้อความทีละส่วน [{ page, text }]
export function decode(buf) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf).replace(/^\ufeff/, ''); }
  catch {
    const b = new Uint8Array(buf);
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buf).replace(/^\ufeff/, '');
    return new TextDecoder('windows-874').decode(buf); // Excel ไทยรุ่นเก่า
  }
}

export function parseCSV(text) {
  const head = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim().replace(/\s+/g, ' '))).filter(r => r.some(Boolean));
}

/** หนึ่งแถว = หนึ่งบรรทัด "หัวคอลัมน์: ค่า" จะได้ค้นเจอทั้งแถวพร้อมความหมาย */
export function csvParts(text) {
  const [head = [], ...rows] = parseCSV(text);
  const lines = rows.map(r => r.map((c, i) => c && `${head[i] || `คอลัมน์ ${i + 1}`}: ${c}`).filter(Boolean).join(' | '));
  const parts = [];
  for (let i = 0; i < lines.length; i += 100) parts.push({ page: i + 2, text: lines.slice(i, i + 100).join('\n') });
  return parts;
}

// PDF ไทยบางไฟล์ดึงข้อความออกมาเป็นตัวเพี้ยน หน้าแบบนั้นให้ AI อ่านจากภาพแทน
export function looksBroken(text) {
  const t = text.replace(/\s/g, '');
  if (t.length < 25) return true;
  const odd = (t.match(/[\ufffd\ue000-\uf8ff\u0080-\u009f]/g) || []).length;
  const loose = (text.match(/(^|\s)[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g) || []).length; // สระลอย
  const thai = (t.match(/[ก-๎]/g) || []).length, tones = (t.match(/[่-๋]/g) || []).length;
  if (thai > 60 && tones / thai < .02) return true; // วรรณยุกต์หาย ปกติมีราว 7%
  return odd / t.length > .01 || loose / t.length > .02;
}

export async function pdfParts(buf, { ocr, onPage, scan }) {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
  const task = pdf.getDocument({ data: buf });
  const doc = await task.promise;
  const parts = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const items = (await page.getTextContent()).items;
      let text = items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('').normalize('NFC').replace(/ํ([่-๋]?)า/g, '$1ำ');
      const byAI = scan || looksBroken(text);
      onPage(n, doc.numPages, byAI);
      if (byAI) {
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(3, 1600 / Math.max(base.width, base.height)) });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width; canvas.height = viewport.height;
        await page.render({ canvas, viewport }).promise;
        text = await ocr(canvas.toDataURL('image/jpeg', .85).split(',')[1]);
        canvas.width = 0;
      }
      if (text.trim()) parts.push({ page: n, text });
      page.cleanup();
    }
  } finally { await task.destroy(); }
  return parts;
}

/** แบ่งเป็นรอบส่งละไม่เกิน limit ตัวอักษร */
export function batches(parts, limit = 60000) {
  const out = [];
  let cur = [], size = 0;
  for (const p of parts) for (let i = 0; i < p.text.length; i += limit) {
    const text = p.text.slice(i, i + limit);
    if (size + text.length > limit && cur.length) { out.push(cur); cur = []; size = 0; }
    cur.push({ page: p.page, text }); size += text.length;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** ย่อรูปและพลิกให้ตั้งตรงก่อนส่งให้ AI อ่าน คืน JPEG แบบ base64 */
export async function imageData(file) {
  let img;
  try { img = await createImageBitmap(file); } catch { throw new Error('เปิดรูปนี้ไม่ได้ ลองบันทึกเป็น JPG'); }
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * k)); canvas.height = Math.max(1, Math.round(img.height * k));
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height); g.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', .88).split(',')[1];
}
