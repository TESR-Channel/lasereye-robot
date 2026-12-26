import '@fontsource/chakra-petch/400.css';
import '@fontsource/chakra-petch/700.css';
import { post } from '../server.js';
import { batches, csvParts, decode, pdfParts } from './files.js';

const app = document.getElementById('app'), toastBox = document.getElementById('toast');
let token = sessionStorage.getItem('admin') || localStorage.getItem('admin') || '', data, tab = 'docs', chat, talkLog = [];

function h(tag, props = {}, ...kids) {
  const [name, ...cls] = tag.split('.');
  const el = document.createElement(name);
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) k in el ? el[k] = v : el.setAttribute(k, v);
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
let toastTimer;
function toast(text, bad = false) {
  clearTimeout(toastTimer);
  toastBox.textContent = text; toastBox.className = bad ? 'on err' : 'on';
  toastTimer = setTimeout(() => { toastBox.className = ''; }, bad ? 7000 : 3000);
}
async function api(op, body = {}) {
  try { return await post(`admin/${op}`, body, token, 150000); }
  catch (e) { if (e.code === 'login') { logout(); } throw e; }
}
function logout() { token = ''; localStorage.removeItem('admin'); sessionStorage.removeItem('admin'); showLogin(); }
/** ปุ่มที่กันกดซ้ำ และบอกเมื่อผิดพลาด */
function btn(label, run, cls = '') {
  const b = h('button' + (cls && '.' + cls), { type: 'button' }, label);
  b.onclick = async () => {
    b.disabled = true;
    try { await run(b); } catch (e) { toast(e.message, true); }
    b.disabled = false; if (b.isConnected && b.dataset.busy) { b.textContent = label; delete b.dataset.busy; }
  };
  return b;
}
const busy = (b, text) => { b.dataset.busy = 1; b.textContent = text; };
/** กดสองครั้งเพื่อลบ */
function del(label, run) {
  let sure = false;
  const b = btn(label, async () => {
    if (!sure) { sure = true; setTimeout(() => { sure = false; b.textContent = label; }, 4000); b.textContent = 'กดอีกครั้งเพื่อลบ'; return; }
    await run();
  }, 'bad');
  return b;
}
const field = (label, input, note) => h('label.f', {}, h('span', {}, label), input, note && h('small', {}, note));
const select = (value, options) => { const s = h('select', {}, Object.entries(options).map(([v, t]) => h('option', { value: v }, t))); s.value = value; return s; };
const when = t => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });

function showLogin() {
  const pw = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const keep = h('input', { type: 'checkbox' });
  const form = h('form.card', {}, h('h1', {}, 'หลังบ้าน LaserEye'), field('รหัสผ่าน', pw), h('label.c', {}, keep, 'จำไว้ในเครื่องนี้ 30 วัน'), h('button.main', {}, 'เข้าสู่ระบบ'));
  form.onsubmit = async e => {
    e.preventDefault();
    try {
      token = (await post('login', { password: pw.value })).token;
      (keep.checked ? localStorage : sessionStorage).setItem('admin', token);
      await load();
    } catch (err) { toast(err.message, true); }
  };
  app.replaceChildren(h('main', { style: 'max-width:420px;padding-top:12vh' }, form)); pw.focus();
}
async function load(next = tab) { data = await api('overview'); tab = next; draw(); }

const TABS = { docs: 'คลังความรู้', links: 'อุปกรณ์', talk: 'ลองคุย', logs: 'บันทึก', settings: 'ตั้งค่า' };
function draw() {
  const nav = h('nav', {}, Object.entries(TABS).map(([k, t]) => {
    const b = h('button', { type: 'button', onclick: () => { tab = k; draw(); } }, t);
    if (k === tab) b.setAttribute('aria-current', 'page');
    return b;
  }));
  const main = h('main');
  if (!data.ai) main.append(h('p.warn', {}, 'ยังไม่ได้ใส่ Claude API key หุ่นยนต์จึงยังใช้สมองใหม่ไม่ได้'));
  app.replaceChildren(h('header', {}, h('h1', {}, 'หลังบ้าน LaserEye'), nav), main);
  PAGES[tab](main);
}

