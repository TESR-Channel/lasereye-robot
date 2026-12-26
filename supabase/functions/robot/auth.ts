import { Oops, sql } from './db.ts';

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha = async (t: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
export const random = (n: number, abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789') => {
  let out = '';
  while (out.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 256 - 256 % abc.length && out.length < n) out += abc[b % abc.length];
  return out;
};
const same = async (a: string, b: string) => {
  const [x, y] = [await sha(a), await sha(b)];
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0;
};
async function sign(text: string) {
  const secret = `${password()}|${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''}|${Deno.env.get('SUPABASE_SECRET_KEYS') ?? ''}`;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}
function password() {
  const p = Deno.env.get('ROBOT_ADMIN_PASSWORD') ?? '';
  if (p.length < 10) throw new Oops(503, 'setup', 'ยังไม่ได้ตั้งรหัสผ่านหลังบ้าน หรือรหัสสั้นกว่า 10 ตัว');
  return p;
}

// กันเดารหัส: 10 ครั้งต่อที่อยู่ และ 100 ครั้งรวม ใน 15 นาที
async function guard(req: Request) {
  const ip = (req.headers.get('x-forwarded-for') ?? '?').split(',')[0].trim().slice(0, 60);
  await sql`delete from attempts where at < now() - interval '15 minutes'`;
  const [n] = await sql`select count(*)::int as all, count(*) filter (where ip = ${ip})::int as mine from attempts`;
  if (n.mine >= 10 || n.all >= 100) throw new Oops(429, 'wait', 'ลองผิดหลายครั้งเกินไป รอ 15 นาทีแล้วลองใหม่');
  return () => sql`insert into attempts (ip) values (${ip})`;
}

export async function login(req: Request, given: string) {
  const real = password(), miss = await guard(req);
  if (!await same(String(given), real)) { await miss(); throw new Oops(401, 'password', 'รหัสผ่านไม่ถูกต้อง'); }
  const exp = String(Date.now() + 30 * 864e5);
  return `${exp}.${await sign(exp)}`;
}
export async function isAdmin(token: string) {
  const [exp, sig] = token.split('.');
  return !!sig && Number(exp) > Date.now() && await same(sig, await sign(exp));
}

export async function pair(req: Request, code: string) {
  const miss = await guard(req);
  const hash = await sha(String(code).toUpperCase().replace(/[^A-Z0-9]/g, ''));
  const token = random(40);
  const [d] = await sql`update devices set token_hash = ${await sha(token)}, pair_hash = null, last_seen = now()
    where pair_hash = ${hash} and pair_expires > now() returning name`;
  if (!d) { await miss(); throw new Oops(401, 'code', 'รหัสจับคู่ไม่ถูกต้องหรือหมดเวลาแล้ว'); }
  return { token, name: d.name };
}
export async function device(token: string) {
  if (!token) return null;
  const [d] = await sql`update devices set last_seen = now() where token_hash = ${await sha(token)} returning id, robot_id::int as robot`;
  return d ? { owner: `device:${d.id}`, robot: d.robot as number } : null;
}

// ลูกค้าเข้าด้วยรหัสของหุ่นยนต์ตัวนั้น token ผูกกับรหัส พอเจ้าของเปลี่ยนรหัส token เก่าใช้ไม่ได้ทันที
export const clean = (code: unknown) => String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export async function enter(req: Request, code: string) {
  const miss = await guard(req);
  const [r] = await sql`select id::int, access_hash from robots where access_hash = ${await sha(clean(code))}`;
  if (!r) { await miss(); throw new Oops(401, 'code', 'รหัสเข้าใช้งานไม่ถูกต้อง'); }
  const head = `c.${r.id}.${Date.now() + 30 * 864e5}`;
  return `${head}.${await sign(`${head}.${r.access_hash}`)}`;
}
export async function customer(token: string) {
  const [c, id, exp, sig] = token.split('.');
  if (c !== 'c' || !/^\d{1,9}$/.test(id ?? '') || !sig || !(Number(exp) > Date.now())) return null;
  const [r] = await sql`select access_hash from robots where id = ${id} and access_hash is not null`;
  return r && await same(sig, await sign(`c.${id}.${exp}.${r.access_hash}`)) ? Number(id) : null;
}
