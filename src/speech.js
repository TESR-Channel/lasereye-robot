// หูและปาก: ในแอปใช้ของ Android, ในเบราว์เซอร์ใช้ของเบราว์เซอร์
import { Capacitor, registerPlugin } from '@capacitor/core';
import { SpeechRecognition as Ear } from '@capacitor-community/speech-recognition';
import { TextToSpeech as Mouth } from '@capacitor-community/text-to-speech';

import { playSpeech, stopPlay, resumePlay } from './player.js';
import { APPLE, micMode, speakerReady } from './session.js';
import { loadVoice, makeSpeech } from './voice/client.js';

const RobotVoice = registerPlugin('RobotVoice'); // มีในแอปที่ติดตั้งตั้งแต่เวอร์ชัน 3
const native = Capacitor.isNativePlatform();
// เสียงไทยในเครื่องส่วนใหญ่เป็นผู้หญิง จึงลดระดับเสียง (pitch) และขยายช่องเสียง (size) ให้เป็นผู้ชาย
const DEEP = [{ pitch: .72, size: .85, plain: .5, man: .94, robot: .35 }, { pitch: .62, size: .78, plain: .35, man: .87, robot: .75 }, { pitch: .54, size: .73, plain: .2, man: .81, robot: 1 }];
let deep = DEEP[1];
export function setDepth(i) { deep = DEEP[i] || DEEP[1]; }

// เสียงผู้ชายจริงจากเซิร์ฟเวอร์ ถ้าใช้ไม่ได้ก็กลับไปใช้เสียงในเครื่อง แล้วค่อยลองใหม่ทีหลัง
let cloud = null, cloudRest = 0, source = '';
const kept = new Map();
export function useVoice(fn) { cloud = fn; cloudRest = 0; kept.clear(); }
/** 'cloud', 'own' หรือ 'device': ครั้งล่าสุดใช้เสียงจากไหน */
export const voiceSource = () => source;
let trouble = '';
/** เหตุที่เสียงไม่ออกครั้งล่าสุด ไว้ดูในหน้าตั้งค่า */
export const voiceTrouble = () => trouble;
async function speakCloud(text, mouth) {
  if (!cloud || Date.now() < cloudRest) return false;
  try {
    const level = DEEP.indexOf(deep), id = `${level} ${text}`;
    const data = kept.get(id) || await cloud(text, level);
    if (kept.size > 20) kept.delete(kept.keys().next().value);
    kept.set(id, data);
    await playSpeech(data.slice(0), mouth, deep.man, deep.robot);
    return true;
  } catch (e) {
    console.warn('cloud voice', e);
    cloudRest = Date.now() + (e.code === 'voice' ? 6 * 3600000 : e.code === 'voice-limit' ? 600000 : 30000); // 'voice' = ยังไม่ได้ตั้งค่าเสียงบนเซิร์ฟเวอร์
    return false;
  }
}
// เสียงผู้ชายที่แอปสร้างเอง ใช้เสียงของเครื่อง (มักเป็นผู้หญิง) เฉพาะเมื่อเครื่องนี้โหลดเสียงผู้ชายไม่ได้จริงๆ
// ถ้าแค่ช้าหรือระบบเสียงถูกพัก ให้เงียบแล้วชวนแตะฟัง ดีกว่าเสียงเปลี่ยนไปมา
export const prepareVoice = () => { loadVoice().catch(e => console.warn('own voice', e)); };
/** แบ่งคำตอบเป็นท่อนตามเว้นวรรค ท่อนแรกๆ สั้นเพื่อให้เริ่มพูดเร็วและไม่สะดุดระหว่างท่อน คืน [[ข้อความ, ตำแหน่งเริ่ม]] */
export function chunks(text, sizes = [42, 70, 110]) {
  const out = [];
  let now = '', from = 0, at = 0;
  for (const part of text.match(/\s*\S+\s*/g) || []) {
    if (now && now.length + part.length > sizes[Math.min(out.length, sizes.length - 1)]) { out.push([now, from]); from = at; now = ''; }
    now += part; at += part.length;
  }
  if (now) out.push([now, from]);
  return out;
}
let halted = false;
/** หยุดพูดทันที เช่น คนพูดแทรก */
export function stopSpeaking() {
  halted = true; stopPlay();
  if (!native) globalThis.speechSynthesis?.cancel();
}
/** คืน 'ok', 'silent' หรือ 'none' (เครื่องนี้ใช้เสียงนี้ไม่ได้); ready คือสัญญาว่าลำโพงพร้อมแล้ว */
async function speakOwn(text, mouth, ready) {
  try { await within(loadVoice(), 12000); } catch (e) { console.warn('own voice', e); trouble = `load ${e.message}`; return e.message === 'timeout' ? 'silent' : 'none'; }
  const parts = chunks(text), total = text.length || 1, skip = e => { if (e.message !== 'nothing to say') throw e; };
  // สร้างเสียงท่อนถัดไประหว่างที่ท่อนนี้กำลังพูด
  if (!parts.length) { trouble = 'nothing to say'; return 'silent'; }
  let wave = makeSpeech(parts[0][0]), played = 0;
  try {
    for (let i = 0; i < parts.length && !halted; i++) {
      const now = wave, [, from] = parts[i];
      if (i + 1 < parts.length) { wave = now.catch(() => {}).then(() => makeSpeech(parts[i + 1][0])); wave.catch(() => {}); }
      const sound = await now.catch(skip);
      if (!i) await ready;
      if (!sound || halted) continue;
      await playSpeech(sound, mouth, deep.man, deep.robot, [from / total, (from + parts[i][0].length) / total], played > 0);
      played++;
    }
  } catch (e) { console.warn('own voice', e); trouble = e.message; return 'silent'; }
  if (!played && !halted) trouble = 'nothing to say';
  return played || halted ? 'ok' : 'silent';
}
const MALE = /(^|[^e])male|niwat|smtm/i;
const WebEar = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
let active, hearing = Promise.resolve();
const wait = ms => new Promise(r => setTimeout(r, ms));
const within = (p, ms) => Promise.race([p, wait(ms).then(() => { throw new Error('timeout'); })]);

