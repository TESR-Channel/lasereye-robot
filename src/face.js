// หน้าหุ่นยนต์ LaserEye: ลายเส้นจากโลโก้ TESR แยกเป็นหมวก กระบังหน้า และกราม
// แต่ละชั้นขยับไม่เท่ากัน หัวจึงดูหันได้ ส่วนเส้นเลเซอร์สีแดงในโลโก้คือดวงตา
import P from './logo-paths.js';

// สีตามแบรนด์ TESR: แดง ทอง ขาว ดำ อารมณ์แยกกันด้วยจังหวะไฟ ไม่ใช่ด้วยสีอื่น
// arc: โก่งขึ้น(+)/ตก(-), glow: ความสว่าง, run: ไฟวิ่ง [ระยะ, ความเร็ว], lit: ไฟติดพื้นทั้งแถว
const MOODS = {
  normal:    { bg: [92, 10, 18],  laser: [255, 34, 34],   arc: 0,   glow: 1,   run: [1, 1.9],   lit: .16 },
  happy:     { bg: [112, 26, 14], laser: [255, 70, 34],   arc: 22,  glow: 1.1, run: [.8, 3],    lit: .3 },
  listening: { bg: [38, 7, 11],   laser: [255, 240, 226], arc: 0,   glow: 1.1, run: [0, 1],     lit: .14 },
  thinking:  { bg: [72, 46, 14],  laser: [255, 196, 84],  arc: 0,   glow: 1,   run: [1, 6.5],   lit: .12 },
  surprised: { bg: [120, 22, 16], laser: [255, 214, 190], arc: 0,   glow: 1.3, run: [0, 1],     lit: 1 },
  love:      { bg: [128, 12, 26], laser: [255, 60, 72],   arc: 24,  glow: 1.3, run: [.5, 1.6],  lit: .6 },
  sad:       { bg: [34, 14, 18],  laser: [178, 34, 34],   arc: -18, glow: .8,  run: [.5, .8],   lit: .25 },
  angry:     { bg: [120, 6, 6],   laser: [255, 20, 8],    arc: -6,  glow: 1.5, run: [1, 5],     lit: .55 },
  sleepy:    { bg: [28, 10, 14],  laser: [170, 24, 28],   arc: 0,   glow: .5,  run: [0, 1],     lit: .22 },
};
const CX = 1204, CY = 1212, BLACK = '#0b0b0d';
const LAYERS = { helmet: ['helmetS', 'helmet'], jaw: ['jawS', 'jaw'], visor: ['visorS', 'visor'] };
const paths = Object.fromEntries(Object.entries(P).map(([k, d]) => [k, new Path2D(d)]));
const plate = new Path2D('M640 1290 L690 1400 830 1560 860 1700 1060 1800 1350 1800 1550 1700 1580 1560 1718 1400 1768 1290Z');

// รอยแยกระหว่างหน้ากากบนกับกรามล่าง กรามล่างเลื่อนลงเวลาอ้าปาก
const SEAM = [[640, 1650], [850, 1752], [1052, 1784], [1356, 1784], [1558, 1752], [1768, 1650]];
const seam = dy => SEAM.map(([x, y]) => `${x} ${y + dy}`).join(' ');
const upper = new Path2D(`M640 1000 L${seam(0)} 1768 1000Z`), lower = new Path2D(`M640 2200 L${seam(0)} 1768 2200Z`);

// เส้นเลเซอร์ข้างซ้าย จากปลายกระบังเข้ากลาง ข้างขวาเป็นภาพสะท้อน
const curve = t => { const u = 1 - t; return [u * u * 640 + 2 * u * t * 840 + t * t * 1204, u * u * 972 + 2 * u * t * 1306 + t * t * 1412]; };

