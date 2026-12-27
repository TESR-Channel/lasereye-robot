import { APPLE } from './session.js';
// เล่นไฟล์เสียงพูดและวัดความดังสดๆ ให้ปากขยับตามเสียงจริง
let ctx, stuck = false; // stuck: ระบบเสียงตัวนี้ค้าง ต้องเปลี่ยนตัวใหม่เมื่อมีโอกาส
const within = (p, ms, why) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(why)), ms); })]).finally(() => clearTimeout(t)); };

let halt = null, halted = false;
/** หยุดเสียงที่กำลังพูดทันที (คนพูดแทรก) จนกว่าจะเรียก resumePlay */
export function stopPlay() { halted = true; halt?.(); }
export function resumePlay() { halted = false; }

// ช่องเสียงสำรอง: เล่นเป็นไฟล์เสียงธรรมดา ใช้เมื่อระบบเสียงหลักไม่ตื่น
let tape, tapeOpen = false;
/** เรียกทุกครั้งที่ผู้ใช้แตะจอ iPhone ยอมให้เปิดระบบเสียงใหม่เฉพาะตอนนั้น */
export function unlockAudio() {
  try {
    if (stuck || ctx?.state === 'closed') { ctx?.close().catch(() => {}); ctx = null; stuck = false; }
    ctx ||= new AudioContext();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (tapeOpen || (tape && !tape.paused)) return;
    tape ||= new Audio();
    tape.src = URL.createObjectURL(toWav(new Float32Array(2400)));
    tape.play().then(() => { tapeOpen = true; }, () => {});
  } catch { /* ไม่มีเสียงก็ยังคุยด้วยข้อความได้ */ }
}
/** เรียกเมื่อหน้าถูกพับไปข้างหลัง iPhone อาจบอกว่าระบบเสียงตัวเดิมยังทำงาน ทั้งที่ไม่มีเสียงออกแล้ว */
export function restAudio() { if (ctx) stuck = true; }

/** เสียงติ๊งสั้นๆ บอกว่าได้ยินชื่อแล้ว */
export function chime() {
  if (ctx?.state !== 'running') return;
  for (const [f, at] of [[880, 0], [1320, .09]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .14);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .15);
  }
}

// ไมค์เพิ่งใช้เสร็จ ระบบเสียงอาจถูกพักไว้หลายวินาที ต้องรอให้กลับมาจริงก่อนเล่น ไม่อย่างนั้นปากขยับแต่ไม่มีเสียง
// ห้ามทิ้งตัวเดิมจนกว่าตัวใหม่จะทำงานได้ เพราะ iPhone ไม่ให้เปิดตัวใหม่ถ้าผู้ใช้ไม่ได้แตะจอ
async function running() {
  const awake = async (c, ms) => {
    for (const end = Date.now() + ms; Date.now() < end;) {
      if (c.state === 'running') return true;
      await Promise.race([c.resume().catch(() => {}), new Promise(r => setTimeout(r, 250))]);
      if (c.state !== 'running') await new Promise(r => setTimeout(r, 50));
    }
    return c.state === 'running';
  };
  for (let i = 0; i < 2; i++) {
    if (ctx && ctx.state !== 'closed' && !stuck && await awake(ctx, 1200)) return;
    const old = ctx, fresh = new AudioContext();
    if (await awake(fresh, 400) && ctx === old) { old?.close().catch(() => {}); ctx = fresh; stuck = false; return; }
    fresh.close().catch(() => {});
  }
  throw new Error('audio asleep');
}

/** แต่งเสียงให้เป็นหุ่นยนต์ยักษ์: เนื้อเสียงหนา และก้องแบบโลหะ amount 0..1; คืนช่องเข้าและช่องออก
 *  ลำโพงมือถือเปล่งเสียงต่ำกว่า 150 Hz ไม่ได้ ถ้าเร่งเบสจะแตก จึงตัดทิ้งแล้วเน้นย่าน 270 Hz ให้รู้สึกทุ้มแทน */
