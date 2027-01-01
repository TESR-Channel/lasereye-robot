import { post } from '../server.js';
import { knowledge } from './knowledge.js';
import { outcome } from './outcome.js';
import { SAMPLES } from './samples.js';
import { talkBox } from './talk.js';
import { again, btn, busy, del, field, h, select, toast, when } from './ui.js';

const app = document.getElementById('app');
let token = sessionStorage.getItem('admin') || localStorage.getItem('admin') || '', data, tab = 'robots', robot = Number(localStorage.getItem('robot')) || undefined;

async function api(op, body = {}) {
  try { return await post(`admin/${op}`, { robot, ...body }, token, 150000); }
  catch (e) { if (e.code === 'login') logout(); throw e; }
}
function logout() { token = ''; localStorage.removeItem('admin'); sessionStorage.removeItem('admin'); showLogin(); }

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
async function load(next = tab) {
  try { data = await api('overview'); } catch (e) {
    if (e.code !== 'robot') throw e;
    robot = undefined; data = await api('overview'); // ตัวที่เคยเลือกถูกลบไปแล้ว
  }
  robot = data.settings.id; localStorage.setItem('robot', robot); tab = next; draw();
}
const pick = (id, next) => { robot = id; return load(next); };

const TABS = { robots: 'หุ่นยนต์', docs: 'คลังความรู้', links: 'อุปกรณ์', talk: 'ลองคุย', logs: 'บันทึก', settings: 'ตั้งค่า' };
function draw() {
  const nav = h('nav', {}, Object.entries(TABS).map(([k, t]) => {
    const b = h('button', { type: 'button', onclick: () => { tab = k; draw(); } }, t);
    if (k === tab) b.setAttribute('aria-current', 'page');
    return b;
  }));
  const main = h('main');
  if (!data.ai) main.append(h('p.warn', {}, 'ยังไม่ได้ใส่ Claude API key หุ่นยนต์จึงยังใช้สมองใหม่ไม่ได้'));
  const who = select(robot, Object.fromEntries(data.robots.map(r => [r.id, r.customer ? `${r.name} (${r.customer})` : r.name])));
  who.setAttribute('aria-label', 'หุ่นยนต์ที่กำลังดูแล'); who.className = 'who';
  who.onchange = () => pick(Number(who.value)).catch(e => toast(e.message, true));
  app.replaceChildren(h('header', {}, h('h1', {}, 'หลังบ้าน LaserEye'), tab !== 'robots' && who, nav), main);
  PAGES[tab](main);
}

