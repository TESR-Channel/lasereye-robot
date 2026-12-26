import * as ort from 'onnxruntime-web/wasm';
import { createVoice } from './index.js';

// เว็บเก็บไฟล์เสียงไว้ในเครื่อง เปิดครั้งต่อไปจึงพร้อมทันทีแม้เน็ตช้า เปลี่ยนไฟล์ใน public/voice เมื่อไรให้เปลี่ยนชื่อนี้ด้วย
const SHELF = 'voice-0.2.4';
async function keep(url) {
  // ในแอปที่ติดตั้ง ไฟล์อยู่ในเครื่องแล้ว
  const shelf = /^https:/.test(url) && !/^https:\/\/localhost\//.test(url) ? await caches.open(SHELF).catch(() => null) : null;
  const old = await shelf?.match(url).catch(() => null);
  if (old) return old.arrayBuffer();
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  await shelf?.put(url, r.clone()).catch(() => {});
  return r.arrayBuffer();
}

/** base: ที่อยู่ของโฟลเดอร์ voice/ */
export function makeVoice(base) {
  ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error';
  ort.env.wasm.wasmPaths = { mjs: `${base}ort.mjs` };
  const get = name => keep(base + name);
  const voice = createVoice(ort, get);
  let engine;
  const load = async () => { ort.env.wasm.wasmBinary = await (engine ||= get('ort.wasm').catch(e => { engine = null; throw e; })); return voice.load(); };
  return { load, speak: async text => { await load(); return voice.speak(text); } };
}
