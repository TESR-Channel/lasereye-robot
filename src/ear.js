// เปิดไมค์รอฟังคำเรียกตอนหุ่นยนต์ว่าง และคืนไมค์ก่อนถอดเสียงหรือพูด
import { micMode, speakerMode } from './session.js';
import { KEYWORDS } from './wake-words.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

/** onCall() ถูกเรียกเมื่อได้ยินชื่อ, onLevel(0..1) ความดังที่ไมค์รับได้, onState(s) บอก 'off' | 'loading' | 'on' | 'denied' | 'failed' */
export function createEar(onCall, onState = () => {}, onLevel = () => {}) {
  let ctx, worker, ready, mic, want = false, busy = null, state = 'off', blocked = false;
  const set = s => { if (s !== state) { state = s; onState(s); } };

  function load() {
    return ready ||= new Promise((ok, no) => {
      worker = new Worker(new URL('ear/worker.js', document.baseURI));
      worker.onerror = e => no(new Error(e.message || 'worker'));
      worker.onmessage = ({ data }) => {
        if (data.ready) ok(); else if (data.error) no(new Error(data.error));
        else if (data.keyword && want && state === 'on') onCall(data.keyword);
      };
      worker.postMessage({ keywords: KEYWORDS });
    });
  }
  function release() {
    if (!mic) return;
    mic.stream.getTracks().forEach(t => t.stop());
    mic.source.disconnect(); mic.node.port.onmessage = null; mic.node.disconnect(); mic = null;
    ctx?.suspend().catch(() => {});
    speakerMode();
  }
  async function open() {
    set('loading');
    try { await load(); } catch (e) { console.warn('ear', e); blocked = true; set('failed'); return; }
    if (!want) return;
    micMode();
    let stream;
    // ปิดตัวตัดเสียงสะท้อน ไม่อย่างนั้น Android สลับไปโหมดโทรศัพท์และเสียงหุ่นยนต์เบาลง
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
    catch (e) {
      console.warn('ear mic', e); speakerMode();
      if (/NotAllowed|Security/i.test(e.name)) { blocked = true; set('denied'); }
      else { await wait(1500); set('off'); }
      return;
    }
    try {
      ctx ||= new AudioContext();
      ctx.tapped ||= ctx.audioWorklet.addModule(new URL('ear/tap.js', document.baseURI).href);
      await ctx.tapped;
      await Promise.race([ctx.resume(), wait(800)]);
      if (ctx.state !== 'running') throw new Error('audio asleep');
      const source = ctx.createMediaStreamSource(stream), node = new AudioWorkletNode(ctx, 'tap', { numberOfOutputs: 0 });
      mic = { stream, source, node };
      worker.postMessage({ fresh: true });
      node.port.onmessage = ({ data }) => {
        let sum = 0; for (const v of data) sum += v * v;
        onLevel(Math.max(0, Math.min(1, (10 * Math.log10(sum / data.length + 1e-9) + 48) / 32)));
        worker.postMessage({ rate: ctx.sampleRate, sound: data }, [data.buffer]);
      };
      source.connect(node);
      stream.getTracks()[0].onended = () => { release(); set('off'); }; // แอปอื่นแย่งไมค์ไป
      if (want) set('on'); else release();
    } catch (e) {
      console.warn('ear audio', e);
      stream.getTracks().forEach(t => t.stop()); ctx?.close().catch(() => {}); ctx = null; speakerMode();
      await wait(1500); set('off');
    }
  }

  return {
    /** เรียกตอนผู้ใช้กดปุ่ม เบราว์เซอร์จึงยอมให้เปิดระบบเสียง */
    unlock() { try { ctx ||= new AudioContext(); } catch { /* ลองใหม่ตอนเปิดไมค์ */ } },
    /** เรียกซ้ำได้ เปิดหรือปิดให้ตรงกับที่ต้องการ */
    set(on) {
      want = on;
      if (!on) { release(); if (state === 'on' || state === 'loading') set('off'); }
      else if (!mic && !busy && !blocked) busy = open().finally(() => { busy = null; });
    },
    /** ปิดไมค์และรอให้ปิดจริงก่อนส่งต่อให้ตัวถอดเสียง */
    async close() { const had = !!(mic || busy); this.set(false); await busy; if (had) await wait(150); },
    retry() { if (blocked) { if (state === 'failed') { ready = null; worker?.terminate(); } blocked = false; set('off'); } },
  };
}
