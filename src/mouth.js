// แปลงข้อความเป็นจังหวะปาก: แต่ละพยางค์อ้ากว้างหรือห่อตามสระ และหุบก่อนเสียง ม บ ป พ
// Android และเบราว์เซอร์ไม่ให้คลื่นเสียงที่กำลังพูดมาใช้ จึงคำนวณจากข้อความแล้วปรับจังหวะทุกครั้งที่ระบบบอกว่าถึงคำไหน
const SHAPES = [ // [สระ, อ้า, กว้าง]
  [/[าะัำ]|a/i, 1, .55], [/[ไใ]/, .9, .75], [/แ/, .85, 1], [/โ|o/i, .65, .1], [/[ุู]|u/i, .35, 0],
  [/[ิี]|i|y/i, .35, 1], [/[ึื]/, .35, .8], [/เ|e/i, .55, .9],
];
const LEAD = 'เแโใไ', AFTER = /[ะาำิีึืุูั]/, SYL = .185, PAUSE = .2;
const words = globalThis.Intl?.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;

function split(word) { // ตัดคำเป็นพยางค์แบบประมาณ
  if (/^\d+$/.test(word)) return [...word];
  if (!/[ก-ฮ]/.test(word)) return word.match(/[^aeiouy]*[aeiouy]+[^aeiouy]*/gi) || [word];
  const out = [];
  let cur = '', vowel = false;
  for (const c of word) {
    const lead = LEAD.includes(c), after = AFTER.test(c);
    if (cur && (lead || (after && vowel && !LEAD.includes(cur[0])))) {
      // พยัญชนะตัวสุดท้ายก่อนสระใหม่เป็นของพยางค์ถัดไป
      const m = after && cur.length > 1 ? cur.match(/^(.*?)([ก-ฮ][่-๋]?)$/) : null;
      out.push(m ? m[1] : cur); cur = m ? m[2] : ''; vowel = false;
    }
    cur += c; if (lead || after) vowel = true;
  }
  if (cur) out.push(cur);
  // คำไม่มีรูปสระ เช่น ถนน: ราว 2 พยัญชนะต่อพยางค์
  return out.flatMap(p => { const n = (p.match(/[ก-ฮ]/g) || []).length; return AFTER.test(p) || LEAD.includes(p[0]) || n < 4 ? [p] : p.match(/.{1,2}/g); });
}

export function buildTrack(text) {
  const list = [];
  let t = 0;
  const parts = words ? [...words.segment(text)].map(s => [s.segment, s.index]) : [...text.matchAll(/\s+|\S+/g)].map(m => [m[0], m.index]);
  for (const [word, index] of parts) {
    if (!/[\p{L}\p{N}]/u.test(word)) { t += /[,.!?…]/.test(word) ? PAUSE * 1.5 : /\s/.test(word) ? PAUSE : 0; continue; }
    let at = index;
    for (const syl of split(word)) {
      const [, open, wide] = SHAPES.find(([re]) => re.test(syl)) || [0, .7, .35];
      list.push({ t, d: SYL, at, open, wide, shut: /^[เแโใไ]?[มบปพผภ]|^[mbp]/i.test(syl) });
      t += SYL; at += syl.length;
    }
  }
  return { list, length: t };
}

let pace = 1; // ความเร็วพูดจริงของเครื่องนี้ เรียนรู้จากประโยคก่อนๆ
/** นาฬิกาปากของหนึ่งประโยค */
export function createMouth(text, now = () => performance.now() / 1000) {
  const { list, length } = buildTrack(text);
  let origin = now(), from = 0, rate = pace, started = false, began = 0, level = null, progress = null;
  const pos = () => started ? from + (now() - origin) * rate : -1;
  return {
    length,
    start() { if (!started) { started = true; origin = began = now(); from = 0; } },
    /** ระบบเสียงบอกว่ากำลังอ่านตัวอักษรที่ index */
    sync(index) {
      const s = list.findLast(x => x.at <= index);
      if (!s) return;
      const dt = now() - origin;
      if (started && dt > .12) rate = Math.max(.6, Math.min(1.7, rate * .6 + (s.t - from) / dt * .4));
      if (!started) began = now();
      started = true; from = s.t; origin = now();
    },
    /** มีคลื่นเสียงจริง: loud() ความดัง 0-1, at() พูดไปแล้วกี่ส่วน */
    follow(loud, at) { level = loud; progress = at; },
    /** พูดไปแล้วกี่ส่วนของข้อความ 0..1 หรือ null ถ้าไม่รู้ */
    where: () => progress ? progress() : null,
    /** พูดจบ: จำความเร็วไว้ใช้ประโยคหน้า */
    finish() { const took = now() - began; if (started && !level && length > .5 && took > .3) pace = Math.max(.5, Math.min(1.8, length / took)); },
    shape() {
      if (level) {
        const v = level(), s = list.findLast(x => x.t <= progress() * length);
        return { open: v < .12 ? 0 : v * (.55 + .45 * (s?.open ?? .7)), wide: s?.wide ?? .4, beat: v * .8 };
      }
      // เสียงยาวกว่าที่ประมาณ: วนจังหวะต่อ ปากจึงไม่หยุดก่อนพูดจบ
      let p = pos(); if (length && p > length) p %= length;
      const s = p < 0 ? null : list.findLast(x => x.t <= p);
      if (!s || p > s.t + s.d) return { open: 0, wide: .4, beat: 0 };
      const u = (p - s.t) / s.d, attack = s.shut ? Math.max(0, (u - .22) / .3) : .35 + u / .35;
      const env = Math.min(1, attack) * (u > .6 ? 1 - (u - .6) * 1.5 : 1);
      return { open: s.open * env, wide: s.wide, beat: s.open * (1 - u) };
    },
  };
}
