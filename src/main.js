import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import { Capacitor } from '@capacitor/core';
import { createFace } from './face.js';
import { createMouth } from './mouth.js';
import { think, greeting, useAI, useCloud } from './brain.js';
import { ask, pair, paired, unpair, voice, warm } from './cloud.js';
import { askMic, listen, stopListening, speak, stopSpeaking, setDepth, unlockVoice, useVoice, voiceSource, voiceTrouble, prepareVoice } from './speech.js';
import { APPLE, speakerMode } from './session.js';
import { chime, unlockAudio, restAudio } from './player.js';
import { startCamera, flipCamera, stopCamera } from './vision.js';
import { createEar } from './ear.js';
import { CALL } from './wake-words.js';
import { VERSION, markHealthy, checkUpdate, latestWeb } from './update.js';

const $ = id => document.getElementById(id);
const face = createFace($('face'));
const native = Capacitor.isNativePlatform();
let awake = false, busy = false, listening = false, canHear = false, asleep = false;
// คุยต่อเนื่อง: หลังหุ่นยนต์พูดจบหรือมีคนคุยด้วย จะเปิดฟังเองไปจนถึงเวลานี้ เงียบนานเกินก็พัก ไม่ต้องกดปุ่มทุกประโยค
// (ในแอป Android ตัวถอดเสียงมีเสียงติ๊ดทุกครั้งที่เริ่ม จึงให้ช่วงสั้นกว่า)
let listenUntil = 0;
let shortRounds = 0;
const CHAT_MS = Capacitor.isNativePlatform() || /Android/i.test(navigator.userAgent) ? 20000 : 60000;
const keepListening = () => { listenUntil = performance.now() + CHAT_MS; shortRounds = 0; };
const rest = () => { listenUntil = 0; speakerMode(); };
const chatting = () => $('auto').checked && performance.now() < listenUntil;
const howToTalk = () => $('call').checked && !preview ? 'แตะปุ่มหรือเรียก “สวัสดีเลเซอร์” เมื่ออยากคุยต่อ' : 'แตะปุ่มเมื่ออยากคุยต่อ';
let speaking = false, cutIn = false, queued = ''; // cutIn: คนกดพูดแทรก พอหยุดพูดแล้วให้ฟังต่อทันที
let hearTurn = 0, present = false, lastFace = 0, lastGreet = -1e9, camOn = false, bubbleTimer;

// สถานะรวมของหุ่นยนต์ ให้หน้าจอแต่งตัวตาม: idle, listen, think, speak
const setState = s => { document.body.dataset.state = s; };
/** said: จำนวนตัวอักษรที่พูดไปแล้ว ส่วนที่ยังไม่พูดจะจางกว่า */
function bubble(text, ms = 6000, said = text.length) {
  clearTimeout(bubbleTimer);
  $('said').textContent = text.slice(0, said); $('unsaid').textContent = text.slice(said); $('reply').className = 'on';
  bubbleTimer = setTimeout(() => { $('reply').className = ''; }, ms);
}
// โชว์สิ่งที่หุ่นยนต์ได้ยิน ถ้าเพี้ยนให้แตะแล้วแก้ในช่องพิมพ์
function showHeard(text, editable = true) {
  $('heard').hidden = !text; $('heard').classList.toggle('live', !editable);
  $('heardText').textContent = text;
}
$('heard').onclick = () => {
  if (busy) return;
  cancelHear();
  $('text').value = $('heardText').textContent; $('text').focus();
};

