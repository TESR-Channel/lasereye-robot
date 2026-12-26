import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { KEYWORDS } from '../src/wake-words.js';

const { createKws, readWave } = createRequire(import.meta.url)('sherpa-onnx');
const at = f => new URL(f, import.meta.url).pathname;
const ears = createKws({
  featConfig: { samplingRate: 16000, featureDim: 80 },
  modelConfig: {
    transducer: { encoder: at('../public/ear/encoder.onnx'), decoder: at('../public/ear/decoder.onnx'), joiner: at('../public/ear/joiner.onnx') },
    tokens: at('../public/ear/tokens.txt'), provider: 'cpu', numThreads: 1, debug: 0, modelType: '',
  },
  maxActivePaths: 8, numTrailingBlanks: 1, keywordsScore: 1.5, keywordsThreshold: .1,
  keywords: '', keywordsBuf: KEYWORDS, keywordsBufSize: Buffer.byteLength(KEYWORDS),
});
function hears(file) {
  const { samples, sampleRate } = readWave(at(file)), s = ears.createStream(), found = [];
  for (const part of [new Float32Array(8000), samples, new Float32Array(16000)]) s.acceptWaveform(sampleRate, part);
  while (ears.isReady(s)) {
    ears.decode(s);
    const { keyword } = ears.getResult(s);
    if (keyword) { found.push(keyword); ears.reset(s); }
  }
  s.free();
  return found;
}

test('ได้ยิน "สวัสดีเลเซอร์" แล้วตื่น', () => assert.deepEqual(hears('sounds/call.wav'), ['sawatdee']));
test('คุยเรื่องอื่นแล้วไม่ตื่น', () => assert.deepEqual(hears('sounds/chat.wav'), []));
test('ทุกหน่วยเสียงของคำเรียกมีอยู่ในตัวฟัง', () => {
  const known = new Set(readFileSync(at('../public/ear/tokens.txt'), 'utf8').split('\n').map(l => l.split(' ')[0]));
  for (const line of KEYWORDS.trim().split('\n')) for (const p of line.split(' @')[0].split(' ')) assert.ok(known.has(p), `${p} ใน ${line}`);
});
