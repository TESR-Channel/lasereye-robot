// การเชื่อมต่ออุปกรณ์: แปลงสิ่งที่ตั้งไว้ในหลังบ้านเป็นเครื่องมือของ AI และเป็นคำสั่ง HTTP
const HOLE = /\{([a-z][a-z0-9_]*)\}/gi;
const TYPES = { text: 'string', number: 'number', yesno: 'boolean' };

/** {token} ใน URL คือรหัสที่เก็บไว้ในช่อง secret ใช้กับอุปกรณ์ที่รับ token ในที่อยู่ เช่น Blynk หน้าหลังบ้านและบันทึกจึงไม่เห็นตัวจริง */
export const tokenInUrl = l => l.kind !== 'mcp' && /\{token\}/.test(l.url || '') && !(l.params || []).some(p => p.name === 'token');

/** คืนข้อความผิดพลาดภาษาไทย หรือ '' ถ้าใช้ได้ */
export function checkLink(l) {
  if (!/^[a-z][a-z0-9_]{1,39}$/.test(l.tool || '')) return 'ชื่อคำสั่งต้องเป็น a-z ตัวเลข หรือ _ และขึ้นต้นด้วยตัวอักษร';
  if (['search_knowledge', 'web_search'].includes(l.tool)) return 'ชื่อคำสั่งนี้ระบบใช้อยู่แล้ว';
  if (!l.title?.trim() || !l.description?.trim()) return 'ใส่ชื่อและคำอธิบายก่อน';
  if (l.kind === 'mcp' && l.mode === 'test') return 'MCP ไม่มีโหมดทดลอง เลือกปิดหรือใช้งานจริง';
  if (l.mode === 'live' || l.url) {
    let u;
    try { u = new URL(l.url.replace(HOLE, 'x')); } catch { return 'ที่อยู่ (URL) ไม่ถูกต้อง'; }
    if (!/^https?:$/.test(u.protocol)) return 'ที่อยู่ต้องขึ้นต้นด้วย http:// หรือ https://';
    if (/[{}]/.test(l.url.split('/').slice(0, 3).join('/'))) return 'ช่องข้อมูลใส่ได้หลังชื่อเครื่องเท่านั้น';
    if (l.kind === 'mcp' && u.protocol !== 'https:') return 'MCP ต้องเป็น https:// ที่เข้าจากอินเทอร์เน็ตได้';
  }
  if (l.kind === 'mcp') return '';
  const names = new Set();
  for (const p of l.params || []) {
    if (!/^[a-z][a-z0-9_]*$/i.test(p.name || '')) return 'ชื่อช่องข้อมูลต้องเป็นภาษาอังกฤษ ไม่มีเว้นวรรค';
    if (!TYPES[p.type]) return `ชนิดของช่อง ${p.name} ไม่ถูกต้อง`;
    if (names.has(p.name)) return `ช่อง ${p.name} ซ้ำกัน`;
    names.add(p.name);
  }
  if (l.body?.trim()) try { JSON.parse(l.body); } catch { return 'ข้อมูลที่ส่ง (body) ต้องเป็น JSON ที่ถูกต้อง'; }
  const url = tokenInUrl(l) ? l.url.replaceAll('{token}', '') : l.url || '';
  for (const [, n] of `${url} ${l.body || ''}`.matchAll(HOLE)) if (!names.has(n)) return `มี {${n}} แต่ยังไม่ได้เพิ่มช่องข้อมูลชื่อนี้`;
  return '';
}

export function toTool(l) {
  const properties = {};
  for (const p of l.params) {
    properties[p.name] = { type: TYPES[p.type], description: p.description || p.name };
    if (p.type === 'text' && p.choices?.length) properties[p.name].enum = p.choices;
  }
  return {
    name: l.tool,
    description: `${l.title}: ${l.description}${l.confirm ? '\nคำสั่งนี้ต้องให้คนยืนยันก่อน ระบบจะบอกให้ถามเมื่อเรียกครั้งแรก' : ''}`,
    input_schema: { type: 'object', properties, required: l.params.filter(p => p.required !== false).map(p => p.name), additionalProperties: false },
  };
}

/** ตรวจค่าที่ AI ส่งมาก่อนใช้จริง */
export function checkArgs(l, args) {
  if (!args || typeof args !== 'object') return 'ไม่มีข้อมูล';
  for (const k of Object.keys(args)) if (!l.params.some(p => p.name === k)) return `ไม่รู้จัก ${k}`;
  for (const p of l.params) {
    const v = args[p.name];
    if (v === undefined || v === null) { if (p.required !== false) return `ขาด ${p.name}`; continue; }
    if (typeof v !== TYPES[p.type]) return `${p.name} ผิดชนิด`;
    if (p.type === 'text' && p.choices?.length && !p.choices.includes(v)) return `${p.name} ต้องเป็น ${p.choices.join(', ')}`;
  }
  return '';
}

const fill = (v, args) => {
  if (typeof v === 'string') {
    const whole = v.match(/^\{([a-z][a-z0-9_]*)\}$/i);
    if (whole) return args[whole[1]];
    return v.replace(HOLE, (_, n) => args[n] ?? '');
  }
  if (Array.isArray(v)) return v.map(x => fill(x, args));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, args)]));
  return v;
};

/** @returns {{method: string, url: string, headers: Record<string, string>, body?: string}} */
export function toRequest(l, args) {
  const used = new Set([...l.url.matchAll(HOLE)].map(m => m[1]));
  const inUrl = tokenInUrl(l);
  let url = l.url.replace(HOLE, (all, n) => inUrl && n === 'token' ? (l.secret ? encodeURIComponent(l.secret) : all) : encodeURIComponent(args[n] ?? ''));
  const rest = Object.fromEntries(Object.entries(args).filter(([k]) => !used.has(k)));
  /** @type {Record<string, string>} */ const headers = {};
  if (l.secret && !inUrl) headers[l.auth_header || 'Authorization'] = l.secret;
  let body;
  if (l.method === 'GET') {
    const u = new URL(url);
    for (const [k, v] of Object.entries(rest)) u.searchParams.set(k, v);
    url = u.href;
  } else {
    const data = l.body?.trim() ? fill(JSON.parse(l.body), args) : rest;
    body = JSON.stringify(data); headers['Content-Type'] = 'application/json';
  }
  return { method: l.method, url, headers, body };
}