// ตอนว่าง เปิดหูรอฟังชื่อเรียก ได้ยินแล้วเริ่มฟังคำถามทันที
const ear = createEar(() => {
  if (busy || listening) return;
  keepListening(); asleep = false; face.setBase('normal'); face.show('surprised', .6);
  bubble('ครับ ว่ามาเลย', 5000);
  if (!native) chime(); // Android มีเสียงบอกของตัวเองแล้ว
  hear(true);
}, state => {
  $('callHint').classList.toggle('on', state === 'on');
  $('callInfo').textContent = {
    on: 'กำลังรอฟัง', loading: 'กำลังเตรียม…', off: APPLE ? 'ถ้าเปิด โวลูมอาจดังบ้างเบาบ้าง' : '', failed: 'เครื่องนี้ยังใช้ไม่ได้',
    denied: native ? 'ต้องติดตั้งแอปตัวใหม่อีกครั้งเดียวก่อน' : 'ยังไม่ได้อนุญาตให้ใช้ไมค์',
  }[state];
}, level => { if (level > .25) face.hear(level); });
$('callName').textContent = CALL; $('callHint').querySelector('b').textContent = CALL;
// บน iPhone การเปิดไมค์รอฟังชื่อทำให้ปุ่มโวลูมไปปรับเสียงโทรศัพท์แทนเสียงหุ่นยนต์ จึงปิดไว้ก่อน
const callKey = APPLE ? 'callApple' : 'call';
$('call').checked = !APPLE;
if (APPLE) $('callInfo').textContent = 'ถ้าเปิด โวลูมอาจดังบ้างเบาบ้าง';
// หน้าตัวอย่างบน claude.ai ไม่มีตัวรอฟังชื่อ และในแอป Claude บนมือถือเปิดไมค์ไม่ได้เลย จึงชวนไปหน้าเว็บจริง
const preview = !!globalThis.claude?.use;
$('realSite').hidden = !preview; $('callHint').hidden = preview;
// iPhone ที่เปิดจากไอคอนแบบ "เว็บแอป" มักแปลงเสียงเป็นข้อความไม่ได้ (WebKit bug 225298) จึงให้ทางลัดไปเปิดใน Safari
if (!preview && navigator.standalone) {
  $('realSite').removeAttribute('target');
  $('realSite').href = `x-safari-${location.href}`; $('realSite').textContent = 'ถ้าหุ่นยนต์ไม่ได้ยิน แตะเพื่อเปิดใน Safari';
}
try { const v = localStorage.getItem(callKey); if (v) $('call').checked = v === '1'; } catch { /* ใช้ค่าเริ่มต้น */ }
$('call').onchange = () => {
  if ($('call').checked) { ear.unlock(); ear.retry(); }
  try { localStorage.setItem(callKey, $('call').checked ? '1' : '0'); } catch { /* ไม่จำก็ได้ */ }
};
const tuneEar = () => ear.set(!preview && awake && canHear && !busy && !listening && !chatting() && !document.hidden && !$('settings').open && $('call').checked);
setInterval(tuneEar, 300);

let lastSaid = '';
async function say(text, mood = 'happy') {
  cancelHear(); // ไม่พูดทับตอนไมค์ยังเปิด
  busy = true; lastSaid = text; await ear.close();
  const mouth = createMouth(text);
  bubble(text, 60000, 0); setState('speak'); speaking = true; $('talkText').textContent = 'แตะเพื่อพูดแทรก';
  face.show(mood, 60); face.talk(mouth.shape);
  // ตัวหนังสือสว่างขึ้นตามคำที่พูดถึง
  let shown = 0;
  const light = setInterval(() => {
    const p = mouth.where();
    if (p === null) { if (shown < text.length) bubble(text, 60000, shown = text.length); return; }
    let n = Math.min(text.length, Math.ceil(p * text.length) + 2);
    while (n < text.length && !/\s/.test(text[n - 1])) n++;
    if (n > shown) bubble(text, 60000, shown = n);
  }, 90);
  const how = await speak(text, mouth);
  clearInterval(light); speaking = false; setState('idle'); $('talkText').textContent = 'กดแล้วพูด';
  face.talk(null); face.show(mood, 1.2);
  bubble(how === 'ok' ? text : how === 'silent' ? `${text} (แตะตรงนี้เพื่อฟังเสียง)` : text, how === 'silent' ? 20000 : 6000);
  $('voiceInfo').textContent = { ok: { cloud: 'เสียงผู้ชายจริงจากเซิร์ฟเวอร์', own: 'เสียงผู้ชายที่สร้างในเครื่อง' }[voiceSource()] || 'เสียงในเครื่อง ดัดให้ทุ้ม', silent: `เสียงไม่ออกในครั้งล่าสุด (${voiceTrouble()})`, 'no-voice': 'เครื่องนี้ยังไม่มีเสียงภาษาไทย' }[how];
  busy = false;
  if (awake) keepListening(); // พูดจบแล้วรอฟังคำตอบต่อเลย
  if (queued) { const q = queued; queued = ''; cutIn = false; setTimeout(() => answer(q)); } // พิมพ์แทรกระหว่างพูด
  else if (cutIn) { cutIn = false; setTimeout(() => hear(true)); }
}

// แตะคำตอบเพื่อฟังซ้ำ
$('reply').onclick = () => { if (busy || !lastSaid) return; unlockAudio(); unlockVoice(); say(lastSaid, 'normal'); };

