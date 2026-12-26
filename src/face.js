// หน้าหุ่นยนต์ LaserEye: ลายเส้นจากโลโก้ TESR แยกเป็นหมวก กระบังหน้า และกราม
// แต่ละชั้นขยับไม่เท่ากัน หัวจึงดูหันได้ ส่วนเส้นเลเซอร์สีแดงในโลโก้คือดวงตา
import P from './logo-paths.js';

// bulge: ความอ้วนของตา, arc: โก่งขึ้น(+)/ตก(-), glow: ความสว่าง
const MOODS = {
  normal:    { bg: [92, 10, 18],  laser: [255, 45, 45],  bulge: 9, arc: 0,   glow: 1 },
  happy:     { bg: [112, 34, 14], laser: [255, 86, 46],  bulge: 8, arc: 26,  glow: 1.1 },
  listening: { bg: [8, 66, 78],   laser: [64, 232, 255], bulge: 12, arc: 0,   glow: 1.2 },
  thinking:  { bg: [84, 58, 12],  laser: [255, 190, 60], bulge: 8, arc: 0,   glow: .9 },
  surprised: { bg: [96, 42, 16],  laser: [255, 120, 60], bulge: 18, arc: 0,   glow: 1.4 },
  love:      { bg: [116, 16, 62], laser: [255, 84, 160], bulge: 14, arc: 28,  glow: 1.3 },
  sad:       { bg: [22, 38, 78],  laser: [92, 148, 255], bulge: 7, arc: -20, glow: .6 },
  angry:     { bg: [120, 6, 6],   laser: [255, 24, 10],  bulge: 10, arc: -6,  glow: 1.7 },
  sleepy:    { bg: [30, 14, 22],  laser: [200, 30, 40],  bulge: 0,  arc: 0,   glow: .16 },
};
// ลำแสงกวาดไปมา [ความกว้าง, ความเร็ว] ตามอารมณ์
const SWEEP = { normal: [.95, 1.7], happy: [.7, 2.4], listening: [.3, 3.2], thinking: [0, 1], surprised: [.15, 6], love: [.3, 1.6], sad: [.5, .8], angry: [.8, 4], sleepy: [0, 1] };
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

