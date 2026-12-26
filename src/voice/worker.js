// สร้างเสียงแยกจากหน้าจอ หน้าหุ่นยนต์จะได้ไม่กระตุก
import { makeVoice } from './engine.js';
let voice;
self.onmessage = async ({ data: { id, base, text } }) => {
  try {
    voice ||= makeVoice(base);
    if (text === undefined) { await voice.load(); postMessage({ id }); return; }
    const wave = await voice.speak(text);
    postMessage({ id, wave }, [wave.buffer]);
  } catch (e) { postMessage({ id, error: String(e?.message || e) }); }
};
