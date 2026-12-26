// ตัวเรียกใช้เสียงผู้ชายไทยในเครื่อง: ทำงานเบื้องหลัง ถ้าเปิดเบื้องหลังไม่ได้ก็ทำในหน้าเดียวกัน
let base, worker, direct, ready, count = 0;
const waiting = new Map();

const ask = text => new Promise((ok, no) => {
  const id = ++count;
  waiting.set(id, { ok, no }); worker.postMessage({ id, base, text });
});
function openWorker() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, wave, error } }) => {
    const w = waiting.get(id); waiting.delete(id);
    if (error) w?.no(new Error(error)); else w?.ok(wave);
  };
  worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('worker')); waiting.clear(); };
}

/** เตรียมไว้ก่อน เรียกซ้ำได้ */
export function loadVoice() {
  return ready ||= (async () => {
    base = new URL('voice/', document.baseURI).href;
    try { openWorker(); await ask(); } catch (e) {
      console.warn('voice worker', e);
      worker?.terminate(); worker = null;
      direct = (await import('./engine.js')).makeVoice(base);
      await direct.load();
    }
  })().catch(e => { setTimeout(() => { ready = null; }, 30000); throw e; });
}
export async function makeSpeech(text) { await loadVoice(); return worker ? ask(text) : direct.speak(text); }
