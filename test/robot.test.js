import test from 'node:test';
import assert from 'node:assert/strict';
import { chunk, tokens } from '../supabase/functions/robot/text.js';
import { checkArgs, checkLink, toRequest, toTool } from '../supabase/functions/robot/links.js';
import { batches, csvParts, decode, looksBroken } from '../src/admin/files.js';

const light = { kind: 'api', tool: 'light', title: 'ไฟ', description: 'เปิดปิดไฟ', mode: 'live', method: 'POST', url: 'http://10.0.0.5/r/{room}', body: '{"on":"{on}","msg":"ไฟ {room}"}', params: [{ name: 'room', type: 'text' }, { name: 'on', type: 'yesno' }] };

test('ตัดท่อนแล้วข้อความไม่หาย', () => {
  const t = 'ก'.repeat(2000) + '\nบรรทัดสอง\n' + 'คำ '.repeat(600);
  const c = chunk(t);
  assert.ok(c.every(x => x.length <= 800));
  assert.equal(c.join('').replace(/\s/g, ''), t.replace(/\s/g, ''));
});
test('ค้นไทยได้แม้สะกด สระอำ และเลขไทยต่างแบบ', () => {
  assert.deepEqual(tokens('น้ํา ๑๒'), tokens('น้ำ 12'));
  assert.deepEqual(tokens('นํ้า'), tokens('น้ำ'));
  assert.ok(tokens('Wi-Fi ห้องประชุม').includes('fi'));
});
test('คำสั่งอุปกรณ์', () => {
  assert.equal(checkLink(light), '');
  assert.match(checkLink({ ...light, url: 'http://{room}.x/a' }), /หลังชื่อเครื่อง/);
  assert.match(checkLink({ ...light, url: 'file:///etc' }), /http/);
  assert.match(checkLink({ ...light, body: '{"a":"{nope}"}' }), /nope/);
  assert.equal(checkArgs(light, { room: 'ครัว', on: true }), '');
  assert.match(checkArgs(light, { room: 'ครัว', on: 'yes' }), /ผิดชนิด/);
  assert.match(checkArgs(light, { on: true }), /ขาด/);
  const q = toRequest({ ...light, secret: 'Bearer x' }, { room: '../a?b', on: false });
  assert.equal(q.url, 'http://10.0.0.5/r/..%2Fa%3Fb');
  assert.deepEqual(JSON.parse(q.body), { on: false, msg: 'ไฟ ../a?b' });
  assert.equal(q.headers.Authorization, 'Bearer x');
  assert.deepEqual(toTool(light).input_schema.required, ['room', 'on']);
});
test('CSV จาก Excel ไทย', () => {
  const [p] = csvParts('ชื่อ,ราคา,หมายเหตุ\n"ข้าวซอย, ไก่",50,\n\n"คำพูด ""ดี""",1,x\n');
  assert.equal(p.text, 'ชื่อ: ข้าวซอย, ไก่ | ราคา: 50\nชื่อ: คำพูด "ดี" | ราคา: 1 | หมายเหตุ: x');
  assert.equal(decode(Uint8Array.from([0xc7, 0xd1, 0xb4]).buffer), 'วัด');
});
test('แยกหน้า PDF ที่ต้องอ่านจากภาพ', () => {
  assert.ok(looksBroken('หน้า 1'));
  assert.ok(looksBroken('ท \uf70a ี่ เที \uf70a ยวน่านมีวัดและภูเขาหลายแห่ง'));
  assert.ok(looksBroken('คูมือเที่ยวนาน วัดภูมินทร เปิดทุกวัน 6 โมงเชาถึง 6 โมงเย็น คาเขาชมฟรี นํ้าพุรอนอยูที่บานโปงกิ และบานอืนๆ ในอําเภอเดียวกัน'.replace('ที่', 'ที')));
  assert.ok(!looksBroken('วัดภูมินทร์เปิดทุกวัน ตั้งแต่ 6 โมงเช้าถึง 6 โมงเย็น'));
});
test('แบ่งส่งเป็นรอบ', () => { const b = batches([{ page: 1, text: 'x'.repeat(130) }, { page: 2, text: 'y' }], 60); assert.equal(b.flat().map(p => p.text).join('').length, 131); });
test('ข้อความอ่านออกเสียงไม่หลุดเป็นคำสั่ง', async () => {
  const { ssml } = await import('../supabase/functions/robot/ssml.js');
  const s = ssml('TESR <break/> & "ดี"\u0001', 2);
  assert.ok(s.includes('ที อี เอส อาร์') && s.includes('&#60;break/&#62; &#38; &#34;ดี&#34;<') && s.includes('pitch="-10%"'));
  assert.ok(ssml('ก', 'x').includes('pitch="-6%"'));
});

