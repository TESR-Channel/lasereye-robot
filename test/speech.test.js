import test from 'node:test';
import assert from 'node:assert/strict';
const said = [];
let script = [];
globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
globalThis.speechSynthesis = {
  speaking: false, pending: false, getVoices: () => [{ lang: 'th-TH', name: 'Google ไทย' }], cancel() {}, resume() {},
  speak(u) {
    const act = script.shift() || 'ok';
    if (act === 'dead') return; // เบราว์เซอร์เงียบหาย ไม่มีเหตุการณ์ใดๆ
    setTimeout(() => { u.onstart?.(); said.push(u.text); setTimeout(() => u.onend?.(), 5); }, 5);
  },
};
const { speak } = await import('../src/speech.js');
const mouth = () => ({ length: 0, start() {}, sync() {}, finish() {}, follow() {} });

test('คุยหลายรอบ เสียงหายบางครั้งต้องลองใหม่เอง', async () => {
  script = ['ok', 'dead', 'ok', 'ok', 'dead', 'ok'];
  for (const t of ['หนึ่ง', 'สอง', 'สาม', 'สี่']) assert.equal(await speak(t, mouth(), 40), 'ok');
  assert.deepEqual(said, ['หนึ่ง', 'สอง', 'สาม', 'สี่']);
});
test('ลองแล้วยังเงียบ ต้องบอกว่าไม่มีเสียง', async () => {
  script = ['dead', 'dead'];
  assert.equal(await speak('เงียบ', mouth(), 30), 'silent');
});
test('ข้อความยาวแบ่งเป็นท่อนโดยไม่ตกหล่น', async () => {
  said.length = 0; script = [];
  const long = 'หุ่นยนต์พูดได้ยาวมาก '.repeat(20).trim();
  assert.equal(await speak(long, mouth(), 40), 'ok');
  assert.ok(said.length > 2); assert.equal(said.join(''), long);
});
test('เสียงจากเซิร์ฟเวอร์ใช้ไม่ได้ ต้องกลับมาใช้เสียงในเครื่องและไม่ถามซ้ำทุกประโยค', async () => {
  const { useVoice, voiceSource } = await import('../src/speech.js');
  let asked = 0; said.length = 0; script = [];
  useVoice(async () => { asked++; throw Object.assign(new Error('x'), { code: 'voice' }); });
  assert.equal(await speak('หนึ่ง', mouth(), 40), 'ok'); assert.equal(await speak('สอง', mouth(), 40), 'ok');
  assert.equal(asked, 1); assert.deepEqual(said, ['หนึ่ง', 'สอง']); assert.equal(voiceSource(), 'device');
  useVoice(null);
});
test('แบ่งคำตอบเป็นท่อน: ท่อนแรกสั้น และต่อกลับได้ข้อความเดิม', async () => {
  const { chunks } = await import('../src/speech.js');
  const long = 'เขาใหญ่วันนี้อากาศเย็น ราวสิบแปดถึงยี่สิบสององศาครับ ฝนไม่น่ามี แต่ตัวเลขนี้เป็นพยากรณ์ ของจริงอาจหนาวกว่านี้ ถ้าจะไปเที่ยว พกเสื้อกันหนาวไปด้วยนะครับ';
  const parts = chunks(long);
  assert.equal(parts.map(p => p[0]).join(''), long);
  assert.ok(parts.length > 1 && parts[0][0].length <= 42);
  parts.forEach(([p, at]) => assert.equal(long.slice(at, at + p.length), p));
  assert.deepEqual(chunks('สวัสดีครับ'), [['สวัสดีครับ', 0]]); assert.deepEqual(chunks(''), []);
});
