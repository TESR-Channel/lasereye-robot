import * as ort from 'onnxruntime-web/wasm';
import { createVoice } from './index.js';

/** base: ที่อยู่ของโฟลเดอร์ voice/ */
export function makeVoice(base) {
  ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  ort.env.wasm.wasmPaths = { mjs: `${base}ort.mjs`, wasm: `${base}ort.wasm` };
  return createVoice(ort, async name => {
    const r = await fetch(base + name);
    if (!r.ok) throw new Error(`${name} ${r.status}`);
    return r.arrayBuffer();
  });
}