export async function askMic() {
  if (native) {
    if (!(await Ear.available()).available) return false;
    return (await Ear.requestPermissions()).speechRecognition === 'granted';
  }
  return !!WebEar;
}

/** ฟังหนึ่งประโยค คืนข้อความ หรือ '' ถ้าไม่ได้ยินอะไร; โยน error เมื่อใช้ไมค์ไม่ได้
 *  onSignal('open') ไมค์พร้อม, 'voice' ได้ยินเสียงคน, 'end' พูดจบแล้ว */
export async function listen(onPartial = () => {}, onSignal = () => {}) {
  // บางเครื่องเงียบหายไปเลยถ้าไม่ได้ยินเสียง จึงตัดจบเองที่ 15 วินาที
  let t;
  const limit = new Promise(r => { t = setTimeout(() => { stopListening(); r(''); }, 15000); });
  micMode();
  const turn = hearOnce(onPartial, onSignal);
  hearing = turn.catch(() => {});
  try { return await Promise.race([turn, limit]); } finally { clearTimeout(t); } // ผู้เรียกเป็นคนคืนโหมดลำโพงเมื่อเลิกฟังจริง จะได้ไม่สลับไปมาระหว่างรอบ
}
async function hearOnce(onPartial, onSignal) {
  if (native) {
    const note = await Ear.addListener('listeningState', e => onSignal(e.status === 'started' ? 'voice' : 'end'));
    onSignal('open');
    try {
      const { matches } = await Ear.start({ language: 'th-TH', maxResults: 1, partialResults: false, popup: false });
      return matches?.[0] || '';
    } catch (e) {
      if (/no match|no speech|busy|client side|understand/i.test(e.message)) return '';
      throw e;
    } finally { note.remove(); }
  }
  if (!WebEar) throw new Error('unsupported');
  return new Promise((ok, no) => {
    let heard = '', bad;
    active = new WebEar();
    active.lang = 'th-TH';
    active.interimResults = true;
    active.onresult = e => { heard = [...e.results].map(r => r[0].transcript).join(''); onSignal('voice'); onPartial(heard); };
    active.onaudiostart = () => onSignal('open'); active.onspeechstart = () => onSignal('voice'); active.onspeechend = () => onSignal('end');
    active.onerror = e => { if (!/no-speech|aborted/.test(e.error)) bad = new Error(e.error); };
    active.onend = () => bad ? no(bad) : ok(heard);
    active.start();
  });
}
export function stopListening() { if (native) Ear.stop().catch(() => {}); else active?.stop(); }