// ท่าเล็กๆ ตอนอยู่ว่าง ให้รู้ว่ายังทำงานอยู่ p คือเวลาในท่านั้น 0..1
const wave = (p, n) => Math.sin(p * Math.PI * 2 * n) * Math.sin(p * Math.PI);
const IDLE = {
  scan:  { sec: 3.2, look: p => ({ x: Math.sin(p * Math.PI * 2) * 1.05, y: 0 }) },          // กวาดตามองซ้ายขวา
  peek:  { sec: 2.6, look: (p, side) => ({ x: (p < .5 ? side : -side) * .9, y: -.25 }) },   // ชะโงกมองทีละข้าง
  nod:   { sec: 1.5, bob: p => wave(p, 2) * 34 },                                            // พยักหน้า
  chew:  { sec: 1.3, jaw: p => Math.max(0, wave(p, 1.5)) * .3 },                             // ขยับกราม
  smile: { sec: 1.8, smile: p => Math.sin(p * Math.PI) },                                    // ยิ้มตา
};

// หลอด LED เรียงตามร่องกระบังทั้งสองข้าง u คือตำแหน่งจากปลายซ้าย (-1) ผ่านกลาง (0) ถึงปลายขวา (1)
const LEDS = [-1, 1].flatMap(side => Array.from({ length: 19 }, (_, i) => {
  const t = .05 + i / 18 * .91, [x, y] = curve(t), [xa, ya] = curve(t - .02), [xb, yb] = curve(t + .02);
  return { x: side < 0 ? x : 2 * CX - x, y, tilt: -side * Math.atan2(yb - ya, xb - xa), u: side * (1 - t), bend: Math.exp(-(((t - .5) / .3) ** 2)), v: 0 };
}));
const groove = [-1, 1].map(side => { const p = new Path2D(); for (let i = 0; i <= 30; i++) { const [x, y] = curve(.01 + i / 30 * .98); p.lineTo(side < 0 ? x : 2 * CX - x, y); } return p; });

