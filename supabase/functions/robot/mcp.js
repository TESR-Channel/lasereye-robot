// ลองต่อ MCP แบบอ่านอย่างเดียว: ขอรายการคำสั่งที่มีให้ใช้ ไม่เรียกคำสั่งใดๆ
const VERSION = '2025-06-18';

/** อ่านคำตอบของคำขอหมายเลข id ซึ่งเซิร์ฟเวอร์ส่งมาเป็น JSON หรือเป็นสตรีม SSE ก็ได้ */
async function answer(r, id) {
  if (!r.headers.get('content-type')?.includes('text/event-stream')) return JSON.parse(await r.text());
  const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      text += (value ?? '').replace(/\r/g, '');
      const events = (done ? `${text}\n\n` : text).split('\n\n');
      text = events.pop();
      for (const e of events) {
        const data = e.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n');
        if (!data) continue;
        const m = JSON.parse(data);
        if (m.id === id) return m;
      }
      if (done) throw new Error('no answer');
    }
  } finally { reader.cancel().catch(() => {}); }
}

/** @returns {Promise<{ok: boolean, text: string, tools?: {name: string, about: string}[]}>} */
export async function probe(l, get = fetch) {
  const signal = AbortSignal.timeout(20_000);
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (l.secret) headers.Authorization = `Bearer ${l.secret.replace(/^Bearer\s+/i, '')}`;
  const post = body => get(l.url, { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', ...body }), redirect: 'manual', signal });
  try {
    const a = await post({ id: 1, method: 'initialize', params: { protocolVersion: VERSION, capabilities: {}, clientInfo: { name: 'robot', version: '1' } } });
    if (!a.ok) return { ok: false, text: `HTTP ${a.status} ${(await a.text()).slice(0, 300)}`.trim() };
    const hello = await answer(a, 1);
    if (!hello.result) return { ok: false, text: `MCP ${hello.error?.message ?? 'ไม่ตอบรับ'}`.slice(0, 300) };
    const session = a.headers.get('mcp-session-id');
    if (session) headers['Mcp-Session-Id'] = session;
    headers['MCP-Protocol-Version'] = hello.result.protocolVersion ?? VERSION;
    await (await post({ method: 'notifications/initialized' })).body?.cancel();
    const b = await post({ id: 2, method: 'tools/list' });
    if (!b.ok) return { ok: false, text: `HTTP ${b.status} ${(await b.text()).slice(0, 300)}`.trim() };
    const list = await answer(b, 2);
    if (!Array.isArray(list.result?.tools)) return { ok: false, text: `MCP ${list.error?.message ?? 'ไม่ส่งรายการคำสั่ง'}`.slice(0, 300) };
    const tools = list.result.tools.map(t => ({ name: String(t.name), about: String(t.description ?? '').slice(0, 160) }));
    return { ok: tools.length > 0, text: `MCP พบ ${tools.length} คำสั่ง`, tools };
  } catch (e) {
    if (e?.name === 'TimeoutError') return { ok: false, text: 'MCP ไม่ตอบภายใน 20 วินาที' };
    return { ok: false, text: e instanceof SyntaxError || e?.message === 'no answer' ? 'MCP ตอบกลับมาผิดรูปแบบ' : 'ติดต่อ MCP ไม่ได้' };
  }
}