const PAGES = {
  docs(main) {
    const files = h('input', { type: 'file', multiple: true, accept: '.pdf,.csv,.tsv,.txt,.md' });
    const scan = h('input', { type: 'checkbox' }), status = h('p.dim');
    const title = h('input', { placeholder: 'เช่น โปรโมชันเดือนนี้' }), body = h('textarea', { placeholder: 'พิมพ์หรือวางข้อมูลที่อยากให้หุ่นยนต์รู้' });
    async function store(name, kind, parts) {
      const { id } = await api('docs.open', { title: name, kind });
      const all = batches(parts);
      for (const [i, b] of all.entries()) { status.textContent = `${name}: กำลังเก็บ ${i + 1}/${all.length}`; await api('docs.add', { id, parts: b }); }
      await api('docs.close', { id });
    }
    main.append(
      h('section.card', {}, h('h2', {}, 'เพิ่มจากไฟล์'), h('p.dim', {}, 'รับไฟล์ PDF, CSV และข้อความ หน้า PDF ที่เป็นภาพสแกน ระบบจะให้ AI อ่านจากภาพ'),
        files, h('label.c', {}, scan, 'ให้ AI อ่านจากภาพทุกหน้า (ช้ากว่าและเสียค่า AI แต่ได้ตารางครบกว่า)'),
        h('div.row', {}, btn('เพิ่มเข้าคลัง', async b => {
          if (!files.files.length) throw new Error('เลือกไฟล์ก่อน');
          busy(b, 'กำลังอ่าน…');
          const failed = [];
          for (const f of files.files) try {
            status.textContent = `${f.name}: กำลังเปิดไฟล์`;
            const buf = await f.arrayBuffer(), name = f.name.replace(/\.[^.]+$/, '');
            if (/\.pdf$/i.test(f.name)) await store(name, 'pdf', await pdfParts(buf, {
              scan: scan.checked, ocr: async image => (await api('docs.ocr', { image })).text,
              onPage: (n, all, ai) => { status.textContent = `${f.name}: หน้า ${n}/${all}${ai ? ' (AI อ่านจากภาพ)' : ''}`; },
            }));
            else if (/\.(csv|tsv)$/i.test(f.name)) await store(name, 'csv', csvParts(decode(buf)));
            else if (/\.(txt|md)$/i.test(f.name)) await store(name, 'text', [{ page: 1, text: decode(buf) }]);
            else throw new Error('ยังไม่รองรับไฟล์ชนิดนี้');
          } catch (e) { console.warn(e); failed.push(`${f.name}: ${e.code || !e.name || e.name === 'Error' ? e.message : 'เปิดไฟล์ไม่ได้'}`); }
          await load();
          failed.length ? toast(failed.join('\n'), true) : toast('เพิ่มเข้าคลังแล้ว');
        }, 'main'), status)),
      h('section.card', {}, h('h2', {}, 'พิมพ์เอง'), field('เรื่อง', title), field('เนื้อหา', body),
        h('div.row', {}, btn('เพิ่มเข้าคลัง', async () => {
          if (!title.value.trim() || !body.value.trim()) throw new Error('ใส่ชื่อเรื่องและเนื้อหาก่อน');
          await store(title.value, 'text', [{ page: 1, text: body.value }]); await load(); toast('เพิ่มเข้าคลังแล้ว');
        }, 'main'))));
    const q = h('input', { placeholder: 'เช่น วัดเปิดกี่โมง' }), found = h('div');
    const list = h('section.card', {}, h('h2', {}, `ในคลังตอนนี้ ${data.docs.filter(d => d.ready).length} เรื่อง`));
    if (data.docs.length) list.append(h('div.row', {}, h('div.grow', {}, q), btn('ลองค้น', async () => {
      const r = await api('docs.search', { text: q.value });
      found.replaceChildren(...(r.found.length ? r.found.map(x => h('div.item', {}, h('small', {}, `${x.title} ส่วนที่ ${x.page}`), h('pre', {}, x.body))) : [h('p.dim', {}, 'ไม่พบ ลองใช้คำอื่น หรือเพิ่มข้อมูลเรื่องนี้')]));
    })), found);
    else list.append(h('p.dim', {}, 'ยังว่างอยู่ เพิ่มไฟล์แรกได้ด้านบน'));
    for (const d of data.docs) {
      const view = h('div'), on = h('input', { type: 'checkbox', checked: d.enabled });
      on.onchange = async () => { try { await api('docs.toggle', { id: d.id, enabled: on.checked }); } catch (e) { on.checked = !on.checked; toast(e.message, true); } };
      list.append(h('div.item', {}, h('div.row', {}, h('div.grow', {}, h('h3', {}, d.title), h('small', {}, d.ready ? `${d.kind.toUpperCase()} ${d.chars.toLocaleString()} ตัวอักษร, ${when(d.created_at)}` : 'เพิ่มไม่จบ ลบแล้วเพิ่มใหม่')),
        d.ready && h('label.c', {}, on, 'ใช้'),
        d.ready && btn('ดู', async () => { if (view.childNodes.length) return view.replaceChildren(); const r = await api('docs.read', { id: d.id }); view.replaceChildren(h('pre', {}, r.parts.map(p => `[${p.page}] ${p.body}`).join('\n\n'))); }),
        del('ลบ', async () => { await api('docs.delete', { id: d.id }); await load(); })), view));
    }
    main.append(list);
  },

  links(main) {
    const doc = h('textarea', { placeholder: 'วางเอกสาร API หรือตัวอย่างคำสั่ง curl ของอุปกรณ์' });
    main.append(h('section.card', {}, h('h2', {}, 'ให้ AI ตั้งค่าจากเอกสาร'), h('p.dim', {}, 'AI จะสร้างคำสั่งให้ในโหมดทดลอง ตรวจแล้วค่อยเปิดใช้จริง ลบรหัสหรือ token ออกจากเอกสารก่อนวาง'), doc,
      h('div.row', {}, btn('สร้างคำสั่ง', async b => {
        busy(b, 'AI กำลังอ่าน…');
        const r = await api('links.draft', { text: doc.value }); await load();
        toast(`สร้างแล้ว ${r.saved.length} คำสั่ง${r.skipped.length ? `, ข้าม ${r.skipped.length}: ${r.skipped.join('; ')}` : ''}`, !r.saved.length);
      }, 'main'))));
    const editor = h('div'), list = h('section.card', {}, h('div.row', {}, h('h2.grow', {}, 'คำสั่งอุปกรณ์'),
      btn('เพิ่ม API', () => edit(editor, { kind: 'api' })), btn('เพิ่ม MCP', () => edit(editor, { kind: 'mcp' }))), editor);
    const MODE = { live: 'ใช้งานจริง', test: 'ทดลอง', off: 'ปิด' };
    if (!data.links.length) list.append(h('p.dim', {}, 'ยังไม่มีคำสั่ง เพิ่มเองหรือให้ AI สร้างจากเอกสารได้'));
    for (const l of data.links) {
      const place = h('div');
      list.append(h('div.item', {}, h('div.row', {}, h('div.grow', {}, h('h3', {}, l.title, ' ', h('small.' + l.mode, {}, MODE[l.mode])), h('small', {}, l.description)),
        btn('แก้', () => place.childNodes.length ? place.replaceChildren() : edit(place, l)),
        del('ลบ', async () => { await api('links.delete', { id: l.id }); await load(); })), place));
    }
    main.append(list);
  },

  talk(main) {
    const box = h('div', { style: 'display:grid;gap:10px' }), input = h('input', { placeholder: 'พิมพ์เหมือนพูดกับหุ่นยนต์', 'aria-label': 'ข้อความ' });
    const show = () => box.replaceChildren(...talkLog.map(m => h('div.said' + (m.me ? '.me' : ''), {}, m.text, m.used?.length ? h('div', {}, h('small', {}, `ใช้ข้อมูลจาก: ${m.used.join(', ')}`)) : null)));
    const send = h('button.main', {}, 'ส่ง'), form = h('form.row', {}, h('div.grow', {}, input), send);
    form.onsubmit = async e => {
      e.preventDefault();
      const text = input.value.trim(); if (!text || send.disabled) return;
      input.value = ''; send.disabled = true; talkLog.push({ me: true, text }, { text: 'กำลังคิด…' }); show();
      try { const r = await api('talk', { text, chat }); chat = r.chat; talkLog[talkLog.length - 1] = { text: r.say, used: r.used }; }
      catch (err) { talkLog[talkLog.length - 1] = { text: err.message }; }
      send.disabled = false; show(); input.focus();
    };
    main.append(h('section.card', {}, h('h2', {}, 'ลองคุยกับสมองตัวจริง'), h('p.dim', {}, 'คำสั่งที่ตั้งเป็นใช้งานจริงจะทำงานจริง ส่วนอุปกรณ์ในวงเน็ตของหุ่นยนต์ต้องลองที่แท็บเล็ต'), box, form)); show();
  },

  logs(main) {
    const list = h('div'), more = btn('ดูเก่ากว่านี้', () => next());
    let last;
    const next = async () => {
      const { logs } = await api('logs', { before: last });
      for (const l of logs) {
        last = l.id;
        const i = l.info;
        list.append(h('div.item', {}, h('small', {}, `${when(l.at)} ${l.owner === 'admin' ? 'จากหลังบ้าน' : 'จากหุ่นยนต์'}`),
          l.kind === 'say' ? h('div', {}, h('p', {}, `ถาม: ${l.input}`), h('p', {}, `ตอบ: ${l.output}`), h('small', {}, `${(i.ms / 1000).toFixed(1)} วินาที${i.used?.length ? `, ใช้ ${i.used.join(', ')}` : ', ไม่ได้ใช้คลัง'}`))
            : h('div', {}, h('p' + (l.ok ? '' : '.err'), {}, `สั่ง ${l.input}: ${l.output}`), h('pre', {}, JSON.stringify(i.would || i.args, null, 1)))));
      }
      more.hidden = logs.length < 50;
      if (!last) list.append(h('p.dim', {}, 'ยังไม่มีบทสนทนา'));
    };
    main.append(h('section.card', {}, h('div.row', {}, h('h2.grow', {}, 'บทสนทนาและคำสั่ง'), del('ลบของวันก่อนๆ', async () => { await api('logs.clear'); draw(); })),
      h('p.dim', {}, `วันนี้คุย ${data.today.talks} ครั้ง ค่า AI ประมาณ ${data.today.usd.toFixed(2)} ดอลลาร์ เก็บไว้ 30 วันแล้วลบเอง`), list, h('div.row', {}, more)));
    next().catch(e => toast(e.message, true));
  },

  settings(main) {
    const s = data.settings;
    const f = { name: h('input', { value: s.name }), persona: h('textarea', { value: s.persona, placeholder: 'เช่น เป็นไกด์ประจำจังหวัดน่าน สุภาพ ขี้เล่นนิดๆ ถ้าคนถามเรื่องที่พักให้แนะนำเคาน์เตอร์ข้อมูล' }),
      model: select(s.model, { 'claude-opus-5-6': 'ฉลาดสุด (Opus 5.6)', 'claude-sonnet-5-6': 'กลางๆ (Sonnet 5.6)', 'claude-haiku-5-5': 'ประหยัดสุด (Haiku 5.5)' }),
      web: h('input', { type: 'checkbox', checked: s.web_search }), limit: h('input', { type: 'number', min: 0, value: s.daily_limit }) };
    const name = h('input', { placeholder: 'เช่น แท็บเล็ตหน้าร้าน' }), code = h('div');
    const devices = h('section.card', {}, h('h2', {}, 'จับคู่แท็บเล็ต'), h('p.dim', {}, 'สร้างรหัสที่นี่ แล้วไปใส่ในแอปหุ่นยนต์ที่ ตั้งค่า > สมอง'), h('div.row', {}, h('div.grow', {}, name), btn('สร้างรหัส', async () => {
      const r = await api('devices.add', { name: name.value });
      code.replaceChildren(h('p.code', {}, r.code), h('small', {}, 'ใช้ได้ครั้งเดียวภายใน 15 นาที'));
    }, 'main')), code);
    for (const d of data.devices) devices.append(h('div.item', {}, h('div.row', {}, h('div.grow', {}, h('h3', {}, d.name), h('small', {}, d.paired ? `คุยล่าสุด ${when(d.last_seen)}` : 'ยังไม่ได้ใส่รหัส')), del('ยกเลิกเครื่องนี้', async () => { await api('devices.delete', { id: d.id }); await load(); }))));
    main.append(devices, h('section.card', {}, h('h2', {}, 'นิสัยและความฉลาด'), field('ชื่อหุ่นยนต์', f.name), field('นิสัยและหน้าที่', f.persona),
      h('div.two', {}, field('สมอง', f.model), field('คุยได้สูงสุดต่อวัน (ครั้ง)', f.limit, 'กันค่า AI บานปลาย')), h('label.c', {}, f.web, 'ให้ค้นอินเทอร์เน็ตได้'),
      h('div.row', {}, btn('บันทึก', async () => { await api('settings.save', { name: f.name.value, persona: f.persona.value, model: f.model.value, web_search: f.web.checked, daily_limit: Number(f.limit.value) }); await load(); toast('บันทึกแล้ว'); }, 'main'))),
    h('div.row', {}, btn('ออกจากระบบ', logout)));
  },
};