export function createFace(canvas) {
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, D = 1, scale = 1, pad = { top: 0, bottom: 0 }, art = {}, artScale = 0;
  let mood = 'sleepy', moodUntil = 0, base = 'sleepy', clock = 0;
  let look = { x: 0, y: 0 }, tracked = -9, glance = { x: 0, y: 0, next: 0 };
  let talking = false, voice = null, beat = 0, wide = .4, nextBlink = 2, blinkAt = -9;
  const s = { nod: 0, x: 0, y: 0, vx: 0, vy: 0, open: 0, ...MOODS.sleepy, bg: [...MOODS.sleepy.bg], laser: [...MOODS.sleepy.laser] };
  const bars = Array(11).fill(0);
  let runAt = 0, span = 0, headAt = 0;
  let heard = 0, hearing = 0;
  let act = null, nextAct = 3, lastAct = '', pulse = 0, breathe = 0;
  let aura = 0, spin = 0, ringOn = 0;
  // ประกายไฟลอยขึ้นช้าๆ รอบหัว x,y เป็นสัดส่วนของจอ
  const sparks = Array.from({ length: calm ? 0 : 18 }, () => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 1.6, v: .012 + Math.random() * .03, w: Math.random() * 7 }));

  function resize() {
    D = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * D; canvas.height = H * D;
    fit();
  }
  // วาดชั้นที่ไม่เปลี่ยนรูปเก็บเป็นภาพไว้ก่อน แต่ละเฟรมจึงเบา
  function fit() {
    scale = Math.min(Math.max(120, H - pad.top - pad.bottom) / 1880, W * .92 / 1500);
    const k = scale * D;
    if (Math.abs(k - artScale) < artScale * .01) return;
    artScale = k;
    for (const [name, [shadow, line]] of Object.entries(LAYERS)) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(1520 * k); c.height = Math.ceil(1740 * k);
      const a = c.getContext('2d');
      a.setTransform(k, 0, 0, k, -(CX - 760) * k, -(CY - 870) * k);
      a.fillStyle = BLACK;
      if (name === 'jaw') a.fill(plate);
      a.fill(paths[shadow], 'evenodd');
      const m = a.createLinearGradient(500, 400, 1900, 2000);
      m.addColorStop(0, '#f3dc97'); m.addColorStop(.45, '#d5b45a'); m.addColorStop(1, '#a88432');
      a.fillStyle = m; a.fill(paths[line], 'evenodd');
      art[name] = c;
    }
  }
  addEventListener('resize', resize); resize();

  const ease = (dt, rate) => 1 - Math.exp(-dt * rate);
  function step(dt) {
    clock += dt;
    if (moodUntil && clock > moodUntil) { mood = base; moodUntil = 0; }
    const m = MOODS[mood], k = ease(dt, 9), slow = ease(dt, 4);
    s.glow += (m.glow - s.glow) * k;
    for (let i = 0; i < 3; i++) { s.bg[i] += (m.bg[i] - s.bg[i]) * slow; s.laser[i] += (m.laser[i] - s.laser[i]) * k; }

    // ไม่มีใครให้มอง: เหลือบไปมาเอง
    let t = look;
    if (clock - tracked > 1.5) {
      if (clock > glance.next) {
        const rest = Math.random() < .4;
        glance = { x: rest ? 0 : Math.random() * 1.6 - .8, y: rest ? 0 : Math.random() * .8 - .4, next: clock + 1 + Math.random() * 2.5 };
      }
      t = mood === 'sleepy' || calm ? { x: 0, y: mood === 'sleepy' ? .5 : 0 } : glance;
    }
    // อยู่ว่าง: หายใจช้าๆ ตลอด และทำท่าเล็กๆ เป็นระยะ
    const idle = mood === 'normal' && !talking;
    breathe += ((idle ? 1 : 0) - breathe) * slow; pulse = Math.sin(clock * 1.9) * breathe;
    if (!idle) { act = null; nextAct = clock + 2.5; }
    else if (!act && !calm && clock > nextAct) {
      const names = Object.keys(IDLE).filter(n => n !== lastAct);
      lastAct = names[Math.random() * names.length | 0];
      act = { ...IDLE[lastAct], from: clock, side: Math.random() < .5 ? -1 : 1 };
    }
    let p = act ? (clock - act.from) / act.sec : 0;
    if (p >= 1) { act = null; nextAct = clock + 2 + Math.random() * 3.5; }
    if (act?.look) t = act.look(p, act.side);
    const smile = act?.smile?.(p) || 0;
    s.arc += (m.arc + smile * 22 - s.arc) * k; s.lit += (m.lit - s.lit) * k;
    s.nod = act?.bob?.(p) || 0;
    if (mood === 'thinking' && !calm) t = { x: Math.sin(clock * 5) * .9, y: -.3 }; // กวาดแบบสแกน
    s.vx += ((t.x - s.x) * 150 - s.vx * 21) * dt; s.x += s.vx * dt;
    s.vy += ((t.y - s.y) * 150 - s.vy * 21) * dt; s.y += s.vy * dt;

    // ได้ยินเสียงคน: ไฟที่ปากและวงคลื่นขยับตาม แล้วค่อยๆ ลดลงเมื่อเงียบ
    heard += (hearing - heard) * ease(dt, hearing > heard ? 30 : 7); hearing *= Math.exp(-dt * 5);

    const v = talking && voice ? voice() : { open: act?.jaw?.(p) || 0, wide: .4, beat: 0 };
    s.open += (v.open - s.open) * ease(dt, 32);
    wide += (v.wide - wide) * ease(dt, 18); beat += (v.beat - beat) * ease(dt, 10);
    // ไฟตา: หัวไฟวิ่งไปกลับ หลอดที่ผ่านไปแล้วค่อยๆ ดับจึงเห็นเป็นหาง
    span += ((calm ? 0 : m.run[0]) - span) * slow; runAt += dt * m.run[1];
    const before = headAt; headAt = Math.sin(runAt) * span + s.x * .3 * (1 - span * .7);
    const from = Math.min(before, headAt) - .035, till = Math.max(before, headAt) + .035;
    for (const led of LEDS) {
      const far = Math.abs(led.u);
      let on = s.lit;
      if (led.u >= from && led.u <= till && mood !== 'sleepy' && mood !== 'listening') on = 1;
      if (mood === 'listening') on = heard > .08 ? (far < .08 + heard ? 1 : s.lit) : s.lit + (calm ? .2 : .38 * Math.max(0, Math.sin(clock * 4.2 - far * 6)) ** 3);
      else if (heard > .08 && far < heard * .8) on = 1; // ได้ยินเสียงตอนรอเรียกชื่อ
      if (talking) on = Math.max(on * .8, far < .06 + s.open * .95 ? 1 : 0);
      led.v += (on - led.v) * ease(dt, on > led.v ? 60 : 3.6);
    }
    bars.forEach((v, i) => {
      const reach = Math.max(0, 1 - Math.abs(i - 5) / (3 + wide * 5));
      const to = talking ? s.open * reach * (.45 + .55 * Math.abs(Math.sin(clock * (9 + i * 1.7) + i * 2.1))) : heard > .08 ? heard * Math.max(.15, 1 - Math.abs(i - 5) / 6.5) * (.55 + .45 * Math.abs(Math.sin(clock * (8 + i * 1.3) + i * 1.9))) : mood === 'listening' && !calm ? .12 + .12 * Math.sin(clock * 5 + i * .7) : breathe * .3 * Math.exp(-(((clock * 5 % 22 - 5 - i) / 1.3) ** 2)); // ไฟวิ่งที่ปากเหมือนไฟสถานะ
      bars[i] += (to - v) * ease(dt, 20);
    });
    // รัศมีหลังหัวสว่างตามเสียงพูดและเสียงที่ได้ยิน วงแหวนหมุนเร็วขึ้นตอนคิด
    const live = mood === 'sleepy' ? 0 : 1;
    aura += ((talking ? .35 + s.open * .9 : mood === 'thinking' ? .5 : mood === 'listening' ? .3 + heard * .6 : .16 * live) - aura) * ease(dt, 8);
    ringOn += (live - ringOn) * slow;
    spin += dt * (mood === 'thinking' ? 1.5 : talking ? .32 : .12);
    for (const p of sparks) { p.y -= p.v * dt * (1 + aura); p.x += Math.sin(clock * .6 + p.w) * .0004; if (p.y < -.03) { p.y = 1.03; p.x = Math.random(); } }
    if (clock > nextBlink) { blinkAt = clock; nextBlink = clock + (Math.random() < .2 ? .3 : 1.8 + Math.random() * 3); }
  }

  const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
  function layer(name, x, y) { g.drawImage(art[name], CX - 760 + x, CY - 870 + y, 1520, 1740); }

  function eyes() {
    const b = (clock - blinkAt) / .2;
    const shut = b >= 0 && b < 1 ? 1 - Math.sin(b * Math.PI) * .96 : 1;
    const breath = mood === 'sleepy' && !calm ? .7 + .6 * Math.sin(clock * 1.4) : 1;
    const power = s.glow * breath * (1 + pulse * .2) * shut;
    g.strokeStyle = '#0a0304'; g.lineWidth = 20; g.lineCap = 'round'; g.lineJoin = 'round';
    for (const p of groove) g.stroke(p); // ร่องที่ฝังหลอดไฟ
    for (const led of LEDS) {
      const v = Math.min(1, led.v * power), y = led.y + (s.y * 10 - s.arc * 1.4) * led.bend;
      g.save(); g.translate(led.x, y); g.rotate(led.tilt);
      if (v > .45) {
        g.globalCompositeOperation = 'lighter';
        for (const [w, h, a] of [[40, 24, .1], [27, 13, .2]]) { g.fillStyle = rgb(s.laser, a * v); g.beginPath(); g.ellipse(0, 0, w, h, 0, 0, 7); g.fill(); }
        g.globalCompositeOperation = 'source-over';
      }
      g.fillStyle = rgb(s.laser.map(c => c + (255 - c) * Math.max(0, v - .75) * 1.6), .1 + .9 * v);
      g.beginPath(); g.roundRect(-14, -4.5, 28, 9, 4.5); g.fill();
      g.restore();
    }
  }
  function mouth(jx, jy, drop) {
    g.save(); g.translate(jx, jy);
    g.fillStyle = BLACK; g.fill(plate);
    if (drop >= 2) { // ในปาก: มืดและมีแสงเลเซอร์เรืองออกมา
      const hole = new Path2D(`M${SEAM.slice(1, -1).map(([x, y]) => `${x + (x < CX ? 14 : -14)} ${y - 6}`).join(' L')} L${SEAM.slice(1, -1).reverse().map(([x, y]) => `${x + (x < CX ? 14 : -14)} ${y + drop + 8}`).join(' L')}Z`);
      g.fillStyle = '#080203'; g.fill(hole);
      g.save(); g.clip(hole);
      const w = 130 + wide * 190, y = 1784 + drop / 2;
      for (const [k, a] of [[1, .22], [.72, .4], [.42, .75]]) { g.fillStyle = rgb(s.laser, a); g.beginPath(); g.ellipse(CX, y, w * k, drop * .62 * k, 0, 0, 7); g.fill(); }
      g.fillStyle = 'rgba(255,244,232,.9)'; g.beginPath(); g.ellipse(CX, y, w * .3, drop * .13, 0, 0, 7); g.fill();
      g.restore();
    }
    if (drop < 2) { layer('jaw', 0, 0); g.restore(); return; }
    g.save(); g.clip(upper); layer('jaw', 0, 0); g.restore();
    g.translate(0, drop); g.clip(lower); layer('jaw', 0, 0);
    g.restore();
  }
  // หลังหัว: เงาที่พื้น รัศมี และวงแหวนแบบจอเครื่องมือ
  function backdrop() {
    const floor = g.createRadialGradient(CX, 2110, 0, CX, 2110, 620);
    floor.addColorStop(0, 'rgba(0,0,0,.5)'); floor.addColorStop(1, 'rgba(0,0,0,0)');
    g.save(); g.translate(0, 2110 * .86); g.scale(1, .14); g.fillStyle = floor; g.beginPath(); g.arc(CX, 2110, 620, 0, 7); g.fill(); g.restore();
    if (aura > .01) {
      const halo = g.createRadialGradient(CX, CY, 420, CX, CY, 1180);
      halo.addColorStop(0, rgb(s.laser, Math.min(.5, aura * .42))); halo.addColorStop(.55, rgb(s.laser, Math.min(.2, aura * .12))); halo.addColorStop(1, rgb(s.laser, 0));
      g.globalCompositeOperation = 'lighter'; g.fillStyle = halo; g.beginPath(); g.arc(CX, CY, 1180, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    }
    if (ringOn > .02) {
      g.lineCap = 'butt';
      for (const [r, w, n, part, dir, a] of [[905, 5, 3, .62, 1, .34], [948, 2.5, 48, .35, -.6, .26], [990, 9, 4, .16, .45, .2]]) {
        g.strokeStyle = `rgba(220,188,98,${a * ringOn * (.75 + aura * .5)})`; g.lineWidth = w;
        const turn = calm ? 0 : spin * dir, arc = Math.PI * 2 / n;
        for (let i = 0; i < n; i++) { g.beginPath(); g.arc(CX, CY, r, turn + i * arc, turn + (i + part) * arc); g.stroke(); }
      }
    }
  }
  function draw() {
    const cy = pad.top + (H - pad.top - pad.bottom) / 2 - 45 * scale, cx = W / 2;
    g.setTransform(D, 0, 0, D, 0, 0);
    const back = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * .6);
    back.addColorStop(0, rgb(s.bg.map(v => v * 1.35))); back.addColorStop(.55, rgb(s.bg.map(v => v * .75))); back.addColorStop(1, rgb(s.bg.map(v => v * .3)));
    g.fillStyle = back; g.fillRect(0, 0, W, H);
    if (ringOn > .02) { // ประกายไฟ: สว่างตรงกลางจอ จางที่ขอบ
      g.fillStyle = '#f0d488';
      for (const p of sparks) {
        const a = ringOn * (.14 + .2 * Math.sin(clock * 1.3 + p.w) ** 2) * Math.sin(Math.min(1, Math.max(0, p.y)) * Math.PI);
        g.globalAlpha = a; g.beginPath(); g.arc(p.x * W, p.y * H, p.r, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
    }

    g.translate(cx + s.x * 46 * scale, cy + (s.y * 26 + (calm ? 0 : Math.sin(clock * 1.9) * (9 + breathe * 13) + s.nod + beat * 20)) * scale);
    const size = scale * (1 + (calm ? 0 : pulse * .008));
    g.scale(size, size); g.translate(-CX, -CY);
    backdrop();
    if (!talking && heard > .08) { // วงสว่างรอบหัว = ได้ยินเสียงตอนนี้
      g.lineWidth = 5 + heard * 26; g.strokeStyle = `rgba(245,242,236,${Math.min(.8, heard * .85)})`;
      g.beginPath(); g.arc(CX, CY, 800 + heard * 70, 0, 7); g.stroke();
    }
    if (mood === 'listening') { // วงคลื่น = กำลังรับเสียง
      g.lineWidth = 8;
      for (let i = 0; i < 3; i++) {
        const p = calm ? i / 3 : (clock * .45 + i / 3) % 1;
        g.strokeStyle = rgb(s.laser, .4 * (1 - p)); g.beginPath(); g.arc(CX, CY, 780 + p * 620, 0, 7); g.stroke();
      }
    }
    layer('helmet', s.x * 10, s.y * 8);
    const jx = s.x * 24, jy = s.y * 16 + s.open * 14, drop = s.open * 128;
    mouth(jx, jy, drop);
    // ปาก: แถบเสียง
    bars.forEach((v, i) => {
      const h = 9 + v * 118, x = CX + (i - 5) * 33 + jx;
      g.fillStyle = rgb(s.laser, .25 + Math.min(.75, v * 1.6)); g.beginPath(); g.roundRect(x - 9, 1700 + jy - h / 2, 18, h, 9); g.fill();
    });
    g.translate(s.x * 34, s.y * 22);
    layer('visor', 0, 0);
    eyes();
  }

  // ตอนมีเรื่องให้ดู (พูด ฟัง คิด หันตามคน) วาดเต็มความลื่น ตอนอยู่ว่างวาดครึ่งเดียว ตอนหลับยิ่งน้อย เครื่องจึงไม่ร้อนและประหยัดแบต
  let last = 0;
  function frame(ms) {
    requestAnimationFrame(frame);
    const lively = talking || moodUntil || act || heard > .05 || hearing > .05 || clock - tracked < 2 || mood === 'listening' || mood === 'thinking';
    const gap = lively ? 12 : mood === 'sleepy' ? 62 : 30;
    if (ms - last < gap) return;
    const dt = Math.min(.1, (ms - last) / 1000 || 0), n = Math.ceil(dt / .034) || 1; // ก้าวย่อย ให้การเคลื่อนไหวนิ่งแม้วาดห่าง
    last = ms;
    for (let i = 0; i < n; i++) step(dt / n);
    draw();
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
    setPadding(top, bottom) { pad = { top, bottom }; fit(); },
    /** shape() คืน {open, wide, beat} ของปากขณะพูด; ส่ง null เมื่อพูดจบ */
    talk(shape) { voice = shape; talking = !!shape; },
    /** ความดังของเสียงคนที่ไมค์ได้ยิน 0..1 */
    hear(level) { hearing = Math.max(hearing, level); },
    blink() { blinkAt = clock; },
  };
}
