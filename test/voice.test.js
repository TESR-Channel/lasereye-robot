import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as ort from '../node_modules/onnxruntime-web/dist/ort.wasm.min.mjs';
import { createVoice, phrases, RATE } from '../src/voice/index.js';

const engine = new URL('../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.', import.meta.url).href;
ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
ort.env.wasm.wasmPaths = { mjs: `${engine}mjs` };
ort.env.wasm.wasmBinary = readFileSync(new URL(`${engine}wasm`));
const voice = createVoice(ort, async name => new Uint8Array(readFileSync(new URL(`../public/voice/${name}`, import.meta.url))).buffer);

test('แบ่งประโยคเป็นท่อนโดยไม่ตัดกลางคำและไม่ทิ้งข้อความ', () => {
  const text = 'ห้องประชุมอยู่ชั้นสอง เดินตรงไปแล้วเลี้ยวซ้าย ถ้าหลงทางให้ถามเจ้าหน้าที่ที่เคาน์เตอร์ด้านหน้าได้ครับ';
  const parts = phrases(text, 50);
  assert.ok(parts.length > 1);
  assert.equal(parts.join(' '), text);
  assert.deepEqual(phrases('**ราคา** 1.50 บาท!\n- '), ['ราคา 1.50 บาท']);
});

test('พูดไทยได้จริงโดยไม่ใช้เน็ต', async () => {
  const wave = await voice.speak('สวัสดีครับ ผมเลเซอร์อาย');
  const seconds = wave.length / RATE, loud = Math.max(...wave.map(Math.abs));
  assert.ok(seconds > 1 && seconds < 5, `${seconds}`);
  assert.ok(loud > .1 && loud <= 1.2, `${loud}`);
});

test('อ่านตัวเลข คำอังกฤษ และชื่อที่ไม่มีในพจนานุกรม', async () => {
  assert.match(await voice.sounds('28 องศา'), /^jiː↘\.sip↓ pɛːt↓/);
  assert.match(await voice.sounds('TESR'), /tʰiː→.*ʔiː→.*ʔeːs.*ʔaː→/);
  assert.match(await voice.sounds('hello ครับ'), /^həlˈO kʰrap↑$/);
  assert.ok((await voice.sounds('คุณปัณฑารีย์')).length > 8);
  await assert.rejects(voice.speak('...'), /nothing/);
});
