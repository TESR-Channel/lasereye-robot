// ชิ้นส่วนหน้าเว็บที่หน้าเจ้าของและหน้าลูกค้าใช้ร่วมกัน
import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/700.css';
import './admin.css';

const toastBox = document.getElementById('toast');
// เลขเดียวกับเวอร์ชันของแอป มาจากเลขรันของ GitHub Actions
document.getElementById('version').textContent = __VERSION__ ? `เวอร์ชัน ${__VERSION__} (${new Date(__BUILT__).toLocaleDateString('th-TH', { dateStyle: 'medium', timeZone: 'Asia/Bangkok' })})` : 'เวอร์ชันทดสอบ';
export function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name);
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) k in el ? el[k] = v : el.setAttribute(k, v);
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
let toastTimer;
export function toast(text, bad = false) {
  clearTimeout(toastTimer);
  toastBox.textContent = text; toastBox.className = bad ? 'on err' : 'on';
  toastTimer = setTimeout(() => { toastBox.className = ''; }, bad ? 7000 : 3000);
}
/** ปุ่มที่กันกดซ้ำ และบอกเมื่อผิดพลาด */
export function btn(label, run, cls = '') {
  const b = h('button' + (cls && '.' + cls), { type: 'button' }, label);
  b.onclick = async () => {
    b.disabled = true;
    try { await run(b); } catch (e) { toast(e.message, true); }
    b.disabled = false; if (b.isConnected && b.dataset.busy) { b.textContent = label; delete b.dataset.busy; }
  };
  return b;
}
export const busy = (b, text) => { b.dataset.busy = 1; b.textContent = text; };
/** ต้องกดสองครั้ง */
export function again(label, ask, run, cls = '') {
  let sure = false;
  const b = btn(label, async () => {
    if (!sure) { sure = true; setTimeout(() => { sure = false; b.textContent = label; }, 4000); b.textContent = ask; return; }
    await run();
  }, cls);
  return b;
}
export const del = (label, run) => again(label, 'กดอีกครั้งเพื่อลบ', run, 'bad');
export const field = (label, input, note) => h('label.f', {}, h('span', {}, label), input, note && h('small', {}, note));
export const select = (value, options) => { const s = h('select', {}, Object.entries(options).map(([v, t]) => h('option', { value: v }, t))); s.value = value; return s; };
export const when = t => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