function edit(place, l) {
  const api0 = l.kind === 'api';
  const v = { title: '', tool: '', description: '', mode: api0 ? 'test' : 'off', place: 'cloud', confirm: false, method: 'POST', url: '', params: [], body: '', auth_header: 'Authorization', ...l };
  const f = {
    title: h('input', { value: v.title, placeholder: api0 ? 'เช่น เปิดปิดไฟ' : 'เช่น ระบบนำทาง' }), tool: h('input', { value: v.tool, placeholder: 'เช่น light_switch' }),
    description: h('textarea', { value: v.description, placeholder: 'บอก AI ว่าคำสั่งนี้ทำอะไร และใช้เมื่อคนพูดว่าอะไร', style: 'min-height:80px' }),
    mode: select(v.mode, api0 ? { test: 'ทดลอง (ไม่ส่งจริง)', live: 'ใช้งานจริง', off: 'ปิด' } : { live: 'ใช้งานจริง', off: 'ปิด' }),
    place: select(v.place, { cloud: 'เซิร์ฟเวอร์ (อุปกรณ์มีที่อยู่บนอินเทอร์เน็ต)', device: 'แท็บเล็ต (อุปกรณ์อยู่ในวง Wi-Fi เดียวกัน)' }),
    confirm: h('input', { type: 'checkbox', checked: v.confirm }), method: select(v.method, { GET: 'GET', POST: 'POST', PUT: 'PUT', PATCH: 'PATCH', DELETE: 'DELETE' }),
    url: h('input', { value: v.url, placeholder: api0 ? 'http://192.168.1.50/light/{room}' : 'https://…/mcp', inputMode: 'url' }),
    body: h('textarea', { value: v.body, placeholder: '{"state": "{state}"}', style: 'min-height:80px' }),
    auth_header: h('input', { value: v.auth_header }), secret: h('input', { type: 'password', autocomplete: 'off', placeholder: v.has_secret ? 'มีอยู่แล้ว เว้นว่างไว้ถ้าไม่เปลี่ยน' : 'เช่น Bearer xxxx' }),
  };
  const params = h('div', { style: 'display:grid;gap:10px' }), rows = [];
  const addParam = (p = { name: '', type: 'text', description: '', required: true }) => {
    const r = { name: h('input', { value: p.name, placeholder: 'ชื่ออังกฤษ เช่น state', 'aria-label': 'ชื่อช่อง' }), type: select(p.type, { text: 'ข้อความ', number: 'ตัวเลข', yesno: 'ใช่/ไม่ใช่' }),
      description: h('input', { value: p.description || '', placeholder: 'ความหมาย', 'aria-label': 'ความหมาย' }), choices: h('input', { value: (p.choices || []).join(', '), placeholder: 'ค่าที่เลือกได้ เช่น on, off', 'aria-label': 'ค่าที่เลือกได้' }),
      required: h('input', { type: 'checkbox', checked: p.required !== false }) };
    const el = h('div.param', {}, r.name, r.type, r.description, r.choices, h('label.c', {}, r.required, 'ต้องมี'), btn('เอาออก', () => { rows.splice(rows.indexOf(r), 1); el.remove(); }));
    rows.push(r); params.append(el);
  };
  v.params.forEach(addParam);
  const read = () => rows.map(r => ({ name: r.name.value.trim(), type: r.type.value, description: r.description.value.trim(), required: r.required.checked, choices: r.type.value === 'text' ? r.choices.value.split(',').map(x => x.trim()).filter(Boolean) : [] }));
  const tryBox = h('div');
  place.replaceChildren(h('div.item', { style: 'display:grid;gap:14px' },
    h('div.two', {}, field('ชื่อ', f.title), field('ชื่อคำสั่งภาษาอังกฤษ', f.tool)), field('คำอธิบายให้ AI', f.description),
    api0 ? h('div.two', {}, field('สถานะ', f.mode), field('ใครเป็นคนส่งคำสั่ง', f.place)) : field('สถานะ', f.mode, 'Claude จะต่อ MCP นี้เองจากอินเทอร์เน็ต ระบบถามยืนยันก่อนทำให้ไม่ได้ จึงควรต่อเฉพาะ MCP ที่ปลอดภัย'),
    api0 ? h('div', { style: 'display:grid;gap:14px;grid-template-columns:110px 1fr' }, field('วิธีส่ง', f.method), field('ที่อยู่ (URL)', f.url)) : field('ที่อยู่ MCP (https)', f.url),
    api0 && h('h3', {}, 'ข้อมูลที่ AI ต้องเติม'), api0 && params, api0 && h('div.row', {}, btn('เพิ่มช่องข้อมูล', () => addParam())),
    api0 && field('รูปแบบข้อมูลที่ส่ง (JSON)', f.body, 'ใส่ {ชื่อช่อง} ตรงที่ให้ AI เติม เว้นว่างได้ถ้าส่งทุกช่องตรงๆ'),
    h('div.two', {}, api0 && field('ชื่อ header ของรหัส', f.auth_header), field('รหัสหรือ token', f.secret, 'เก็บบนเซิร์ฟเวอร์ ไม่แสดงกลับมาอีก')),
    api0 && h('label.c', {}, f.confirm, 'ให้หุ่นยนต์ถามยืนยันก่อนทำ (แนะนำสำหรับการเคลื่อนที่หรือปลดล็อก)'),
    h('div.row', {}, btn('บันทึก', async () => {
      const out = { id: v.id, kind: v.kind, params: api0 ? read() : [] };
      for (const [k, el] of Object.entries(f)) out[k] = el.type === 'checkbox' ? el.checked : el.value;
      if (!out.secret) delete out.secret;
      await api('links.save', out); await load(); toast('บันทึกแล้ว');
    }, 'main'), btn('ยกเลิก', () => place.replaceChildren()),
    api0 && v.id && v.url && v.place === 'cloud' && btn('ทดสอบส่งจริง', () => {
      const ins = v.params.map(p => [p, p.type === 'yesno' ? h('input', { type: 'checkbox' }) : p.choices?.length ? select(p.choices[0], Object.fromEntries(p.choices.map(c => [c, c]))) : h('input', { type: p.type === 'number' ? 'number' : 'text' })]);
      const out = h('pre');
      tryBox.replaceChildren(h('div.param', {}, ins.map(([p, i]) => field(p.name, i)), btn('ส่งเลย', async () => {
        const args = {};
        for (const [p, i] of ins) { if (p.type === 'yesno') args[p.name] = i.checked; else if (i.value !== '') args[p.name] = p.type === 'number' ? Number(i.value) : i.value; }
        const r = await api('links.fire', { id: v.id, args }); out.className = r.ok ? 'live' : 'err'; out.textContent = r.text;
      }, 'main')), out);
    })), tryBox));
  f.title.focus();
}

token ? load().catch(e => { if (token) { app.replaceChildren(h('main', {}, h('p', {}, e.message), h('div.row', {}, btn('ลองใหม่', () => load()), btn('ออกจากระบบ', logout)))); } }) : showLogin();
