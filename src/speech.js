// หูและปาก: ในแอปใช้ของ Android, ในเบราว์เซอร์ใช้ของเบราว์เซอร์
import { Capacitor, registerPlugin } from '@capacitor/core';
import { SpeechRecognition as Ear } from '@capacitor-community/speech-recognition';
import { TextToSpeech as Mouth } from '@capacitor-community/text-to-speech';

import { playSpeech } from './player.js';

const RobotVoice = registerPlugin('RobotVoice'); // มีในแอปที่ติดตั้งตั้งแต่เวอร์ชัน 3
const native = Capacitor.isNativePlatform();
// เสียงไทยในเครื่องส่วนใหญ่เป็นผู้หญิง จึงลดระดับเสียง (pitch) และขยายช่องเสียง (size) ให้เป็นผู้ชาย
const DEEP = [{ pitch: .8, size: .9, plain: .7 }, { pitch: .72, size: .85, plain: .5 }, { pitch: .62, size: .8, plain: .3 }];
let deep = DEEP[1];
export function setDepth(i) { deep = DEEP[i] || DEEP[1]; }
const MALE = /(^|[^e])male|niwat|smtm/i;
const WebEar = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
let active;

export async function askMic() {
  if (native) {
    if (!(await Ear.available()).available) return false;
    return (await Ear.requestPermissions()).speechRecognition === 'granted';
  }
  return !!WebEar;
}

/** ฟังหนึ่งประโยค คืนข้อความ หรือ '' ถ้าไม่ได้ยินอะไร; โยน error เมื่อใช้ไมค์ไม่ได้ */
export async function listen(onPartial = () => {}) {
  // บางเครื่องเงียบหายไปเลยถ้าไม่ได้ยินเสียง จึงตัดจบเองที่ 15 วินาที
  let t;
  const limit = new Promise(r => { t = setTimeout(() => { stopListening(); r(''); }, 15000); });
  try { return await Promise.race([hearOnce(onPartial), limit]); } finally { clearTimeout(t); }
}
async function hearOnce(onPartial) {
  if (native) {
    try {
      const { matches } = await Ear.start({ language: 'th-TH', maxResults: 1, partialResults: false, popup: false });
      return matches?.[0] || '';
    } catch (e) {
      if (/no match|no speech|busy|client side|understand/i.test(e.message)) return '';
      throw e;
    }
  }
  if (!WebEar) throw new Error('unsupported');
  return new Promise((ok, no) => {
    let heard = '', bad;
    active = new WebEar();
    active.lang = 'th-TH';
    active.interimResults = true;
    active.onresult = e => { heard = [...e.results].map(r => r[0].transcript).join(''); onPartial(heard); };
    active.onerror = e => { if (!/no-speech|aborted/.test(e.error)) bad = new Error(e.error); };
    active.onend = () => bad ? no(bad) : ok(heard);
    active.start();
  });
}
export function stopListening() { if (native) Ear.stop().catch(() => {}); else active?.stop(); }

/** พูดจนจบ คืน false ถ้าเครื่องไม่มีเสียงไทย (ยังขยับปากตามความยาวข้อความ) */
export async function speak(text, mouth) {
  const silent = () => { mouth.start(); return new Promise(r => setTimeout(() => r(false), 500 + mouth.length * 1000)); };
  try {
    if (native && Capacitor.isPluginAvailable('RobotVoice')) {
      try {
        const { audio, male } = await RobotVoice.synthesize({ text, pitch: deep.pitch, rate: 1.05 / deep.size });
        const size = male ? .97 : deep.size;
        await playSpeech(Uint8Array.from(atob(audio), c => c.charCodeAt(0)).buffer, mouth, size);
        return true;
      } catch (e) { console.warn('voice', e); }
    }
    if (native) {
      const words = await Mouth.addListener('onRangeStart', e => mouth.sync(e.start));
      const begin = setTimeout(mouth.start, 350); // บางเครื่องไม่ส่งสัญญาณคำ
      try { await Mouth.speak({ text, lang: 'th-TH', rate: 1.05, pitch: deep.plain }); mouth.finish(); return true; }
      finally { clearTimeout(begin); words.remove(); }
    }
    if (!globalThis.speechSynthesis) return silent();
    const voices = await new Promise(r => {
      const v = speechSynthesis.getVoices();
      if (v.length) return r(v);
      speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices());
      setTimeout(() => r(speechSynthesis.getVoices()), 600);
    });
    const thai = voices.filter(v => /^th/i.test(v.lang)), man = thai.find(v => MALE.test(v.name)), voice = man || thai[0];
    if (!voice) return silent();
    return await new Promise(r => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = 'th-TH'; u.pitch = man ? 1 : deep.plain; u.rate = 1.05;
      const end = v => { clearTimeout(t); r(v); };
      const t = setTimeout(() => { speechSynthesis.cancel(); end(false); }, 4000 + text.length * 160);
      u.onstart = () => mouth.start(); u.onboundary = e => mouth.sync(e.charIndex);
      u.onend = () => { mouth.finish(); end(true); }; u.onerror = () => end(false);
      speechSynthesis.speak(u);
    });
  } catch { return silent(); }
}