test('token ใน URL ไม่หลุดและไม่ซ้ำใน header', () => {
  const l = { kind: 'api', tool: 'lamp', title: 'ไฟ', description: 'ไฟ', mode: 'live', method: 'GET', url: 'http://203.0.113.10:8080/{token}/update/V0', params: [{ name: 'value', type: 'text', choices: ['1', '0'] }] };
  assert.equal(checkLink(l), '');
  const q = toRequest({ ...l, secret: 'a/b' }, { value: '1' });
  assert.equal(q.url, 'http://203.0.113.10:8080/a%2Fb/update/V0?value=1');
  assert.deepEqual(q.headers, {});
  assert.match(toRequest({ ...l, secret: '' }, { value: '1' }).url, /token/);
  assert.match(checkLink({ ...l, url: 'http://{token}.x/a' }), /หลังชื่อเครื่อง/);
  assert.match(checkLink({ ...l, method: 'POST', body: '{"t":"{token}"}' }), /token/);
  const own = { ...l, secret: 'S', params: [...l.params, { name: 'token', type: 'text' }] };
  assert.equal(toRequest(own, { value: '1', token: 'x' }).url, 'http://203.0.113.10:8080/x/update/V0?value=1');
  assert.equal(toRequest(own, { value: '1', token: 'x' }).headers.Authorization, 'S');
});
test('ตัวอย่างการกรอกผ่านการตรวจจริง และใช้ที่อยู่สมมติ', async () => {
  const { SAMPLES } = await import('../src/admin/samples.js');
  for (const s of Object.values(SAMPLES)) {
    assert.equal(checkLink(s.link), '');
    assert.match(new URL(s.link.url).hostname, /^203\.0\.113\.|\.example\.com$/);
  }
  assert.equal(`GET ${toRequest({ ...SAMPLES.api.link, secret: '' }, { value: '1' }).url}`.replace('%7Btoken%7D', '{token}'), SAMPLES.api.sent);
});
test('ลองต่อ MCP ทั้งแบบ JSON และ SSE', async () => {
  const { probe } = await import('../supabase/functions/robot/mcp.js');
  const { outcome } = await import('../src/admin/outcome.js');
  const seen = [];
  const server = sse => async (_u, o) => {
    const m = JSON.parse(o.body); seen.push([m.method, o.headers]);
    if (!m.id) return new Response(null, { status: 202 });
    const text = JSON.stringify({ jsonrpc: '2.0', id: m.id, result: m.method === 'initialize' ? { protocolVersion: '2025-06-18' } : { tools: [{ name: 'go_to', description: 'ไป' }] } });
    return new Response(sse ? `event: message\r\ndata: {"method":"x"}\r\n\r\ndata: ${text}\r\n\r\n` : text, { headers: { 'content-type': sse ? 'text/event-stream' : 'application/json', 'mcp-session-id': 's1' } });
  };
  for (const sse of [false, true]) assert.deepEqual(await probe({ url: 'https://x/mcp', secret: 'Bearer k' }, server(sse)), { ok: true, text: 'MCP พบ 1 คำสั่ง', tools: [{ name: 'go_to', about: 'ไป' }] });
  assert.equal(seen[0][1].Authorization, 'Bearer k'); assert.equal(seen.at(-1)[1]['Mcp-Session-Id'], 's1');
  const no = await probe({ url: 'https://x/mcp' }, async () => new Response('no', { status: 401 }));
  assert.equal(no.ok, false); assert.match(outcome(no).hint, /token/);
  assert.match((await probe({ url: 'https://x' }, async () => new Response('<html>'))).text, /ผิดรูปแบบ/);
});