/** เรียกในจังหวะที่ผู้ใช้กดปุ่ม iPhone จึงยอมให้หุ่นยนต์พูดเองในครั้งต่อๆ ไป */
export function unlockVoice() {
  if (native || !globalThis.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(' ');
  u.volume = 0; speechSynthesis.speak(u);
}

const pieces = (text, max) => { // ประโยคยาวแบ่งเป็นท่อน เพราะ Chrome ตัดเสียงกลางคันเมื่อพูดยาวเกิน 15 วินาที
  const out = [];
  let from = 0;
  while (text.length - from > max) {
    const cut = text.lastIndexOf(' ', from + max), to = cut > from ? cut + 1 : from + max;
    out.push([text.slice(from, to), from]); from = to;
  }
  return [...out, [text.slice(from), from]];
};

let current; // ถือไว้ ไม่ให้เบราว์เซอร์ลบทิ้งก่อนพูดจบ
/** คืน 'done' พูดจบ, 'dead' ไม่เริ่มพูดเลย, 'cut' เริ่มแล้วแต่ค้าง */
function utter(text, offset, voice, pitch, mouth, startLimit) {
  return new Promise(r => {
    const u = current = new SpeechSynthesisUtterance(text);
    let alive = false, t;
    const end = v => { clearTimeout(t); u.onstart = u.onboundary = u.onend = u.onerror = null; r(v); };
    const live = () => {
      if (alive) return;
      alive = true; clearTimeout(t);
      t = setTimeout(() => { speechSynthesis.cancel(); end('cut'); }, 4000 + text.length * 200);
    };
    t = setTimeout(() => { speechSynthesis.cancel(); end('dead'); }, startLimit);
    u.voice = voice; u.lang = 'th-TH'; u.pitch = pitch; u.rate = 1.05; u.volume = 1;
    u.onstart = () => { live(); mouth.start(); };
    u.onboundary = e => { live(); mouth.sync(offset + e.charIndex); };
    u.onend = () => end(alive ? 'done' : 'dead'); u.onerror = () => end(alive ? 'cut' : 'dead');
    speechSynthesis.resume(); // เผื่อค้างอยู่ในสถานะพัก
    speechSynthesis.speak(u);
  });
}

async function speakWeb(text, mouth, startLimit) {
  if (!globalThis.speechSynthesis) return 'no-voice';
  const voices = await new Promise(r => {
    const v = speechSynthesis.getVoices();
    if (v.length) return r(v);
    speechSynthesis.onvoiceschanged = () => r(speechSynthesis.getVoices());
    setTimeout(() => r(speechSynthesis.getVoices()), 600);
  });
  const thai = voices.filter(v => /^th/i.test(v.lang)), man = thai.find(v => MALE.test(v.name)), voice = man || thai[0];
  if (!voice) return 'no-voice';
  if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); await wait(120); }
  for (const [part, offset] of pieces(text, 110)) {
    if (!part.trim()) continue;
    let how = await utter(part, offset, voice, man ? 1 : deep.plain, mouth, startLimit);
    if (how === 'dead') { await wait(300); how = await utter(part, offset, voice, man ? 1 : deep.plain, mouth, startLimit); }
    if (how === 'dead') return 'silent';
    if (halted) break;
  }
  mouth.finish();
  return 'ok';
}

async function speakNative(text, mouth) {
  if (Capacitor.isPluginAvailable('RobotVoice')) {
    try {
      const { audio, male } = await within(RobotVoice.synthesize({ text, pitch: deep.pitch, rate: 1.05 / deep.size }), 6000 + text.length * 60);
      await playSpeech(Uint8Array.from(atob(audio), c => c.charCodeAt(0)).buffer, mouth, male ? deep.man : deep.size, deep.robot);
      return 'ok';
    } catch (e) { console.warn('voice', e); }
  }
  const words = await Mouth.addListener('onRangeStart', e => mouth.sync(e.start));
  const begin = setTimeout(mouth.start, 350); // บางเครื่องไม่ส่งสัญญาณคำ
  try {
    await within(Mouth.speak({ text, lang: 'th-TH', rate: 1.05, pitch: deep.plain }), 6000 + text.length * 200);
    mouth.finish(); return 'ok';
  } catch (e) { console.warn('voice', e); Mouth.stop().catch(() => {}); return /lang/i.test(e?.message) ? 'no-voice' : 'silent'; }
  finally { clearTimeout(begin); words.remove(); }
}

/** พูดจนจบ คืน 'ok', 'silent' (เสียงไม่ออก) หรือ 'no-voice' (เครื่องไม่มีเสียงไทย) */
export async function speak(text, mouth, startLimit = 3500) {
  halted = false; resumePlay();
  // รอให้ไมค์ปิดสนิทและลำโพงพร้อม ระหว่างนั้นเริ่มสร้างเสียงไปก่อนได้เลย
  const ready = (async () => { await Promise.race([hearing, wait(APPLE ? 2500 : 900)]); await speakerReady(); })();
  let how;
  if (cloud && Date.now() >= cloudRest) { await ready; if (await speakCloud(text, mouth)) { source = 'cloud'; return 'ok'; } }
  source = 'own'; how = await speakOwn(text, mouth, ready);
  if (how === 'none') try { await ready; source = 'device'; how = await (native ? speakNative(text, mouth) : speakWeb(text, mouth, startLimit)); }
  catch (e) { console.warn('voice', e); how = 'silent'; }
  if (halted) return 'ok';
  if (how !== 'ok') { mouth.start(); await wait(Math.min(6000, 500 + mouth.length * 1000)); }
  return how;
}
