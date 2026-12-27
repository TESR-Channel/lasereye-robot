// ต่อแอปกับสมองบนเซิร์ฟเวอร์ และสั่งอุปกรณ์ที่อยู่ในวงเน็ตเดียวกับแท็บเล็ต
import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { post, SERVER } from './server.js';

const LocalNet = registerPlugin('LocalNet');
const box = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* จำไม่ได้ */ } } };
let token = box.get('robotToken'), chat;
export const paired = () => !!token;
export async function pair(code) {
  const r = await post('pair', { code }, '', 20000);
  token = r.token; chat = null; box.set('robotToken', token);
  return r.name;
}
export function unpair() { token = ''; chat = null; box.set('robotToken', ''); }

let warmed = 0;
/** ปลุกเซิร์ฟเวอร์ไว้ก่อนตั้งแต่คนเริ่มพูด คำตอบจะได้ไม่ต้องรอเซิร์ฟเวอร์ตื่น */
export function warm() {
  if (!token || Date.now() < warmed) return;
  warmed = Date.now() + 60000;
  fetch(`${SERVER}/warm`, { method: 'POST', mode: 'no-cors' }).catch(() => {});
}

/** เสียงพูดผู้ชายไทยจากเซิร์ฟเวอร์ คืนไฟล์ mp3 */
export const voice = (text, deep) => post('voice', { text, deep }, token, 7000, true);

async function run(q) {
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNet.allow().catch(() => {}); // แอปรุ่นเก่าไม่มีปลั๊กอินนี้
      const r = await CapacitorHttp.request({ method: q.method, url: q.url, headers: q.headers, data: q.body, responseType: 'text', connectTimeout: 8000, readTimeout: 15000, disableRedirects: true });
      const text = typeof r.data === 'string' ? r.data : JSON.stringify(r.data);
      return { id: q.id, ok: r.status >= 200 && r.status < 300, text: `HTTP ${r.status} ${text}`.slice(0, 4000) };
    }
    const r = await fetch(q.url, { method: q.method, headers: q.headers, body: q.body, redirect: 'error', signal: AbortSignal.timeout(15000) });
    return { id: q.id, ok: r.ok, text: `HTTP ${r.status} ${await r.text()}`.slice(0, 4000) };
  } catch (e) {
    console.warn('device', e);
    const old = /cleartext/i.test(e?.message || '');
    return { id: q.id, ok: false, text: old ? 'แอปรุ่นนี้ยังสั่งอุปกรณ์แบบ http ไม่ได้ ต้องติดตั้งแอปรุ่นใหม่' : 'แท็บเล็ตติดต่ออุปกรณ์ไม่ได้' };
  }
}

export async function ask(text) {
  let r = await post('chat', { text, chat }, token);
  for (let i = 0; r.need && i < 8; i++) {
    const results = [];
    for (const q of r.need) results.push(await run(q)); // ทีละคำสั่งตามลำดับ
    r = await post('chat', { chat: r.chat, results }, token);
  }
  chat = r.chat;
  return r;
}
