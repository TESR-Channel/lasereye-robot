// หน้าของลูกค้า: เห็นหุ่นยนต์ตัวเดียว ใส่ความรู้และลองถามได้
import { post } from '../server.js';
import { knowledge } from './knowledge.js';
import { talkBox } from './talk.js';
import { again, btn, field, h, toast } from './ui.js';

const app = document.getElementById('app');
let token = localStorage.getItem('myRobot') || '';

async function api(op, body = {}) {
  try { return await post(`my/${op}`, body, token, 150000); }
  catch (e) { if (e.code === 'login') logout(); throw e; }
}
function logout() { token = ''; localStorage.removeItem('myRobot'); showLogin(); }
async function enter(code) {
  token = (await post('enter', { code })).token;
  localStorage.setItem('myRobot', token);
  await load();
}
function showLogin() {
  const code = h('input', { placeholder: 'XXXX-XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', required: true });
  const go = h('button.main', {}, 'เข้าใช้งาน');
  const form = h('form.card', {}, h('h1', {}, 'คลังความรู้ของหุ่นยนต์'), field('รหัสเข้าใช้งาน', code, 'รหัสนี้ได้จากผู้ดูแลหุ่นยนต์'), go);
  form.onsubmit = async e => {
    e.preventDefault(); go.disabled = true;
    try { await enter(code.value); } catch (err) { toast(err.message, true); }
    go.disabled = false;
  };
  app.replaceChildren(h('main', { style: 'max-width:440px;padding-top:12vh' }, form));
}
let talk;
async function load(keep) {
  const { robot, docs, used } = await api('overview');
  document.title = `คลังความรู้ของ ${robot.name}`;
  talk ??= talkBox({ api, key: 'my', title: `ลองถาม ${robot.name}`, note: 'ใส่ความรู้แล้วลองถามได้เลย หน้านี้ไม่สั่งหุ่นยนต์หรืออุปกรณ์จริง' });
  const [add, list] = knowledge({ api, docs, reload: load });
  if (keep) add.querySelector('.steps').replaceWith(keep); // ให้ผลของแต่ละไฟล์ยังอยู่หลังรายการเปลี่ยน
  const full = Math.min(100, Math.ceil(used / Math.max(1, robot.max_chars) * 100));
  list.append(h('div.item', {}, h('small', {}, `ใช้พื้นที่ไป ${full}%`), h('progress', { max: 100, value: full, 'aria-label': 'พื้นที่ที่ใช้ไป' })));
  app.replaceChildren(h('header', {}, h('div.grow', {}, h('h1', {}, robot.name), robot.customer && h('p.dim', {}, robot.customer)), again('ออกจากหน้านี้', 'กดอีกครั้งเพื่อออก', logout)),
    h('main.my', {}, h('div.stack', {}, add, list), h('div.stack.side', {}, talk)));
}
const failed = e => { if (token) app.replaceChildren(h('main', {}, h('p', {}, e.message), h('div.row', {}, btn('ลองใหม่', () => load()), btn('ออกจากหน้านี้', logout)))); };

const given = decodeURIComponent(location.hash.slice(1));
if (given) {
  history.replaceState(null, '', location.pathname + location.search); // ไม่ทิ้งรหัสไว้บนแถบที่อยู่
  token = ''; enter(given).catch(e => { showLogin(); toast(e.message, true); });
} else if (token) load().catch(failed);
else showLogin();