async function answer(text) {
  if (busy || !text.trim()) return;
  busy = true; asleep = false; face.setBase('normal');
  showHeard(text); $('reply').className = 'on dots'; $('said').textContent = $('unsaid').textContent = ''; clearTimeout(bubbleTimer);
  face.show('thinking', 60); setState('think');
  const [r] = await Promise.all([think(text), new Promise(done => setTimeout(done, 250))]); // ให้เห็นว่ารับคำถามแล้วแม้คำตอบมาทันที
  const lost = r.mood === 'thinking' && !paired() && !preview; // ตอบไม่ได้เพราะยังไม่มีสมองหลัก บอกทางให้ด้วย
  await say(lost ? 'เรื่องนี้ผมต้องต่อกับคลังความรู้ก่อนครับ กดปุ่มใส่รหัสด้านล่างได้เลย' : r.say, r.mood);
  if (r.sleep) { asleep = true; face.setBase('sleepy'); }
}

function endHear() {
  listening = false; clearInterval(hearPulse); $('talk').classList.remove('on'); $('talkText').textContent = 'กดแล้วพูด'; if (!busy) setState('idle');
}
function cancelHear() { if (listening) { hearTurn++; endHear(); stopListening(); face.show('normal', .1); speakerMode(); } }
// ไมค์ของตัวถอดเสียงบอกแค่ว่ามีคนพูด ไม่บอกความดัง จึงให้หน้าขยับเป็นจังหวะตลอดที่ได้ยิน
let hearPulse;
function hearSignal(s) {
  clearInterval(hearPulse);
  if (s === 'voice') { const beat = () => face.hear(.45 + Math.random() * .5); beat(); hearPulse = setInterval(beat, 130); }
  $('talkText').textContent = { open: 'พูดได้เลย', voice: 'ได้ยินแล้ว…', end: 'กำลังถอดเสียง…' }[s];
}
async function hear(asked = false) {
  if (busy || listening || !canHear || document.hidden || $('settings').open) return;
  const turn = ++hearTurn;
  listening = true; face.show('listening', 30); setState('listen'); warm();
  $('talk').classList.add('on'); $('talkText').textContent = 'กำลังเปิดไมค์…';
  setTimeout(() => { if (turn === hearTurn && listening && $('talkText').textContent === 'กำลังเปิดไมค์…') $('talkText').textContent = 'พูดได้เลย'; }, 700); // บางเครื่องไม่บอกว่าไมค์พร้อม
  let text = '';
  const began = performance.now();
  await ear.close();
  if (turn !== hearTurn) return;
  try { text = await listen(t => { if (turn === hearTurn) showHeard(t, false); }, s => { if (turn === hearTurn) hearSignal(s); }); }
  catch (e) {
    console.warn('listen', e);
    if (/permission|not-allowed|service-not-allowed|unsupported|audio-capture/i.test(e.message)) { canHear = false; $('talk').hidden = preview; if (navigator.standalone) $('realSite').hidden = false; bubble(preview ? 'หน้าตัวอย่างนี้เปิดไมค์ไม่ได้ พิมพ์คุย หรือเปิดหน้าเว็บจริงด้านล่างนะ' : 'ใช้ไมค์ไม่ได้ ลองกดพูดอีกครั้ง หรือพิมพ์คุยกันแทนได้นะ', 12000); asked = false; }
    else bubble('ฟังไม่ได้ตอนนี้ เช็กอินเทอร์เน็ตแล้วแตะปุ่มอีกครั้งนะ');
    rest();
  }
  if (turn !== hearTurn) return; // มีคนพิมพ์แทรกไปแล้ว
  endHear();
  face.show('normal', .1);
  if (text) return answer(text);
  // ไมค์ที่ปิดเองทันทีซ้ำๆ แปลว่าเครื่องไม่ยอมให้ฟังต่อเอง หยุดวนแล้วให้แตะปุ่มแทน
  if (performance.now() - began < 1500 && ++shortRounds >= 3 && listenUntil) { rest(); bubble(`ไมค์ปิดเองเร็วเกินไป ${howToTalk()}`, 7000); return; }
  if (performance.now() - began >= 1500) shortRounds = 0;
  if (asked && performance.now() < listenUntil) bubble('ผมยังไม่ได้ยินคำพูด พูดได้เลยครับ ผมฟังอยู่', 5000);
}

