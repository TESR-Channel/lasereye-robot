// ข้อความ -> คำสั่งอ่านออกเสียงของ Azure แยกไว้เพื่อทดสอบใน Node ได้
export const MAX = 2000;
// แอปเล่นให้ช้าลงเพื่อให้เสียงใหญ่ จึงให้อ่านเร็วขึ้นชดเชย [ระดับเสียง, ความเร็ว] ทุ้มน้อย ปกติ มาก
const TONE = [['+0%', '+6%'], ['-6%', '+12%'], ['-10%', '+18%']];
const escape = t => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function ssml(text, deep = 1) {
  const read = String(text).toWellFormed().replace(/TESR/gi, ' ที อี เอส อาร์ ');
  const [pitch, rate] = TONE[deep] ?? TONE[1];
  return `<speak version="1.0" xml:lang="th-TH"><voice name="th-TH-NiwatNeural"><prosody pitch="${pitch}" rate="${rate}">${escape(read)}</prosody></voice></speak>`;
}
