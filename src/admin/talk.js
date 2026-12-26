// ช่องลองถามตอบ ใช้ทั้งหน้าเจ้าของและหน้าลูกค้า
import { h } from './ui.js';

const logs = new Map(); // จำบทสนทนาแยกตามหุ่นยนต์ระหว่างที่เปิดหน้าอยู่
export function talkBox({ api, key, title, note }) {
  if (!logs.has(key)) logs.set(key, { said: [], chat: undefined });
  const log = logs.get(key);
  const box = h('div.talk', { 'aria-live': 'polite' }), input = h('input', { placeholder: 'พิมพ์เหมือนพูดกับหุ่นยนต์', 'aria-label': 'คำถาม', maxLength: 1000 });
  const show = () => { box.replaceChildren(...log.said.map(m => h('div.said' + (m.me ? '.me' : ''), {}, m.text, m.from && h('div', {}, h('small', {}, m.from))))); box.scrollTop = box.scrollHeight; };
  const send = h('button.main', {}, 'ถาม'), form = h('form.row', {}, h('div.grow', {}, input), send);
  form.onsubmit = async e => {
    e.preventDefault();
    const text = input.value.trim(); if (!text || send.disabled) return;
    const wait = { text: 'กำลังคิด…' };
    input.value = ''; send.disabled = true; log.said.push({ me: true, text }, wait); show();
    try {
      const r = await api('talk', { text, chat: log.chat });
      log.chat = r.chat ?? undefined; wait.text = r.say; wait.from = r.used?.length ? `ใช้ข้อมูลจาก: ${r.used.join(', ')}` : 'ตอบจากความรู้ทั่วไป ไม่ได้ใช้คลังความรู้';
    } catch (err) { wait.text = err.message; }
    send.disabled = false; show(); input.focus();
  };
  const el = h('section.card', {}, h('h2', {}, title), h('p.dim', {}, note), box, form);
  show();
  return el;
}