export function createFace(canvas) {
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, D = 1, scale = 1, pad = { top: 0, bottom: 0 }, art = {}, artScale = 0;
  let mood = 'sleepy', moodUntil = 0, base = 'sleepy', clock = 0;
  let look = { x: 0, y: 0 }, tracked = -9, glance = { x: 0, y: 0, next: 0 };
  let talking = false, voice = null, beat = 0, wide = .4, nextBlink = 2, blinkAt = -9;
  const s = { nod: 0, x: 0, y: 0, vx: 0, vy: 0, open: 0, ...MOODS.sleepy, bg: [...MOODS.sleepy.bg], laser: [...MOODS.sleepy.laser] };
  const bars = Array(11).fill(0);
  let beam = 0, beamV = 0, sweepAt = 0, sweep = 0;
  let heard = 0, hearing = 0;
  let act = null, nextAct = 3, lastAct = '', pulse = 0, breathe = 0;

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
    s.arc += (m.arc + smile * 24 - s.arc) * k; s.bulge += (m.bulge - smile * 2 - s.bulge) * k;
    s.nod = act?.bob?.(p) || 0;
    if (mood === 'thinking' && !calm) t = { x: Math.sin(clock * 5) * .9, y: -.3 }; // กวาดแบบสแกน
    s.vx += ((t.x - s.x) * 150 - s.vx * 21) * dt; s.x += s.vx * dt;
    s.vy += ((t.y - s.y) * 150 - s.vy * 21) * dt; s.y += s.vy * dt;

    // ลำแสงวิ่งรอบจุดที่มอง และทิ้งหางไว้ข้างหลัง
    const [span, speed] = SWEEP[mood];
    sweep += ((calm ? 0 : span * (act?.look ? .25 : 1)) - sweep) * slow; sweepAt += dt * speed;
    const to = Math.max(-1.25, Math.min(1.25, s.x * .8 + Math.sin(sweepAt) * sweep));
    if (dt > 0) beamV += ((to - beam) / dt - beamV) * ease(dt, 14);
    beam = to;

    // ได้ยินเสียงคน: ไฟที่ปากและวงคลื่นขยับตาม แล้วค่อยๆ ลดลงเมื่อเงียบ
    heard += (hearing - heard) * ease(dt, hearing > heard ? 30 : 7); hearing *= Math.exp(-dt * 5);

    const v = talking && voice ? voice() : { open: act?.jaw?.(p) || 0, wide: .4, beat: 0 };
    s.open += (v.open - s.open) * ease(dt, 32);
    wide += (v.wide - wide) * ease(dt, 18); beat += (v.beat - beat) * ease(dt, 10);
    bars.forEach((v, i) => {
      const reach = Math.max(0, 1 - Math.abs(i - 5) / (3 + wide * 5));
      const to = talking ? s.open * reach * (.45 + .55 * Math.abs(Math.sin(clock * (9 + i * 1.7) + i * 2.1))) : heard > .08 ? heard * Math.max(.15, 1 - Math.abs(i - 5) / 6.5) * (.55 + .45 * Math.abs(Math.sin(clock * (8 + i * 1.3) + i * 1.9))) : mood === 'listening' && !calm ? .12 + .12 * Math.sin(clock * 5 + i * .7) : breathe * .3 * Math.exp(-(((clock * 5 % 22 - 5 - i) / 1.3) ** 2)); // ไฟวิ่งที่ปากเหมือนไฟสถานะ
      bars[i] += (to - v) * ease(dt, 20);
    });
    if (clock > nextBlink) { blinkAt = clock; nextBlink = clock + (Math.random() < .2 ? .3 : 1.8 + Math.random() * 3); }
  }

  const rgb = (c, a = 1) => `rgba(${c.map(Math.round).join()},${a})`;
  function layer(name, x, y) { g.drawImage(art[name], CX - 760 + x, CY - 870 + y, 1520, 1740); }

  function eyeShape(side, focus, blink, grow) {
    const up = [], down = [], n = 36;
    for (let i = 0; i <= n; i++) {
      const t = i / n, [x0, y0] = curve(t), tail = (t - focus) * side * beamV > 0 ? Math.min(.3, Math.abs(beamV) * .16) : 0;
      const e = Math.exp(-(((t - focus) / (.09 + tail * .6)) ** 2));
      const half = (4.5 * Math.sin(Math.PI * Math.min(1, t * 1.2 + .02) / 2) + s.bulge * e) * blink * 2 + grow;
      const x = side < 0 ? x0 : 2 * CX - x0, bend = Math.exp(-(((t - .5) / .3) ** 2)), y = y0 - s.arc * 2 * bend + s.y * 14 * bend;
      up.push([x, y - half]); down.push([x, y + half]);
    }
    const p = new Path2D();
    [...up, ...down.reverse()].forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y));
    p.closePath();
    return p;
  }
  function eyes() {
    const b = (clock - blinkAt) / .2;
    const shut = b >= 0 && b < 1 ? 1 - Math.sin(b * Math.PI) * .96 : 1;
    const breath = mood === 'sleepy' && !calm ? .7 + .6 * Math.sin(clock * 1.4) : 1;
    const power = s.glow * breath * (1 + pulse * .28) * (1 + beat * .45) * (.35 + .65 * shut);
    for (const side of [-1, 1]) {
      const focus = Math.max(.14, Math.min(.88, .52 - side * beam * .32));
      g.fillStyle = '#150306'; g.fill(eyeShape(side, focus, 1, 9)); // ร่องกระบัง
      g.globalCompositeOperation = 'lighter';
      for (const [grow, a] of [[46, .05], [28, .09], [14, .16], [6, .28]]) { g.fillStyle = rgb(s.laser, Math.min(1, a * power)); g.fill(eyeShape(side, focus, shut, grow)); }
      g.globalCompositeOperation = 'source-over';
      // เส้นหรี่ๆ ทั้งเส้น แล้วสว่างจัดตรงลำแสง พร้อมหางที่ค่อยๆ จางตามหลัง
      const line = eyeShape(side, focus, shut, 0), mid = side < 0 ? curve(focus)[0] : 2 * CX - curve(focus)[0];
      const left = 90 + Math.max(0, beamV) * 130, right = 90 + Math.max(0, -beamV) * 130;
      const shine = g.createLinearGradient(mid - left, 0, mid + right, 0), on = Math.min(1, .3 + power);
      shine.addColorStop(0, rgb(s.laser, 0)); shine.addColorStop(left / (left + right), rgb(s.laser.map(v => v + (255 - v) * .1), on)); shine.addColorStop(1, rgb(s.laser, 0));
      g.fillStyle = rgb(s.laser, on * .45); g.fill(line);
      g.fillStyle = shine; g.fill(line);
      // จุดร้อนตรงกลางตา
      const [x0, y0] = curve(focus), x = side < 0 ? x0 : 2 * CX - x0, bend = Math.exp(-(((focus - .5) / .3) ** 2)), y = y0 + (s.y * 14 - s.arc * 2) * bend, [xa, ya] = curve(focus - .04), [xb, yb] = curve(focus + .04), tilt = -side * Math.atan2(yb - ya, xb - xa), r = s.bulge * 2 * shut;
      if (r > 2) {
        g.fillStyle = 'rgba(255,248,240,.95)';
        if (mood === 'love') heart(x, y, r * .95);
        else { g.beginPath(); g.ellipse(x, y, r * 2.4, r * .42, tilt, 0, 7); g.fill(); }
      }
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
  function heart(x, y, r) {
    g.beginPath(); g.moveTo(x, y + r * .9);
    g.bezierCurveTo(x - r * 1.7, y - r * .2, x - r * .8, y - r * 1.3, x, y - r * .4);
    g.bezierCurveTo(x + r * .8, y - r * 1.3, x + r * 1.7, y - r * .2, x, y + r * .9); g.fill();
  }

  function draw() {
    const cy = pad.top + (H - pad.top - pad.bottom) / 2 - 45 * scale, cx = W / 2;
    g.setTransform(D, 0, 0, D, 0, 0);
    const back = g.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * .6);
    back.addColorStop(0, rgb(s.bg.map(v => v * 1.35))); back.addColorStop(.55, rgb(s.bg.map(v => v * .75))); back.addColorStop(1, rgb(s.bg.map(v => v * .3)));
    g.fillStyle = back; g.fillRect(0, 0, W, H);

    g.translate(cx + s.x * 46 * scale, cy + (s.y * 26 + (calm ? 0 : Math.sin(clock * 1.9) * (9 + breathe * 13) + s.nod + beat * 20)) * scale);
    const size = scale * (1 + (calm ? 0 : pulse * .008));
    g.scale(size, size); g.translate(-CX, -CY);
    if (!talking && heard > .08) { // วงสว่างรอบหัว = ได้ยินเสียงตอนนี้
      g.lineWidth = 10 + heard * 46; g.strokeStyle = `rgba(64,232,255,${Math.min(.85, heard * .9)})`;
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

  let last = 0;
  function frame(ms) { step(Math.min(.04, (ms - last) / 1000 || 0)); last = ms; draw(); requestAnimationFrame(frame); }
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