function onFace(f) {
  const now = performance.now();
  if (f) {
    face.lookAt(f.x * 1.25, f.y * 1.1);
    if (!present) {
      present = true; keepListening();
      if (!busy && !asleep && now - lastGreet > 60000) { lastGreet = now; say(greeting()); }
    }
    lastFace = now;
  } else if (present && now - lastFace > 2500) present = false;
}
// ฟังต่อเองเป็นรอบๆ ตลอดช่วงคุยต่อเนื่อง พอเงียบจนหมดช่วงก็พัก จนกว่าจะแตะปุ่ม มีคนเดินมาใหม่ หรือเรียกชื่อ
setInterval(() => {
  if (!awake || !listenUntil || busy || listening) return;
  if (performance.now() >= listenUntil) { rest(); if (canHear && $('auto').checked && !asleep) bubble(`ผมพักการฟังก่อนนะครับ ${howToTalk()}`, 7000); return; }
  if (canHear && !asleep && $('auto').checked && document.activeElement !== $('text') && !$('text').value) hear();
}, 400);

const camLabel = f => { $('camInfo').textContent = f === 'environment' ? 'ใช้กล้องหลัง' : 'ใช้กล้องหน้า'; };
async function openCamera(start) {
  try { camLabel(await start($('cam'), onFace)); camOn = true; $('cam').classList.add('on'); return true; }
  catch (e) { console.warn('camera', e); camOn = false; present = false; $('cam').classList.remove('on'); $('camInfo').textContent = 'เปิดไม่ได้ ตาจะมองตามนิ้วแทน'; return false; }
}

prepareVoice();
$('wake').onclick = async () => {
  if (awake) return;
  awake = true; speakerMode(); unlockAudio(); unlockVoice(); ear.unlock();
  $('start').hidden = true; $('bar').hidden = false;
  face.setBase('normal'); face.show('surprised', .8);
  // ขอสิทธิ์ทีละอย่าง กล้องก่อนแล้วไมค์
  busy = true;
  const seen = await openCamera(startCamera);
  canHear = await askMic().catch(() => false);
  $('talk').hidden = !canHear;
  busy = false;
  lastGreet = performance.now();
  await say(seen ? 'ระบบพร้อม สวัสดีครับ ผมเลเซอร์อาย มีอะไรคุยกับผมได้เลย' : 'ระบบพร้อม สวัสดีครับ ผมเลเซอร์อาย พูดหรือพิมพ์คุยกับผมได้เลย');
};
$('talk').onclick = () => { keepListening(); if (speaking) { cutIn = true; stopSpeaking(); } else if (listening) stopListening(); else { asleep = false; canHear = true; face.setBase('normal'); hear(true); } };
$('typed').onsubmit = e => { e.preventDefault(); const t = $('text').value; if (!t.trim()) return;
  if (speaking) { queued = t; $('text').value = ''; $('text').blur(); stopSpeaking(); return; }
  if (busy) return; cancelHear(); $('text').value = ''; $('text').blur(); answer(t); };
$('text').onfocus = () => { cancelHear(); warm(); };

const layout = () => face.setPadding(innerHeight < 480 ? 56 : 104, ($('bar').hidden ? $('start') : $('bar')).offsetHeight);
new ResizeObserver(layout).observe($('start')); new ResizeObserver(layout).observe($('bar')); layout();

// ลากนิ้ว = มองตามนิ้ว, จิ้มตา = กะพริบตา
let taps = 0, tapTimer;
const follow = e => face.lookAt((e.clientX / innerWidth * 2 - 1) * 1.2, (e.clientY / innerHeight * 2 - .85) * 1.2);
$('face').onpointermove = follow;
$('face').onpointerdown = e => {
  follow(e); face.blink();
  if (!awake || busy) return;
  clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 1200);
  if (++taps >= 4) { taps = 0; if (!listening) say(['อย่าจิ้มกระบังหน้าผมครับ!', 'เลนส์เลอะหมดแล้วครับ'][Math.random() * 2 | 0], 'angry'); }
};