export function robotVoice(ctx, amount) {
  const input = ctx.createGain(), out = ctx.createGain(), warm = ctx.createWaveShaper();
  const band = (type, hz, gain, q = .8) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.gain.value = gain; f.Q.value = q; return f; };
  const k = 1 + .6 * amount;
  warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k) / Math.tanh(k)); warm.oversample = '4x';
  // สั่นความดังเบาๆ ให้มีเนื้อเสียงแบบเครื่องจักร แรงกว่านี้จะฟังเหมือนเสียงแตก
  const growl = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.type = 'sine'; lfo.frequency.value = 47; depth.gain.value = .1 * amount;
  lfo.connect(depth).connect(growl.gain); lfo.start();
  input.connect(band('highpass', 170, 0, 0)).connect(band('highpass', 150, 0, 0)).connect(band('peaking', 290, 3 * amount)).connect(band('peaking', 1900, 5 * amount))
    .connect(band('highshelf', 4200, -3 * amount)).connect(warm).connect(growl).connect(out);
  // โลหะ: เสียงสะท้อนสั้นมากในตัวถัง
  for (const [time, back, mix] of [[.0061, .5, .3], [.0137, .42, .22]]) {
    const delay = ctx.createDelay(.05), again = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = time; again.gain.value = back; wet.gain.value = mix * amount;
    growl.connect(delay); delay.connect(again).connect(delay); delay.connect(wet).connect(out);
  }
  return { input, out };
}

const level = wave => { // ความดังเฉลี่ยเฉพาะช่วงที่มีเสียงพูด
  let sum = 0, n = 0;
  for (const v of wave) if (Math.abs(v) > .01) { sum += v * v; n++; }
  return n && Math.sqrt(sum / n);
};
const LOUD = .3, TOP = .96;
/** แต่งเสียงให้เสร็จก่อนเล่น ทุกประโยคจึงดังเท่ากันและยอดคลื่นไม่เกินจนแตก คืน Float32Array ที่ 24000 Hz */
export async function render(audio, rate, robot) {
  const usual = level(audio.getChannelData(0));
  if (!usual) throw new Error('empty audio');
  const c = new OfflineAudioContext(1, Math.ceil((audio.duration / rate + .15) * 24000), 24000);
  const src = c.createBufferSource(), gain = c.createGain(), even = c.createDynamicsCompressor(), giant = robotVoice(c, robot);
  src.buffer = audio; src.playbackRate.value = rate; gain.gain.value = .12 / usual;
  even.threshold.value = -26; even.ratio.value = 6; even.knee.value = 12; even.attack.value = .004; even.release.value = .12;
  src.connect(gain).connect(giant.input); giant.out.connect(even).connect(c.destination); src.start();
  const wave = (await c.startRendering()).getChannelData(0), up = LOUD / level(wave);
  // กดยอดคลื่นแบบค่อยเป็นค่อยไป มองล่วงหน้า 5 มิลลิวินาที รูปคลื่นจึงไม่ถูกตัด
  const step = 120, hold = new Float32Array(Math.ceil(wave.length / step) + 2).fill(1);
  for (let i = 0; i < wave.length; i++) { const b = i / step | 0; hold[b] = Math.min(hold[b], TOP / Math.max(TOP, Math.abs(wave[i] * up))); }
  const near = hold.map((_, i) => Math.min(...hold.subarray(Math.max(0, i - 1), i + 2)));
  for (let i = near.length - 2; i >= 0; i--) near[i] = Math.min(near[i], near[i + 1] + .15);
  for (let i = 1; i < near.length; i++) near[i] = Math.min(near[i], near[i - 1] + .04);
  for (let i = 0; i < wave.length; i++) { const b = i / step | 0, t = i % step / step; wave[i] *= up * (near[b] * (1 - t) + near[b + 1] * t); }
  return wave;
}
function toWav(wave, rate = 24000) {
  const v = new DataView(new ArrayBuffer(44 + wave.length * 2)), word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, 36 + wave.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, wave.length * 2, true);
  wave.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([v], { type: 'audio/wav' });
}

