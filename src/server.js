// ที่อยู่ของสมองบนเซิร์ฟเวอร์ (Supabase Edge Function "robot") ไม่ใช่ความลับ ทุกคำขอต้องมี token
export const SERVER = import.meta.env?.VITE_ROBOT_SERVER || 'https://urwlybaqxfdzgxopcnpy.supabase.co/functions/v1/robot';

export async function post(path, body, token = '', timeout = 120000, sound = false) {
  let r;
  try {
    r = await fetch(`${SERVER}/${path}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: JSON.stringify(body), signal: AbortSignal.timeout(timeout),
    });
  } catch { throw Object.assign(new Error('ต่อเซิร์ฟเวอร์ไม่ได้ เช็กอินเทอร์เน็ต'), { code: 'offline' }); }
  if (sound && r.ok) return r.arrayBuffer();
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.message || 'เซิร์ฟเวอร์มีปัญหา'), { code: data.error || 'server' });
  return data;
}
