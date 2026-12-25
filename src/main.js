import '@fontsource/mali/500.css';
import '@fontsource/mali/700.css';
import { Capacitor } from '@capacitor/core';
import { createFace } from './face.js';
import { think, greeting } from './brain.js';
import { askMic, listen, stopListening, speak } from './speech.js';
import { startCamera, flipCamera, stopCamera } from './vision.js';
import { VERSION, markHealthy, checkUpdate } from './update.js';

const $ = id => document.getElementById(id);
const face = createFace($('face'));
const native = Capacitor.isNativePlatform();
let awake = false, busy = false, listening = false, canHear = false, quiet = 0, asleep = false;
let hearTurn = 0, present = false, lastFace = 0, lastGreet = -1e9, camOn = false, bubbleTimer;

function bubble(text, heard = false, ms = 4500) {
  clearTimeout(bubbleTimer);
  $('bubble').textContent = text;
  $('bubble').className = 'on' + (heard ? ' heard' : '');
  bubbleTimer = setTimeout(() => { $('bubble').className = ''; }, ms);
}

async function say(text, mood = 'happy') {
  busy = true;
  bubble(text, false, 60000);
  face.show(mood, 60); face.talk(true);
  await speak(text);
  face.talk(false); face.show(mood, 1.2);
  bubble(text, false, 1800);
  busy = false;
}

async function answer(text) {
  if (busy || !text.trim()) return;
  busy = true; quiet = 0; asleep = false; face.setBase('normal');
  bubble(text, true, 8000);
  face.show('thinking', 10);
  await new Promise(r => setTimeout(r, 450));
  const r = await think(text);
  await say(r.say, r.mood);
  if (r.sleep) { asleep = true; face.setBase('sleepy'); }
}

function endHear() {
  listening = false; $('talk').classList.remove('on'); $('talkText').textContent = 'พูดกับตาโต';
}
async function hear() {
  if (busy || listening || !canHear || document.hidden || $('settings').open) return;
  const turn = ++hearTurn;
  listening = true; face.show('listening', 30);
  $('talk').classList.add('on'); $('talkText').textContent = 'กำลังฟัง…';
  let text = '';
  try { text = await listen(); }
  catch (e) {
    console.warn('listen', e);
    if (/permission|not-allowed|service-not-allowed|unsupported|audio-capture/i.test(e.message)) { canHear = false; $('talk').hidden = true; bubble('ใช้ไมค์ไม่ได้ พิมพ์คุยกันแทนได้นะ'); }
    else { quiet = 9; bubble('ฟังไม่ได้ตอนนี้ เช็กอินเทอร์เน็ตแล้วแตะปุ่มอีกครั้งนะ'); }
  }
  if (turn !== hearTurn) return; // มีคนพิมพ์แทรกไปแล้ว
  endHear();
  face.show('normal', .1);
  if (text) await answer(text); else quiet++;
}

function onFace(f) {
  const now = performance.now();
  if (f) {
    face.lookAt(f.x * 1.25, f.y * 1.1);
    if (!present) {
      present = true; quiet = 0;
      if (!busy && !asleep && now - lastGreet > 60000) { lastGreet = now; say(greeting()); }
    }
    lastFace = now;
  } else if (present && now - lastFace > 2500) present = false;
}
// เห็นหน้าคนก็ฟังเอง แต่ถ้าเงียบ 3 รอบจะหยุดจนกว่าจะแตะปุ่มหรือมีคนเดินมาใหม่
setInterval(() => { if (awake && present && !asleep && $('auto').checked && quiet < 3) hear(); }, 500);

const camLabel = f => { $('camInfo').textContent = f === 'environment' ? 'ใช้กล้องหลัง' : 'ใช้กล้องหน้า'; };
async function openCamera(start) {
  try { camLabel(await start($('cam'), onFace)); camOn = true; $('cam').classList.add('on'); return true; }
  catch (e) { console.warn('camera', e); camOn = false; present = false; $('cam').classList.remove('on'); $('camInfo').textContent = 'เปิดไม่ได้ ตาจะมองตามนิ้วแทน'; return false; }
}

$('wake').onclick = async () => {
  if (awake) return;
  awake = true;
  $('start').hidden = true; $('bar').hidden = false;
  face.setBase('normal'); face.show('surprised', .8);
  // ขอสิทธิ์ทีละอย่าง กล้องก่อนแล้วไมค์
  busy = true;
  const seen = await openCamera(startCamera);
  canHear = await askMic().catch(() => false);
  $('talk').hidden = !canHear;
  busy = false;
  lastGreet = performance.now();
  await say(seen ? 'สวัสดีจ้า เราชื่อตาโต ขยับไปมาดูสิ ตาโตมองตามได้นะ' : 'สวัสดีจ้า เราชื่อตาโต ลองลากนิ้วบนจอดูสิ');
};
$('talk').onclick = () => { quiet = 0; if (listening) stopListening(); else { asleep = false; face.setBase('normal'); hear(); } };
$('typed').onsubmit = e => { e.preventDefault(); const t = $('text').value; if (busy || !t.trim()) return; if (listening) { hearTurn++; endHear(); stopListening(); } $('text').value = ''; answer(t); };

const layout = () => face.setPadding(84, ($('bar').hidden ? $('start') : $('bar')).offsetHeight);
new ResizeObserver(layout).observe($('start')); new ResizeObserver(layout).observe($('bar')); layout();

// ลากนิ้ว = มองตามนิ้ว, จิ้มตา = กะพริบตา
let taps = 0, tapTimer;
const follow = e => face.lookAt((e.clientX / innerWidth * 2 - 1) * 1.2, (e.clientY / innerHeight * 2 - .85) * 1.2);
$('face').onpointermove = follow;
$('face').onpointerdown = e => {
  follow(e); face.blink();
  if (!awake || busy) return;
  clearTimeout(tapTimer); tapTimer = setTimeout(() => { taps = 0; }, 1200);
  if (++taps >= 4) { taps = 0; if (!listening) say(['จั๊กจี้นะ!', 'อย่าจิ้มตาสิ เจ็บนะ'][Math.random() * 2 | 0], 'angry'); }
};

$('gear').onclick = () => { stopListening(); $('settings').showModal(); };
$('close').onclick = () => $('settings').close();
$('flip').onclick = () => openCamera(camOn ? flipCamera : startCamera);
$('ver').textContent = VERSION;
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
$('upd').onclick = async () => { $('updInfo').textContent = 'กำลังเช็ก…'; $('updInfo').textContent = await checkUpdate(() => false); };

document.addEventListener('visibilitychange', () => {
  if (!awake) return;
  if (document.hidden) { stopListening(); if (camOn) stopCamera(); }
  else if (camOn) openCamera(startCamera);
});
let lock;
const stayOn = async () => { try { if (!document.hidden) lock = await navigator.wakeLock?.request('screen'); } catch { /* ไม่รองรับ */ } };
document.addEventListener('visibilitychange', stayOn); stayOn();

markHealthy();
checkUpdate(() => !awake).then(t => { $('updInfo').textContent = t; });