/** rate ต่ำกว่า 1 ทำให้เสียงทุ้มและใหญ่ขึ้น (และช้าลงตามส่วน); โยน error ถ้าเสียงไม่ออกจริง */
export async function playSpeech(data, mouth, rate = 1, robot = 0, span = [0, 1], joined = false) {
  let audio;
  if (data instanceof Float32Array) { // คลื่นเสียงจาก src/voice
    audio = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: 24000 }); audio.copyToChannel(data, 0);
  } else audio = await within(new OfflineAudioContext(1, 1, 24000).decodeAudioData(data), 5000, 'decode stuck');
  const wave = await render(audio, rate, robot), length = wave.length / 24000;
  const follow = now => mouth.follow(() => {
    const at = Math.max(0, now() * 24000 | 0), part = wave.subarray(at, at + 1024);
    return Math.min(1, Math.sqrt(part.reduce((a, v) => a + v * v, 0) / (part.length || 1)) / LOUD * .8);
  }, () => span[0] + (span[1] - span[0]) * Math.min(1, Math.max(0, now()) / length));
  // iPhone ลดเสียงของ AudioContext ลงหลังใช้ไมค์ (WebKit bug 218012, 236219) แต่ไม่ลดเสียงของไฟล์ธรรมดา จึงเล่นเป็นไฟล์ก่อน
  const [first, second] = APPLE ? [playTape, playLive] : [playLive, playTape];
  try { await first(wave, length, follow, joined); }
  catch (e) { console.warn('audio route', e); await second(wave, length, follow, joined); }
  finally { halt = null; mouth.follow(null, null); }
}

async function playLive(wave, length, follow) {
  if (halted) return;
  await running();
  const clock = ctx, src = clock.createBufferSource(), sound = clock.createBuffer(1, wave.length, 24000);
  sound.copyToChannel(wave, 0); src.buffer = sound; src.connect(clock.destination);
  const begin = clock.currentTime;
  follow(() => clock.currentTime - begin);
  try {
    await new Promise((done, no) => {
      const end = setTimeout(done, length * 1000 + 1500);
      const stalled = setTimeout(() => { if (clock.currentTime - begin < .05) { clearTimeout(end); no(new Error('audio stalled')); } }, 700);
      src.onended = () => { clearTimeout(end); clearTimeout(stalled); done(); };
      halt = () => { try { src.stop(); } catch { /* จบไปแล้ว */ } clearTimeout(end); clearTimeout(stalled); done(); };
      src.start();
    });
  } catch (e) {
    try { src.stop(); } catch { /* ยังไม่ได้เริ่ม */ }
    if (ctx === clock) stuck = true;
    throw e;
  }
}

async function playTape(wave, length, follow, joined) {
  if (halted) return;
  // เงียบนำหน้าเล็กน้อย กันคำแรกหายตอน iPhone เพิ่งเปิดลำโพง ท่อนถัดไปไม่ต้อง
  const lead = joined ? .03 : .2, all = new Float32Array(wave.length + lead * 24000); all.set(wave, lead * 24000);
  const url = URL.createObjectURL(toWav(all)), t = tape ||= new Audio();
  t.src = url; t.volume = 1;
  try {
    await within(t.play(), 3000, 'tape asleep');
    follow(() => t.currentTime - lead);
    await new Promise((done, no) => {
      const end = setTimeout(done, (length + lead) * 1000 + 2000);
      const stalled = setTimeout(() => { if (t.currentTime < .05) { clearTimeout(end); no(new Error('tape stalled')); } }, 1200);
      t.onended = () => { clearTimeout(end); clearTimeout(stalled); done(); };
      halt = () => { clearTimeout(end); clearTimeout(stalled); done(); };
    });
  } catch (e) { tapeOpen = false; throw e; }
  finally { t.pause(); t.onended = null; URL.revokeObjectURL(url); }
}
