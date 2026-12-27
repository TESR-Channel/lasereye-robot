// เล่นไฟล์เสียงพูดและวัดความดังสดๆ ให้ปากขยับตามเสียงจริง
let ctx, stuck = false; // stuck: ระบบเสียงตัวนี้ค้าง ต้องเปลี่ยนตัวใหม่เมื่อมีโอกาส
const within = (p, ms, why) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(why)), ms); })]).finally(() => clearTimeout(t)); };

// ช่องเสียงสำรอง: เล่นเป็นไฟล์เสียงธรรมดา ใช้เมื่อระบบเสียงหลักไม่ตื่น
let tape, tapeOpen = false;
/** เรียกทุกครั้งที่ผู้ใช้แตะจอ iPhone ยอมให้เปิดระบบเสียงใหม่เฉพาะตอนนั้น */
export function unlockAudio() {
  try {
    if (stuck || ctx?.state === 'closed') { ctx?.close().catch(() => {}); ctx = null; stuck = false; }
    ctx ||= new AudioContext();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    if (tapeOpen) return;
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

/** แต่งเสียงให้เป็นหุ่นยนต์ยักษ์: เบสหนา คำรามต่ำ และก้องแบบโลหะ amount 0..1; คืนช่องเข้าและช่องออก */
export function robotVoice(ctx, amount) {
  const input = ctx.createGain(), out = ctx.createGain(), clear = ctx.createBiquadFilter();
  clear.type = 'peaking'; clear.frequency.value = 1900; clear.Q.value = .8; clear.gain.value = 5 * amount; // ให้ยังฟังคำออกบนลำโพงเล็ก
  out.gain.value = 1 - .5 * amount; // กันเสียงแตก
  const body = ctx.createBiquadFilter(), dull = ctx.createBiquadFilter(), warm = ctx.createWaveShaper();
  body.type = 'lowshelf'; body.frequency.value = 190; body.gain.value = 6 * amount;
  dull.type = 'highshelf'; dull.frequency.value = 3800; dull.gain.value = -3 * amount;
  const k = 1 + 2.2 * amount;
  warm.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * k) / Math.tanh(k)); warm.oversample = '2x';
  // คำราม: สั่นความดังเร็วๆ ให้เกิดเสียงย่านต่ำกว่าเสียงเดิม
  const growl = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  lfo.type = 'triangle'; lfo.frequency.value = 47; depth.gain.value = .32 * amount; growl.gain.value = 1 - .2 * amount;
  lfo.connect(depth).connect(growl.gain); lfo.start();
  input.connect(body).connect(clear).connect(dull).connect(warm).connect(growl).connect(out);
  // โลหะ: เสียงสะท้อนสั้นมากในตัวถัง
  for (const [time, back, mix] of [[.0061, .5, .3], [.0137, .42, .22]]) {
    const delay = ctx.createDelay(.05), again = ctx.createGain(), wet = ctx.createGain();
    delay.delayTime.value = time; again.gain.value = back; wet.gain.value = mix * amount;
    growl.connect(delay); delay.connect(again).connect(delay); delay.connect(wet).connect(out);
  }
  return { input, out, stop() { try { lfo.stop(); } catch { /* หยุดไปแล้ว */ } out.disconnect(); } };
}

/** ต่อสายเสียงของ audio เข้ากับลำโพงของ c พร้อมแต่งเสียง */
function wire(c, audio, usual, rate, robot) {
  const src = c.createBufferSource(), meter = c.createAnalyser(), gain = c.createGain(), limit = c.createDynamicsCompressor();
  meter.fftSize = 1024;
  gain.gain.value = Math.max(1, Math.min(4, .22 / usual)); // เสียงเบาให้ดังขึ้น
  limit.threshold.value = -8; limit.ratio.value = 12;
  src.buffer = audio; src.playbackRate.value = rate;
  const giant = robotVoice(c, robot);
  src.connect(meter).connect(gain).connect(giant.input); giant.out.connect(limit).connect(c.destination);
  return { src, meter, giant };
}
function toWav(wave, rate = 24000) {
  const v = new DataView(new ArrayBuffer(44 + wave.length * 2)), word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, 36 + wave.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, wave.length * 2, true);
  wave.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([v], { type: 'audio/wav' });
}
const loud = (buf, usual) => Math.min(1, Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length) / usual * .8);

/** rate ต่ำกว่า 1 ทำให้เสียงทุ้มและใหญ่ขึ้น (และช้าลงตามส่วน); โยน error ถ้าเสียงไม่ออกจริง */
export async function playSpeech(data, mouth, rate = 1, robot = 0) {
  let audio;
  if (data instanceof Float32Array) { // คลื่นเสียงจาก src/voice
    audio = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: 24000 }); audio.copyToChannel(data, 0);
  } else audio = await within(new OfflineAudioContext(1, 1, 24000).decodeAudioData(data), 5000, 'decode stuck');
  const wave = audio.getChannelData(0);
  let sum = 0, n = 0;
  for (let i = 0; i < wave.length; i += 8) if (Math.abs(wave[i]) > .01) { sum += wave[i] ** 2; n++; }
  if (!n) throw new Error('empty audio');
  const usual = Math.sqrt(sum / n);
  try { await running(); await playLive(audio, usual, mouth, rate, robot); }
  catch (e) { console.warn('live audio', e); await playTape(audio, usual, mouth, rate, robot); }
}

async function playLive(audio, usual, mouth, rate, robot) {
  const clock = ctx, { src, meter, giant } = wire(clock, audio, usual, rate, robot), buf = new Float32Array(1024);
  const begin = clock.currentTime, length = audio.duration / rate;
  mouth.follow(() => { meter.getFloatTimeDomainData(buf); return loud(buf, usual); }, () => (clock.currentTime - begin) / length);
  try {
    await new Promise((done, no) => {
      const end = setTimeout(done, length * 1000 + 1500);
      const stalled = setTimeout(() => { if (clock.currentTime - begin < .05) { clearTimeout(end); no(new Error('audio stalled')); } }, 700);
      src.onended = () => { clearTimeout(end); clearTimeout(stalled); done(); };
      src.start();
    });
  } catch (e) {
    try { src.stop(); } catch { /* ยังไม่ได้เริ่ม */ }
    if (ctx === clock) stuck = true;
    throw e;
  } finally { mouth.follow(null, null); setTimeout(giant.stop, 200); }
}

async function playTape(audio, usual, mouth, rate, robot) {
  const length = audio.duration / rate, off = new OfflineAudioContext(1, Math.ceil((length + .15) * 24000), 24000);
  wire(off, audio, usual, rate, robot).src.start();
  const wave = (await off.startRendering()).getChannelData(0), url = URL.createObjectURL(toWav(wave)), t = tape ||= new Audio();
  t.src = url;
  try {
    await within(t.play(), 3000, 'tape asleep');
    mouth.follow(() => { const at = t.currentTime * 24000 | 0; return loud(wave.subarray(at, at + 1024), usual) || 0; }, () => t.currentTime / length);
    await new Promise((done, no) => {
      const end = setTimeout(done, length * 1000 + 2000);
      const stalled = setTimeout(() => { if (t.currentTime < .05) { clearTimeout(end); no(new Error('tape stalled')); } }, 1200);
      t.onended = () => { clearTimeout(end); clearTimeout(stalled); done(); };
    });
  } catch (e) { tapeOpen = false; throw e; }
  finally { t.pause(); t.onended = null; mouth.follow(null, null); URL.revokeObjectURL(url); }
}
