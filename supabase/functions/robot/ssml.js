// ข้อความ -> คำสั่งอ่านออกเสียงของ Azure แยกไว้เพื่อทดสอบใน Node ได้
export const MAX = 2000;
const PITCH = ['+0%', '-8%', '-15%']; // ทุ้มน้อย ปกติ มาก
const escape = t => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export function ssml(text, deep = 1) {
  const read = String(text).toWellFormed().replace(/TESR/gi, ' ที อี เอส อาร์ ');
  return `<speak version="1.0" xml:lang="th-TH"><voice name="th-TH-NiwatNeural"><prosody pitch="${PITCH[deep] ?? PITCH[1]}" rate="+5%">${escape(read)}</prosody></voice></speak>`;
}
