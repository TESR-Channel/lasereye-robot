// เล่นไฟล์เสียงพูดและวัดความดังสดๆ ให้ปากขยับตามเสียงจริง
let ctx;
const within = (p, ms, why) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(why)), ms); })]).finally(() => clearTimeout(t)); };

/** ต้องเรียกตอนผู้ใช้กดปุ่มครั้งแรก เบราว์เซอร์จึงยอมให้เล่นเสียง */
export function unlockAudio() { try { ctx ||= new AudioContext(); ctx.resume().catch(() => {}); } catch { /* ไม่มีเสียงก็ยังคุยด้วยข้อความได้ */ } }

/** เสียงติ๊งสั้นๆ บอกว่าได้ยินชื่อแล้ว */
export function chime() {
  if (ctx?.state !== 'running') return;
  for (const [f, at] of [[880, 0], [1320, .09]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.25, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .14);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + .15);
  }
}

// ไมค์เพิ่งใช้เสร็จ ระบบเสียงอาจถูกพักไว้ ต้องรอให้กลับมาจริงก่อนเล่น ไม่อย่างนั้นปากขยับแต่ไม่มีเสียง
async function running() {
  for (let i = 0; i < 2; i++) {
    ctx ||= new AudioContext();
    await within(ctx.resume(), 800, 'audio asleep').catch(() => {});
    if (ctx.state === 'running') return;
    ctx.close().catch(() => {}); ctx = null;
  }
  throw new Error('audio asleep');
}

/** rate ต่ำกว่า 1 ทำให้เสียงทุ้มและใหญ่ขึ้น (และช้าลงตามส่วน); โยน error ถ้าเสียงไม่ออกจริง */
export async function playSpeech(data, mouth, rate = 1) {
  await running();
  const audio = await within(ctx.decodeAudioData(data), 5000, 'decode stuck');
  const wave = audio.getChannelData(0);
  let sum = 0, n = 0;
  for (let i = 0; i < wave.length; i += 8) if (Math.abs(wave[i]) > .01) { sum += wave[i] ** 2; n++; }
  if (!n) throw new Error('empty audio');
  const usual = Math.sqrt(sum / n);

  const src = ctx.createBufferSource(), meter = ctx.createAnalyser(), buf = new Float32Array(1024);
  const gain = ctx.createGain(), limit = ctx.createDynamicsCompressor();
  meter.fftSize = 1024;
  gain.gain.value = Math.max(1, Math.min(4, .22 / usual)); // เสียงเบาให้ดังขึ้น
  limit.threshold.value = -8; limit.ratio.value = 12;
  src.buffer = audio; src.playbackRate.value = rate;
  src.connect(meter).connect(gain).connect(limit).connect(ctx.destination);
  const begin = ctx.currentTime, length = audio.duration / rate, clock = ctx;
  mouth.follow(() => {
    meter.getFloatTimeDomainData(buf);
    return Math.min(1, Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length) / usual * .8);
  }, () => (clock.currentTime - begin) / length);
  try {
    await new Promise((done, no) => {
      const end = setTimeout(done, length * 1000 + 1500);
      const stalled = setTimeout(() => { if (clock.currentTime - begin < .05) { clearTimeout(end); no(new Error('audio stalled')); } }, 700);
      src.onended = () => { clearTimeout(end); clearTimeout(stalled); done(); };
      src.start();
    });
  } catch (e) {
    try { src.stop(); } catch { /* ยังไม่ได้เริ่ม */ }
    clock.close().catch(() => {}); if (ctx === clock) ctx = null;
    throw e;
  } finally { mouth.follow(null, null); }
}
