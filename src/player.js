// เล่นไฟล์เสียงพูดและวัดความดังสดๆ ให้ปากขยับตามเสียงจริง
let ctx;
/** ต้องเรียกตอนผู้ใช้กดปุ่มครั้งแรก เบราว์เซอร์จึงยอมให้เล่นเสียง */
export function unlockAudio() { try { ctx ||= new AudioContext(); ctx.resume(); } catch { /* ไม่มีเสียงก็ยังคุยด้วยข้อความได้ */ } }

/** rate ต่ำกว่า 1 ทำให้เสียงทุ้มและใหญ่ขึ้น (และช้าลงตามส่วน) */
export async function playSpeech(data, mouth, rate = 1) {
  unlockAudio();
  const audio = await ctx.decodeAudioData(data);
  const wave = audio.getChannelData(0);
  let sum = 0, n = 0;
  for (let i = 0; i < wave.length; i += 8) if (Math.abs(wave[i]) > .01) { sum += wave[i] ** 2; n++; }
  const usual = Math.sqrt(sum / (n || 1)) || .1;

  const src = ctx.createBufferSource(), meter = ctx.createAnalyser(), buf = new Float32Array(1024);
  meter.fftSize = 1024;
  src.buffer = audio; src.playbackRate.value = rate;
  src.connect(meter).connect(ctx.destination);
  const begin = ctx.currentTime, length = audio.duration / rate;
  mouth.follow(() => {
    meter.getFloatTimeDomainData(buf);
    return Math.min(1, Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length) / usual * .8);
  }, () => (ctx.currentTime - begin) / length);
  await new Promise(done => { src.onended = done; setTimeout(done, length * 1000 + 1500); src.start(); });
}