// ระบบเสียงของ iPhone เปิดใหม่ได้เฉพาะตอนแตะ จึงปลุกทุกครั้งที่แตะจอ
addEventListener('click', () => { if (awake) unlockAudio(); }, true);
$('connect').onclick = () => { $('gear').click(); $('pair').scrollIntoView({ block: 'center' }); $('code').focus(); };
$('gear').onclick = () => { stopListening(); $('settings').showModal(); };
$('close').onclick = () => $('settings').close();
$('flip').onclick = () => openCamera(camOn ? flipCamera : startCamera);
$('ver').textContent = $('verTag').querySelector('b').textContent = VERSION;
// หน้าเว็บ: เช็กเป็นระยะว่ามีรุ่นใหม่กว่าที่เปิดอยู่ไหม ถ้ามีก็ให้ปุ่มกดอัปเดต
async function checkWeb() {
  const v = preview ? 0 : await latestWeb();
  if (v > VERSION) { $('newVer').hidden = false; $('newVer').textContent = `มีรุ่นใหม่ ${v} แตะเพื่ออัปเดต`; $('newVer').onclick = () => location.replace(`${location.pathname}?v=${v}`); }
  return v;
}
if (!native) { checkWeb(); setInterval(checkWeb, 180000); document.addEventListener('visibilitychange', () => { if (!document.hidden) checkWeb(); }); }
try { $('depth').value = localStorage.getItem('depth') || '1'; } catch { /* ใช้ค่ากลาง */ }
setDepth(+$('depth').value);
$('depth').onchange = () => { setDepth(+$('depth').value); try { localStorage.setItem('depth', $('depth').value); } catch { /* ไม่จำก็ได้ */ } };
$('tryVoice').onclick = () => { if (!busy) say('สวัสดีครับ ผมเลเซอร์อาย เสียงแบบนี้เป็นอย่างไรบ้างครับ', 'normal'); };
$('ble').onclick = async () => {
  const info = $('bleInfo');
  if (!native) { info.textContent = 'ใช้ได้เมื่อติดตั้งเป็นแอปแล้ว'; return; }
  $('ble').disabled = true; info.textContent = 'กำลังค้นหา 5 วินาที…';
  try {
    const { BleClient } = await import('@capacitor-community/bluetooth-le');
    await BleClient.initialize({ androidNeverForLocation: true });
    const found = new Map();
    await BleClient.requestLEScan({}, r => found.set(r.device.deviceId, r.device.name));
    await new Promise(r => setTimeout(r, 5000));
    await BleClient.stopLEScan();
    const names = [...found.values()].filter(Boolean).slice(0, 4);
    info.textContent = `เจอ ${found.size} อุปกรณ์${names.length ? ': ' + names.join(', ') : ''}`;
  } catch (e) { info.textContent = 'ใช้ไม่ได้: เปิดบลูทูธและอนุญาตสิทธิ์ก่อน'; console.warn('ble', e); }
  $('ble').disabled = false;
};
$('upd').onclick = async () => {
  $('updInfo').textContent = 'กำลังเช็ก…';
  if (native) { $('updInfo').textContent = await checkUpdate(() => false); return; }
  const v = await checkWeb();
  $('updInfo').textContent = !v ? 'เช็กไม่ได้ ลองใหม่อีกครั้ง' : v > VERSION ? `มีรุ่น ${v} กดปุ่มอัปเดตที่หน้าหลัก` : 'ล่าสุดแล้ว';
};

document.addEventListener('visibilitychange', () => {
  if (!awake) return;
  if (document.hidden) { restAudio(); rest(); stopListening(); ear.set(false); if (camOn) stopCamera(); }
  else if (camOn) openCamera(startCamera);
});
let lock;
const stayOn = async () => { try { if (!document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* ไม่รองรับ */ } };
document.addEventListener('visibilitychange', stayOn); stayOn();

function showBrain(name) {
  const on = paired();
  useCloud(on ? ask : null); useVoice(on ? voice : null);
  $('brainInfo').textContent = on ? `ต่อกับหลังบ้านแล้ว${name ? ` (${name})` : ''}` : 'แบบง่าย ตอบจากกฎที่ตั้งไว้';
  $('connect').hidden = on || preview;
  $('pair').hidden = on; $('unpair').hidden = !on;
}
$('pair').onsubmit = async e => {
  e.preventDefault();
  $('brainInfo').textContent = 'กำลังจับคู่…';
  try { showBrain(await pair($('code').value)); $('code').value = ''; $('settings').close(); if (awake && !busy) say('ต่อกับคลังความรู้แล้วครับ ถามผมได้เลย'); } catch (err) { $('brainInfo').textContent = err.message; }
};
$('unpair').onclick = () => { unpair(); showBrain(); };
showBrain();

markHealthy();
if (native) checkUpdate(() => !awake).then(t => { $('updInfo').textContent = t; });

// หน้าตัวอย่างบน claude.ai คุยกับ Claude ได้โดยไม่ต้องมี API key
globalThis.claude?.use?.('sample').then(sample => {
  if (!sample) return;
  $('brainInfo').textContent = 'Claude';
  useAI(messages => sample.json(messages, { cache: false, signal: AbortSignal.timeout(60000) }));
}).catch(() => {});
