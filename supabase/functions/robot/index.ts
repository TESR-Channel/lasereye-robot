// สมองและหลังบ้านของหุ่นยนต์ มีการตรวจสิทธิ์ในตัว: /chat ใช้ token ของแท็บเล็ต, /admin/* ใช้ token ของเจ้าของ, /my/* ใช้ token ของลูกค้าซึ่งเห็นหุ่นยนต์ตัวเดียว
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';
import { Oops } from './db.ts';
import { customer, device, enter, isAdmin, login, pair } from './auth.ts';
import { admin, my } from './admin.ts';
import { talk } from './brain.ts';
import { voice } from './voice.ts';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, content-type', 'Access-Control-Allow-Methods': 'POST' };
const send = (status: number, data: unknown) => Response.json(data ?? {}, { status, headers: cors });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  try {
    if (req.method !== 'POST') throw new Oops(405, 'method', 'ใช้ POST');
    const path = new URL(req.url).pathname.replace(/^.*?\/robot(?=\/|$)/, '').slice(1);
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /, '');
    const body = await req.json().catch(() => ({})) ?? {};
    if (path === 'login') return send(200, { token: await login(req, body.password ?? '') });
    if (path === 'pair') return send(200, await pair(req, body.code ?? ''));
    if (path === 'enter') return send(200, { token: await enter(req, body.code ?? '') });
    if (path === 'chat') {
      const d = await device(token);
      if (!d) throw new Oops(401, 'pair', 'แท็บเล็ตนี้ยังไม่ได้จับคู่');
      return send(200, await talk(d.robot, d.owner, body));
    }
    if (path === 'voice') {
      if (!await device(token)) throw new Oops(401, 'pair', 'แท็บเล็ตนี้ยังไม่ได้จับคู่');
      return new Response(await voice(body), { headers: { ...cors, 'Content-Type': 'audio/mpeg' } });
    }
    if (path.startsWith('admin/')) {
      if (!await isAdmin(token)) throw new Oops(401, 'login', 'เข้าสู่ระบบก่อน');
      return send(200, await admin(path.slice(6), body));
    }
    if (path.startsWith('my/')) {
      const robot = await customer(token);
      if (!robot) throw new Oops(401, 'login', 'ใส่รหัสเข้าใช้งานก่อน');
      return send(200, await my(path.slice(3), robot, body));
    }
    throw new Oops(404, 'path', 'ไม่พบ');
  } catch (e) {
    if (e instanceof Oops) return send(e.status, { error: e.code, message: e.message });
    console.error(e);
    if (e instanceof Anthropic.AuthenticationError) return send(502, { error: 'key', message: 'Claude API key ใช้ไม่ได้' });
    if (e instanceof Anthropic.RateLimitError) return send(503, { error: 'busy', message: 'Claude รับคำถามไม่ทัน ลองใหม่อีกครู่' });
    if (e instanceof Anthropic.APIError) return send(502, { error: 'ai', message: /credit|billing/i.test(e.message) ? 'เครดิต Claude API หมด' : 'Claude ตอบไม่ได้ตอนนี้' });
    return send(500, { error: 'server', message: 'เซิร์ฟเวอร์มีปัญหา' });
  }
});
