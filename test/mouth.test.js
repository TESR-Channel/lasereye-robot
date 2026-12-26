import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTrack, createMouth } from '../src/mouth.js';

test('จำนวนพยางค์ใกล้เคียงคำจริง', () => {
  for (const [t, n] of [['มา', 1], ['สวัสดีครับ', 4], ['หุ่นยนต์', 2], ['วันนี้เป็นยังไงบ้าง', 6], ['ได้ 144 ครับ', 5]]) {
    const got = buildTrack(t).list.length;
    assert.ok(Math.abs(got - n) <= 1, `${t}: ${got} ควรใกล้ ${n}`);
  }
});
test('รูปปากต่างกันตามสระ', () => {
  const s = t => buildTrack(t).list[0];
  assert.ok(s('มา').open > s('ดู').open); assert.ok(s('ดี').wide > s('ดู').wide); assert.ok(s('มา').shut && !s('กา').shut);
});
test('ปากหยุดเมื่อจบ และปรับจังหวะตามสัญญาณคำ', () => {
  let c = 0; const m = createMouth('มา มา มา', () => c);
  assert.equal(m.shape().open, 0); m.start();
  c = .1; assert.ok(m.shape().open > .5);
  c = .8; m.sync(3); c = .9; assert.ok(m.shape().open > .5); // เสียงช้ากว่าที่ประมาณ
});
test('เสียงยาวกว่าที่คิด ปากยังขยับ', () => {
  let c = 0; const m = createMouth('กา กา', () => c); m.start();
  let moved = 0; for (c = 3; c < 5; c += .05) moved += m.shape().open > .4;
  assert.ok(moved > 5);
});
test('ขยับตามคลื่นเสียงจริง เงียบแล้วหุบ', () => {
  let v = .9; const m = createMouth('กา'); m.follow(() => v, () => .5);
  assert.ok(m.shape().open > .7); v = .05; assert.equal(m.shape().open, 0);
});