const PAGES = {
  robots(main) {
    const name = h('input', { placeholder: 'เช่น น้องต้อนรับ' }), customer = h('input', { placeholder: 'เช่น โรงแรมดอยงาม' });
    const list = h('section.card', {}, h('h2', {}, 'หุ่นยนต์ทั้งหมด'), h('p.dim', {}, 'แต่ละตัวมีคลังความรู้ นิสัย และอุปกรณ์แยกกัน'));
    for (const r of data.robots) {
      const box = h('div');
      const share = code => {
        const link = `${new URL('my.html', location.href).href.split('#')[0]}#${code}`;
        box.replaceChildren(h('div.param', { style: 'display:grid;grid-template-columns:1fr' }, h('p.code', { style: 'font-size:26px' }, code), h('small', {}, 'ส่งลิงก์นี้ให้ลูกค้า ใครมีลิงก์ก็เข้าได้ และรหัสนี้แสดงครั้งเดียว'),
          h('input', { value: link, readOnly: true, 'aria-label': 'ลิงก์ของลูกค้า' }), h('div.row', {}, btn('คัดลอกลิงก์', async () => { await navigator.clipboard.writeText(link); toast('คัดลอกแล้ว'); }, 'main'))));
      };
      const make = async () => { const { code } = await api('access.new', { robot: r.id }); r.open = true; state(); share(code); };
      const access = h('div.row');
      const state = () => access.replaceChildren(...(r.open ? [again('เปลี่ยนรหัสลูกค้า', 'รหัสเก่าจะใช้ไม่ได้ กดอีกครั้ง', make), again('ปิดหน้าลูกค้า', 'กดอีกครั้งเพื่อปิด', async () => { await api('access.off', { robot: r.id }); r.open = false; state(); box.replaceChildren(); })] : [btn('สร้างลิงก์ให้ลูกค้า', make)]));
      state();
      list.append(h('div.item', { style: 'display:grid;gap:12px' }, h('div.row', {}, h('div.grow', {}, h('h3', {}, r.name), r.customer && h('p.dim', {}, r.customer),
        h('small', {}, `ความรู้ ${r.docs} เรื่อง, วันนี้คุย ${r.talks} ครั้ง, ค่า AI 30 วัน ${r.usd30.toFixed(2)} ดอลลาร์`)), btn('ดูแลตัวนี้', () => pick(r.id, 'docs'), 'main')), access, box));
    }
    main.append(list, h('section.card', {}, h('h2', {}, 'เพิ่มหุ่นยนต์'), h('div.two', {}, field('ชื่อหุ่นยนต์', name), field('ลูกค้า', customer)),
      h('div.row', {}, btn('เพิ่ม', async () => { const r = await api('robots.add', { name: name.value, customer: customer.value }); await pick(r.id, 'robots'); toast('เพิ่มแล้ว'); }, 'main'))));
  },

  docs(main) { main.append(...knowledge({ api, docs: data.docs, reload: async keep => { await load(); if (keep) document.querySelector('.steps')?.replaceWith(keep); } })); },

  links(main) {
    const doc = h('textarea', { placeholder: 'วางเอกสาร API หรือตัวอย่างคำสั่ง curl ของอุปกรณ์' });
    main.append(h('section.card', {}, h('h2', {}, 'ให้ AI ตั้งค่าจากเอกสาร'), h('p.dim', {}, 'AI จะสร้างคำสั่งให้ในโหมดทดลอง ตรวจแล้วค่อยเปิดใช้จริง ลบรหัสหรือ token ออกจากเอกสารก่อนวาง'), doc,
      h('div.row', {}, btn('สร้างคำสั่ง', async b => {
        busy(b, 'AI กำลังอ่าน…');
        const r = await api('links.draft', { text: doc.value }); await load();
        toast(`สร้างแล้ว ${r.saved.length} คำสั่ง${r.skipped.length ? `, ข้าม ${r.skipped.length}: ${r.skipped.join('; ')}` : ''}`, !r.saved.length);
      }, 'main'))));
    const guide = h('div.stack'), pickSample = h('div.row');
    const editor = h('div'), list = h('section.card', {}, h('div.row', {}, h('h2.grow', {}, 'คำสั่งอุปกรณ์'),
      btn('เพิ่ม API', () => edit(editor, { kind: 'api' })), btn('เพิ่ม MCP', () => edit(editor, { kind: 'mcp' }))), editor);
    const MODE = { live: 'ใช้งานจริง', test: 'ทดลอง', off: 'ปิด' };
    const showSample = key => {
      const again = key === guide.dataset.key; guide.dataset.key = again ? '' : key;
      for (const b of pickSample.children) b.setAttribute('aria-pressed', b.dataset.key === guide.dataset.key);
      guide.replaceChildren(...(again ? [] : sample(SAMPLES[key], () => { edit(editor, { ...SAMPLES[key].link, mode: key === 'api' ? 'test' : 'off' }); editor.scrollIntoView({ behavior: 'smooth' }); })));
    };
    for (const [key, s] of Object.entries(SAMPLES)) { const b = btn(s.label, () => showSample(key)); b.dataset.key = key; b.setAttribute('aria-pressed', false); pickSample.append(b); }
    main.append(h('section.card', {}, h('h2', {}, 'ดูตัวอย่างการกรอก'), h('p.dim', {}, 'แบบฟอร์มที่กรอกครบแล้ว พร้อมผลตอนใช้ได้และใช้ไม่ได้ ที่อยู่และรหัสในตัวอย่างเป็นของสมมติ'), pickSample, guide));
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
    main.append(talkBox({ api, key: robot, title: 'ลองคุยกับสมองตัวจริง', note: 'คำสั่งที่ตั้งเป็นใช้งานจริงจะทำงานจริง ส่วนอุปกรณ์ในวงเน็ตของหุ่นยนต์ต้องลองที่แท็บเล็ต' }));
  },

  logs(main) {
    const list = h('div'), more = btn('ดูเก่ากว่านี้', () => next());
    let last;
    const next = async () => {
      const { logs } = await api('logs', { before: last });
      for (const l of logs) {
        last = l.id;
        const i = l.info;
        list.append(h('div.item', {}, h('small', {}, `${when(l.at)} ${{ admin: 'จากหลังบ้าน', customer: 'ลูกค้าทดลองถาม' }[l.owner] || 'จากหุ่นยนต์'}`),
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
    const f = { name: h('input', { value: s.name }), customer: h('input', { value: s.customer }), chars: h('input', { type: 'number', min: 0, value: s.max_chars }), reads: h('input', { type: 'number', min: 0, value: s.max_reads }), persona: h('textarea', { value: s.persona, placeholder: 'เช่น เป็นไกด์ประจำจังหวัดน่าน สุภาพ ขี้เล่นนิดๆ ถ้าคนถามเรื่องที่พักให้แนะนำเคาน์เตอร์ข้อมูล' }),
      model: select(s.model, { 'claude-opus-5-6': 'ฉลาดสุด (Opus 5.6)', 'claude-sonnet-5-6': 'กลางๆ (Sonnet 5.6)', 'claude-haiku-5-5': 'ประหยัดสุด (Haiku 5.5)' }),
      web: h('input', { type: 'checkbox', checked: s.web_search }), limit: h('input', { type: 'number', min: 0, value: s.daily_limit }) };
    const name = h('input', { placeholder: 'เช่น แท็บเล็ตหน้าร้าน' }), code = h('div');
    const devices = h('section.card', {}, h('h2', {}, 'จับคู่แท็บเล็ต'), h('p.dim', {}, 'สร้างรหัสที่นี่ แล้วไปใส่ในแอปหุ่นยนต์ที่ ตั้งค่า > สมอง'), h('div.row', {}, h('div.grow', {}, name), btn('สร้างรหัส', async () => {
      const r = await api('devices.add', { name: name.value });
      code.replaceChildren(h('p.code', {}, r.code), h('small', {}, 'ใช้ได้ครั้งเดียวภายใน 15 นาที'));
    }, 'main')), code);
    for (const d of data.devices) devices.append(h('div.item', {}, h('div.row', {}, h('div.grow', {}, h('h3', {}, d.name), h('small', {}, d.paired ? `คุยล่าสุด ${when(d.last_seen)}` : 'ยังไม่ได้ใส่รหัส')), del('ยกเลิกเครื่องนี้', async () => { await api('devices.delete', { id: d.id }); await load(); }))));
    main.append(devices, h('section.card', {}, h('h2', {}, 'นิสัยและความฉลาด'), h('div.two', {}, field('ชื่อหุ่นยนต์', f.name), field('ลูกค้า', f.customer)), field('นิสัยและหน้าที่', f.persona),
      h('div.two', {}, field('สมอง', f.model), field('คุยได้สูงสุดต่อวัน (ครั้ง)', f.limit, 'กันค่า AI บานปลาย')), h('div.two', {}, field('ความจุคลัง (ตัวอักษร)', f.chars, '1 ล้านตัวอักษรเท่ากับหนังสือราว 500 หน้า'), field('ลูกค้าให้ AI อ่านภาพได้ต่อวัน (หน้า)', f.reads, 'รูปภาพและ PDF สแกนเสียค่า AI ทุกหน้า')), h('label.c', {}, f.web, 'ให้ค้นอินเทอร์เน็ตได้'),
      h('div.row', {}, btn('บันทึก', async () => { await api('settings.save', { name: f.name.value, customer: f.customer.value, max_chars: Number(f.chars.value), max_reads: Number(f.reads.value), persona: f.persona.value, model: f.model.value, web_search: f.web.checked, daily_limit: Number(f.limit.value) }); await load(); toast('บันทึกแล้ว'); }, 'main'))),
    h('div.row', {}, btn('ออกจากระบบ', logout), data.robots.length > 1 && del('ลบหุ่นยนต์ตัวนี้และความรู้ทั้งหมด', async () => { await api('robots.delete'); robot = undefined; await load('robots'); toast('ลบแล้ว'); })));
  },
};

const verdict = r => {
  const o = outcome(r);
  return h('div.result' + (r.ok ? '' : '.no'), {}, h('b', {}, o.title), h('pre', {}, r.text), h('small', {}, o.hint), r.tools?.length && h('ul', {}, r.tools.map(t => h('li', {}, h('b', {}, t.name), t.about && ` ${t.about}`))));
};
function sample(s, use) {
  const form = h('div'), talk = (r, say) => [verdict(r), say && h('div.said', {}, say)];
  edit(form, s.link, s.secret);
  return [h('h3', {}, '1. กรอกแบบนี้'), h('fieldset', { disabled: true }, form), h('dl', {}, s.how.flatMap(([t, d]) => [h('dt', {}, t), h('dd', {}, d)])),
    h('h3', {}, '2. พอมีคนพูด'), h('div.said.me', {}, s.say), h('pre.dim', {}, s.sent),
    h('h3', {}, '3. ถ้าใช้ได้'), ...talk(...s.good), h('h3', {}, '4. ถ้าใช้ไม่ได้ จะบอกว่าต้องแก้ตรงไหน'), ...s.bad.flatMap(b => talk(...b)),
    h('div.row', {}, btn('ใช้ตัวอย่างนี้เป็นแบบ', use, 'main'), h('small', {}, 'เปิดฟอร์มที่กรอกไว้ให้ แก้เป็นของจริงแล้วค่อยบันทึก'))].filter(Boolean);
}

/** demo คือข้อความในช่องรหัสของตัวอย่าง ถ้ามี ฟอร์มจะดูได้อย่างเดียว */
function edit(place, l, demo) {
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
    auth_header: h('input', { value: v.auth_header }), secret: h('input', { type: 'password', autocomplete: 'off', placeholder: demo || (v.has_secret ? 'มีอยู่แล้ว เว้นว่างไว้ถ้าไม่เปลี่ยน' : 'เช่น Bearer xxxx') }),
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
    api0 ? h('div', { style: 'display:grid;gap:14px;grid-template-columns:110px 1fr' }, field('วิธีส่ง', f.method), field('ที่อยู่ (URL)', f.url, 'ถ้า token อยู่ใน URL ให้พิมพ์ {token} แทน แล้วใส่ตัวจริงในช่องรหัส')) : field('ที่อยู่ MCP (https)', f.url),
    api0 && h('h3', {}, 'ข้อมูลที่ AI ต้องเติม'), api0 && params, api0 && h('div.row', {}, btn('เพิ่มช่องข้อมูล', () => addParam())),
    api0 && field('รูปแบบข้อมูลที่ส่ง (JSON)', f.body, 'ใส่ {ชื่อช่อง} ตรงที่ให้ AI เติม เว้นว่างได้ถ้าส่งทุกช่องตรงๆ'),
    h('div.two', {}, api0 && field('ชื่อ header ของรหัส', f.auth_header), field('รหัสหรือ token', f.secret, 'เก็บบนเซิร์ฟเวอร์ ไม่แสดงกลับมาอีก')),
    api0 && h('label.c', {}, f.confirm, 'ให้หุ่นยนต์ถามยืนยันก่อนทำ (แนะนำสำหรับการเคลื่อนที่หรือปลดล็อก)'),
    !demo && h('div.row', {}, btn('บันทึก', async () => {
      const out = { id: v.id, kind: v.kind, params: api0 ? read() : [] };
      for (const [k, el] of Object.entries(f)) out[k] = el.type === 'checkbox' ? el.checked : el.value;
      if (!out.secret) delete out.secret;
      await api('links.save', out); await load(); toast('บันทึกแล้ว');
    }, 'main'), btn('ยกเลิก', () => place.replaceChildren()),
    api0 && v.id && v.url && v.place === 'cloud' && btn('ทดสอบส่งจริง', () => {
      const ins = v.params.map(p => [p, p.type === 'yesno' ? h('input', { type: 'checkbox' }) : p.choices?.length ? select(p.choices[0], Object.fromEntries(p.choices.map(c => [c, c]))) : h('input', { type: p.type === 'number' ? 'number' : 'text' })]);
      const out = h('div');
      tryBox.replaceChildren(h('div.param', {}, ins.map(([p, i]) => field(p.name, i)), btn('ส่งเลย', async () => {
        const args = {};
        for (const [p, i] of ins) { if (p.type === 'yesno') args[p.name] = i.checked; else if (i.value !== '') args[p.name] = p.type === 'number' ? Number(i.value) : i.value; }
        const r = await api('links.fire', { id: v.id, args }); out.replaceChildren(verdict(r));
      }, 'main')), out);
    }),
    !api0 && v.id && v.url && btn('ทดสอบการเชื่อมต่อ', async b => { busy(b, 'กำลังต่อ…'); tryBox.replaceChildren(verdict(await api('links.probe', { id: v.id }))); })), tryBox));
  if (!demo) f.title.focus();
}

token ? load().catch(e => { if (token) { app.replaceChildren(h('main', {}, h('p', {}, e.message), h('div.row', {}, btn('ลองใหม่', () => load()), btn('ออกจากระบบ', logout)))); } }) : showLogin();
