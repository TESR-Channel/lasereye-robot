import postgres from 'npm:postgres@3.4.7';
// ใช้สิทธิ์ robot_app ซึ่งเห็นเฉพาะ schema robot ไม่เห็นข้อมูลของระบบอื่นในฐานเดียวกัน
export const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, {
  max: 2, idle_timeout: 20, prepare: false,
  connection: { role: 'robot_app', search_path: 'robot' } as Record<string, string>,
});
export class Oops extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }
