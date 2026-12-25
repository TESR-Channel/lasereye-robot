// วาดหน้าหุ่นยนต์บน canvas ทุกค่ามีสปริงให้เคลื่อนไหวนุ่มเหมือนมีชีวิต
// lid: เปลือกตาบน, low: เปลือกตาล่าง, brow: มุมเอียงเปลือกตา, smile: ความโค้งปาก
const MOODS = {
  normal:    { bg: [255, 197, 58],  lid: 0,   low: 0,   brow: 0,    smile: .5,  pupil: 1,    blush: .5 },
  happy:     { bg: [255, 178, 62],  lid: 0,   low: .34, brow: 0,    smile: 1,   pupil: 1.12, blush: 1 },
  listening: { bg: [108, 214, 196], lid: 0,   low: 0,   brow: 0,    smile: .25, pupil: 1.2,  blush: .5 },
  thinking:  { bg: [255, 197, 58],  lid: .22, low: .1,  brow: 0,    smile: 0,   pupil: .9,   blush: .2 },
  surprised: { bg: [255, 214, 92],  lid: 0,   low: 0,   brow: 0,    smile: 0,   pupil: .7,   blush: .4, open: .55 },
  love:      { bg: [255, 158, 178], lid: 0,   low: .22, brow: 0,    smile: 1,   pupil: 1.3,  blush: 1 },
  sad:       { bg: [134, 184, 232], lid: .2,  low: 0,   brow: -.35, smile: -.8, pupil: 1.15, blush: .1 },
  angry:     { bg: [246, 116, 84],  lid: .22, low: .1,  brow: .45,  smile: -.6, pupil: .8,   blush: 0 },
  sleepy:    { bg: [126, 134, 206], lid: .97, low: 0,   brow: 0,    smile: .2,  pupil: 1,    blush: .3 },
};
const INK = '#3a2016';

