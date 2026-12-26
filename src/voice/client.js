// ตัวเรียกใช้เสียงผู้ชายไทยในเครื่อง: ทำงานเบื้องหลัง ถ้าเปิดเบื้องหลังไม่ได้ก็ทำในหน้าเดียวกัน
let worker, direct, ready, count = 0;
const waiting = new Map();
const base = () => new URL('voice/', document.baseURI).href;

const ask = text => new Promise((ok, no) => {
  const id = ++count;
  waiting.set(id, { ok, no }); worker.postMessage({ id, base: base(), text });
});
function openWorker() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, wave, error } }) => {
    const w = waiting.get(id); waiting.delete(id);
    if (error) w?.no(new Error(error)); else w?.ok(wave);
  };
  worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('worker')); waiting.clear(); };
}
function closeWorker() { worker?.terminate(); worker = ready = null; waiting.clear(); }

/** เตรียมไว้ก่อน เรียกซ้ำได้ */
export function loadVoice() {
  return ready ||= (async () => {
    try { openWorker(); await ask(); } catch (e) {
      console.warn('voice worker', e);
      worker?.terminate(); worker = null;
      direct = (await import('./engine.js')).makeVoice(base());
      await direct.load();
    }
  })().catch(e => { setTimeout(() => { ready = null; }, 15000); throw e; });
}

/** มือถืออาจปิดงานเบื้องหลังเองเมื่อหน่วยความจำน้อย ถ้าเงียบเกินกำหนดให้เปิดใหม่แล้วลองอีกครั้ง */
export async function makeSpeech(text) {
  for (let i = 0; ; i++) {
    await loadVoice();
    if (!worker) return direct.speak(text);
    let t;
    const late = new Promise((_, no) => { t = setTimeout(() => no(new Error('late')), 4000 + text.length * 40); });
    try { return await Promise.race([ask(text), late]); }
    catch (e) { if (i || !/^(late|worker)$/.test(e.message)) throw e; console.warn('voice restart', e); closeWorker(); }
    finally { clearTimeout(t); }
  }
}
