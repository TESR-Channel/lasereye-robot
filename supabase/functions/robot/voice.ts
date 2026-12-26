import { Oops } from './db.ts';
import { MAX, ssml } from './ssml.js';

// เสียงผู้ชายไทยจาก Azure Speech ถ้ายังไม่ตั้งกุญแจ แอปจะใช้เสียงในเครื่องแทน
export async function voice(input: { text?: unknown; deep?: unknown }) {
  const key = Deno.env.get('ROBOT_AZURE_SPEECH_KEY')?.trim(), region = (Deno.env.get('ROBOT_AZURE_SPEECH_REGION') ?? 'southeastasia').trim();
  if (!key) throw new Oops(503, 'voice', 'ยังไม่ได้ตั้งเสียงผู้ชายบนเซิร์ฟเวอร์');
  if (!/^[a-z0-9]{3,30}$/.test(region)) throw new Oops(503, 'voice', 'ชื่อภูมิภาคของ Azure ไม่ถูกต้อง');
  const text = typeof input.text === 'string' ? input.text.trim() : '';
  if (!text || text.length > MAX) throw new Oops(400, 'text', 'ข้อความว่างหรือยาวเกินไป');
  const r = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST', signal: AbortSignal.timeout(10000), body: ssml(text, Number(input.deep)),
    headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'lasereye-robot' },
  });
  if (!r.ok) {
    console.error('azure voice', r.status, (await r.text()).slice(0, 300));
    throw new Oops(503, r.status === 429 ? 'voice-limit' : 'voice', r.status === 429 ? 'โควตาเสียงเต็มชั่วคราว' : r.status === 401 ? 'กุญแจ Azure Speech ใช้ไม่ได้' : 'สร้างเสียงไม่ได้ตอนนี้');
  }
  return r.arrayBuffer();
}