export function createFace(canvas) {
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, mood = 'sleepy', moodUntil = 0, base = 'sleepy';
  let look = { x: 0, y: 0 }, talking = false, nextBlink = 2, blinkAt = -9, glance = { x: 0, y: 0, next: 0 };
  let tracked = -9, clock = 0, pad = { top: 0, bottom: 0 };
  const s = { x: 0, y: 0, vx: 0, vy: 0, open: 0, ...MOODS.sleepy, bg: [...MOODS.sleepy.bg] };

  function resize() {
    const d = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * d; canvas.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
  }
  addEventListener('resize', resize); resize();

  function step(dt) {
    clock += dt;
    if (moodUntil && clock > moodUntil) { mood = base; moodUntil = 0; }
    const m = MOODS[mood], k = 1 - Math.exp(-dt * 9);
    for (const p of ['lid', 'low', 'brow', 'smile', 'pupil', 'blush']) s[p] += (m[p] - s[p]) * k;
    for (let i = 0; i < 3; i++) s.bg[i] += (m.bg[i] - s.bg[i]) * (1 - Math.exp(-dt * 4));

    // ไม่มีใครให้มอง: เหลือบไปมาเอง
    let t = look;
    if (clock - tracked > 1.5) {
      if (clock > glance.next) {
        const rest = Math.random() < .45;
        glance = { x: rest ? 0 : Math.random() * 1.4 - .7, y: rest ? 0 : Math.random() * .8 - .4, next: clock + 1 + Math.random() * 2.5 };
      }
      t = mood === 'sleepy' || calm ? { x: 0, y: 0 } : glance;
    }
    if (mood === 'thinking') t = { x: .5, y: -.75 };
    s.vx += ((t.x - s.x) * 150 - s.vx * 21) * dt; s.x += s.vx * dt;
    s.vy += ((t.y - s.y) * 150 - s.vy * 21) * dt; s.y += s.vy * dt;

    const want = talking ? .25 + .75 * Math.abs(Math.sin(clock * 11) * Math.sin(clock * 6.3 + 1)) : (m.open || 0);
    s.open += (want - s.open) * (1 - Math.exp(-dt * 24));
    if (clock > nextBlink) { blinkAt = clock; nextBlink = clock + (Math.random() < .18 ? .28 : 2 + Math.random() * 3.5); }
  }

  function eye(cx, cy, r, side) {
    const b = (clock - blinkAt) / .17;
    const blink = b >= 0 && b < 1 ? Math.sin(b * Math.PI) : 0;
    const lid = Math.max(s.lid, blink), px = cx + s.x * r * .4, py = cy + s.y * r * .38;
    if (lid > .93) { // หลับตา: เส้นโค้ง
      g.beginPath(); g.arc(cx, cy - r * .25, r * .85, .22 * Math.PI, .78 * Math.PI);
      g.lineWidth = r * .13; g.lineCap = 'round'; g.strokeStyle = INK; g.stroke();
      return;
    }
    g.save();
    // ช่องตาที่เปิดอยู่ = วงกลม ตัดด้วยเปลือกตาบนและล่าง
    g.beginPath();
    const top = cy - r + 2 * r * lid, tilt = s.brow * r * side;
    g.moveTo(cx - r * 1.1, top - tilt); g.quadraticCurveTo(cx, top - r * .16 * (lid ? 1 : 0), cx + r * 1.1, top + tilt);
    g.lineTo(cx + r * 1.1, cy + r * 1.1);
    const lo = cy + r * 1.1 - s.low * r * 1.5;
    g.lineTo(cx + r * 1.1, lo + s.low * r * .7); g.quadraticCurveTo(cx, lo - s.low * r * .7, cx - r * 1.1, lo + s.low * r * .7);
    g.closePath(); g.clip();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
    g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
    const ir = r * .62;
    g.fillStyle = '#1c7f93'; g.beginPath(); g.arc(px, py, ir, 0, 7); g.fill();
    g.fillStyle = '#4fc3cf'; g.beginPath(); g.arc(px, py + ir * .28, ir * .72, 0, 7); g.fill();
    g.fillStyle = '#1d110c';
    if (mood === 'love') heart(px, py, ir * .78 * (1 + .06 * Math.sin(clock * 7)));
    else { g.beginPath(); g.arc(px, py, Math.min(ir * .9, ir * .6 * s.pupil), 0, 7); g.fill(); }
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(px - ir * .34, py - ir * .38, ir * .26, 0, 7); g.fill();
    g.beginPath(); g.arc(px + ir * .34, py + ir * .36, ir * .12, 0, 7); g.fill();
    g.restore();
  }
  function heart(x, y, r) {
    g.fillStyle = '#e8294f'; g.beginPath(); g.moveTo(x, y + r * .9);
    g.bezierCurveTo(x - r * 1.7, y - r * .2, x - r * .8, y - r * 1.3, x, y - r * .4);
    g.bezierCurveTo(x + r * .8, y - r * 1.3, x + r * 1.7, y - r * .2, x, y + r * .9); g.fill();
  }

  function draw() {
    const [r1, g1, b1] = s.bg.map(Math.round);
    g.fillStyle = `rgb(${r1},${g1},${b1})`; g.fillRect(0, 0, W, H);
    const breathe = calm ? 0 : Math.sin(clock * 1.7);
    const room = H - pad.top - pad.bottom;
    const r = Math.min(W * .2, room / 3.3), gap = r * 1.16;
    const cx = W / 2 + s.x * r * .16, cy = pad.top + room / 2 - r * .42 + s.y * r * .12 + breathe * r * .02;
    // แก้ม
    g.globalAlpha = s.blush * .75; g.fillStyle = '#ff7d6e';
    for (const d of [-1, 1]) { g.beginPath(); g.ellipse(cx + d * (gap + r * .62), cy + r * 1.12, r * .3, r * .19, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
    eye(cx - gap, cy, r * (1 + s.x * -.03), 1);
    eye(cx + gap, cy, r * (1 + s.x * .03), -1);
    // ปาก
    const my = cy + r * 1.22, mw = r * (.42 + .1 * s.smile) * (1 - s.open * .22), sm = s.smile * r * .3, op = s.open * r * .5;
    g.lineWidth = r * .1; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INK;
    const p = new Path2D(); p.moveTo(cx - mw, my);
    if (op > r * .03) {
      p.quadraticCurveTo(cx, my + sm * .4 - op * .25, cx + mw, my);
      p.bezierCurveTo(cx + mw, my + op * 1.3 + sm, cx - mw, my + op * 1.3 + sm, cx - mw, my); p.closePath();
      g.fillStyle = '#7d1f2c'; g.fill(p); g.save(); g.clip(p);
      g.fillStyle = '#ff7d6e'; g.beginPath(); g.ellipse(cx, my + op * 1.15 + sm * .8, mw * .7, op * .5, 0, 0, 7); g.fill(); g.restore();
    } else p.quadraticCurveTo(cx, my + sm * 2, cx + mw, my);
    g.stroke(p);
    if (mood === 'sleepy') {
      g.fillStyle = '#fff'; g.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const p = calm ? (i + 1) / 4 : (clock * .3 + i / 3) % 1;
        g.globalAlpha = Math.sin(p * Math.PI);
        g.font = `700 ${r * (.2 + p * .3)}px Mali, sans-serif`;
        g.fillText('z', cx + r * (1.7 + p * .55), cy - r * (.75 + p * .75));
      }
      g.globalAlpha = 1;
    }
  }

  let last = 0;
  function frame(ms) {
    step(Math.min(.04, (ms - last) / 1000 || 0)); last = ms; draw(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    /** ให้ตามองจุดหนึ่งบนจอ x,y อยู่ในช่วง -1..1 */
    lookAt(x, y) { look = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }; tracked = clock; },
    /** อารมณ์ประจำ */
    setBase(m) { base = m; if (!moodUntil) mood = m; },
    /** แสดงอารมณ์ชั่วคราว แล้วกลับไปอารมณ์ประจำ */
    show(m, seconds = 3) { if (!MOODS[m]) return; mood = m; moodUntil = clock + seconds; },
    /** เว้นที่บนล่างให้ข้อความและปุ่ม */
    setPadding(top, bottom) { pad = { top, bottom }; },
    talk(on) { talking = on; },
    blink() { blinkAt = clock; },
    get mood() { return mood; },
  };
}
