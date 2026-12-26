// คลังความรู้: โยนไฟล์ เห็นความคืบหน้า ดูและลบ ใช้ทั้งหน้าเจ้าของและหน้าลูกค้า
import { batches, csvParts, decode, imageData, pdfParts } from './files.js';
import { btn, busy, del, field, h, toast, when } from './ui.js';

const KIND = { pdf: 'PDF', csv: 'ตาราง', text: 'ข้อความ', image: 'รูปภาพ' };

export function knowledge({ api, docs, reload }) {
  const files = h('input', { type: 'file', multiple: true, accept: '.pdf,.csv,.tsv,.txt,.md,.jpg,.jpeg,.png,.webp', className: 'pick' });
  const scan = h('input', { type: 'checkbox' }), status = h('div.steps', { role: 'status' });
  const title = h('input', { placeholder: 'เช่น โปรโมชันเดือนนี้' }), body = h('textarea', { placeholder: 'พิมพ์หรือวางข้อมูลที่อยากให้หุ่นยนต์รู้' });
  const ocr = async image => (await api('docs.ocr', { image })).text;

  async function store(name, kind, parts, say = () => {}) {
    const { id } = await api('docs.open', { title: name, kind });
    try {
      const all = batches(parts);
      for (const [i, b] of all.entries()) { say(`กำลังจำ ${i + 1}/${all.length}`); await api('docs.add', { id, parts: b }); }
      await api('docs.close', { id });
    } catch (e) { await api('docs.delete', { id }).catch(() => {}); throw e; } // ไม่ทิ้งเรื่องที่เก็บไม่ครบไว้
  }
  async function read(f, say) {
    const buf = await f.arrayBuffer(), name = f.name.replace(/\.[^.]+$/, '');
    if (/\.pdf$/i.test(f.name)) return store(name, 'pdf', await pdfParts(buf, { scan: scan.checked, ocr, onPage: (n, all, ai) => say(`กำลังอ่านหน้า ${n}/${all}${ai ? ' (AI อ่านจากภาพ)' : ''}`) }), say);
    if (/\.(csv|tsv)$/i.test(f.name)) return store(name, 'csv', csvParts(decode(buf)), say);
    if (/\.(txt|md)$/i.test(f.name)) return store(name, 'text', [{ page: 1, text: decode(buf) }], say);
    if (/\.(jpe?g|png|webp)$/i.test(f.name)) { say('AI กำลังอ่านภาพ'); return store(name, 'image', [{ page: 1, text: await ocr(await imageData(f)) }], say); }
    throw new Error('ยังไม่รองรับไฟล์ชนิดนี้ ใช้ PDF, TXT, CSV, JPG หรือ PNG');
  }
  let working = false;
  async function take(list) {
    if (working || !list.length) return;
    working = true; drop.classList.add('busy'); files.disabled = true;
    const rows = [...list].map(f => { const s = h('span', {}, 'รอคิว'); const el = h('p', {}, h('b', {}, f.name), ' ', s); return { f, s, el }; });
    status.replaceChildren(...rows.map(r => r.el));
    let bad = 0;
    for (const { f, s, el } of rows) try {
      await read(f, t => { s.textContent = t; }); s.textContent = 'เรียนรู้แล้ว'; el.className = 'live';
    } catch (e) { console.warn(e); bad++; s.textContent = e.code || e.name === 'Error' ? e.message : 'เปิดไฟล์นี้ไม่ได้'; el.className = 'err'; }
    working = false;
    const done = rows.length - bad;
    try { await reload(status); } catch (e) { toast(e.message, true); }
    toast(bad ? `เรียนรู้แล้ว ${done} ไฟล์ ไม่สำเร็จ ${bad} ไฟล์` : `เรียนรู้แล้ว ${done} ไฟล์ ลองถามได้เลย`, bad > 0);
  }
  files.onchange = () => take(files.files);
  const drop = h('label.drop', {}, files, h('b', {}, 'ลากไฟล์มาวางที่นี่ หรือกดเพื่อเลือก'), h('small', {}, 'PDF, TXT, CSV, JPG, PNG เลือกได้หลายไฟล์พร้อมกัน'));
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); take(e.dataTransfer.files); };

  const add = h('section.card', {}, h('h2', {}, 'ใส่ความรู้ให้หุ่นยนต์'), drop, status,
    h('label.c', {}, scan, 'PDF มีตารางหรือรูปเยอะ ให้ AI อ่านจากภาพทุกหน้า (ช้ากว่า)'),
    h('details', {}, h('summary', {}, 'หรือพิมพ์เอง'), h('div.stack', {}, field('เรื่อง', title), field('เนื้อหา', body),
      h('div.row', {}, btn('ให้หุ่นยนต์จำ', async b => {
        if (!title.value.trim() || !body.value.trim()) throw new Error('ใส่ชื่อเรื่องและเนื้อหาก่อน');
        busy(b, 'กำลังจำ…'); await store(title.value, 'text', [{ page: 1, text: body.value }]); await reload(); toast('หุ่นยนต์จำแล้ว ลองถามได้เลย');
      }, 'main')))));

  const q = h('input', { placeholder: 'เช่น เปิดกี่โมง', 'aria-label': 'คำค้น' }), found = h('div');
  const list = h('section.card', {}, h('h2', {}, `หุ่นยนต์รู้แล้ว ${docs.filter(d => d.ready).length} เรื่อง`));
  if (docs.length) list.append(h('div.row', {}, h('div.grow', {}, q), btn('ค้นในคลัง', async () => {
    const r = await api('docs.search', { text: q.value });
    found.replaceChildren(...(r.found.length ? r.found.map(x => h('div.item', {}, h('small', {}, `${x.title} ส่วนที่ ${x.page}`), h('pre', {}, x.body))) : [h('p.dim', {}, 'ไม่พบ ลองใช้คำอื่น หรือเพิ่มข้อมูลเรื่องนี้')]));
  })), found);
  else list.append(h('p.dim', {}, 'ยังว่างอยู่ ใส่ไฟล์แรกได้เลย'));
  for (const d of docs) {
    const view = h('div'), on = h('input', { type: 'checkbox', checked: d.enabled });
    on.onchange = async () => { try { await api('docs.toggle', { id: d.id, enabled: on.checked }); } catch (e) { on.checked = !on.checked; toast(e.message, true); } };
    list.append(h('div.item', {}, h('div.row', {}, h('div.grow', {}, h('h3', {}, d.title), h('small', {}, d.ready ? `${KIND[d.kind] || d.kind}, ${d.chars.toLocaleString()} ตัวอักษร, ${when(d.created_at)}` : 'เพิ่มไม่จบ ลบแล้วเพิ่มใหม่')),
      d.ready && h('label.c', {}, on, 'ใช้'),
      d.ready && btn('ดู', async () => { if (view.childNodes.length) return view.replaceChildren(); const r = await api('docs.read', { id: d.id }); view.replaceChildren(h('pre', {}, r.parts.map(p => `[${p.page}] ${p.body}`).join('\n\n'))); }),
      del('ลบ', async () => { await api('docs.delete', { id: d.id }); await reload(); })), view));
  }
  return [add, list];
}
