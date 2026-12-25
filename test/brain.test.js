import test from 'node:test';
import assert from 'node:assert/strict';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } };
const { think } = await import('../src/brain.js');
const say = async t => think(t);
test('จำชื่อ', async () => {
  assert.match((await say('ฉันชื่ออะไร')).say, /ยังไม่รู้/);
  await say('ผมชื่อสมชายครับ');
  assert.match((await say('ผมชื่ออะไร')).say, /สมชาย/);
  assert.match((await say('ชื่อเธออะไร')).say, /ตาโต/);
  assert.match((await say('คุณชื่ออะไร')).say, /ตาโต/);
  assert.match((await say('ผมชื่ออะไร')).say, /สมชาย/);
});
test('คิดเลข', async () => {
  assert.match((await say('12 คูณ 3 เท่ากับเท่าไหร่')).say, /36/);
  assert.match((await say('1,000 + 5')).say, /1005/);
  assert.match((await say('5 หาร 0')).say, /ศูนย์/);
});
test('อารมณ์', async () => {
  assert.equal((await say('ทำหน้าโกรธหน่อย')).mood, 'angry');
  assert.equal((await say('ไม่รักตาโตแล้ว')).mood, 'sad');
  assert.equal((await say('รักนะ')).mood, 'love');
  assert.equal((await say('ไปนอนได้แล้ว')).sleep, true);
});
test('ตอบเสมอ', async () => { assert.ok((await say('ควอนตัม')).say); });
