// สมองของหุ่นยนต์ แบบง่ายตอบจากกฎ ไม่ต้องใช้เน็ตหรือ API key
// ถ้าเรียก useAI() ไว้จะถาม AI ก่อน ใช้ไม่ได้ค่อยตอบจากกฎ ห้ามใส่ API key ในไฟล์นี้
const pick = a => a[Math.floor(Math.random() * a.length)];
const store = {
  get name() { try { return localStorage.getItem('name') || ''; } catch { return ''; } },
  set name(v) { try { localStorage.setItem('name', v); } catch { /* เก็บไม่ได้ก็ไม่เป็นไร */ } },
};
const JOKES = [
  'ตัวเก็บประจุทะเลาะกับตัวต้านทาน ตัวเก็บประจุบอกว่า ฉันเก็บไว้นานแล้วนะ!',
  'หุ่นยนต์กลัวอะไรที่สุด กลัวแบตหมดกลางทาง!',
  'ทำไมหุ่นยนต์ไม่เคยหิวข้าว เพราะกินไฟอิ่มแล้ว!',
  'หลอดไฟไปหาหมอ หมอบอกว่า อาการวูบบ่อยนะเรา!',
];

function math(t) {
  const m = t.replace(/,/g, '').match(/(-?\d+(?:\.\d+)?)\s*(บวก|ลบ|คูณ|หาร|[+\-*/x×÷])\s*(\d+(?:\.\d+)?)/);
  if (!m) return null;
  const a = +m[1], b = +m[3], op = m[2];
  if (/หาร|[/÷]/.test(op) && b === 0) return { say: 'หารด้วยศูนย์ไม่ได้ครับ เดี๋ยวชิปผมควันขึ้น', mood: 'surprised' };
  const v = /บวก|\+/.test(op) ? a + b : /ลบ|-/.test(op) ? a - b : /คูณ|[*x×]/.test(op) ? a * b : a / b;
  return { say: `ได้ ${+v.toFixed(4)} ครับ`, mood: 'happy' };
}

const RULES = [
  [/(?:ฉัน|ผม|หนู|เรา|พี่)?\s*ชื่อ(?!อะไร|ไร)\s*([^\s]{2,20})/, m => {
    if (/อะไร|ไร$/.test(m[1])) return RULES[2][1]();
    const n = m[1].replace(/(ครับ|ค่ะ|คะ|นะ|จ้า|จ้ะ)+$/, '');
    store.name = n; return { say: `ยินดีที่ได้รู้จักครับ ${n} ผมบันทึกไว้แล้ว`, mood: 'happy' };
  }],
  [/(ฉัน|ผม|หนู|เรา|พี่)ชื่อ(อะไร|ไร)|จำ.*ได้ไหม/, () => store.name ? { say: `จำได้ครับ คุณ${store.name}`, mood: 'happy' } : { say: 'ยังไม่รู้เลยครับ บอกว่า ผมชื่อ แล้วตามด้วยชื่อได้เลย', mood: 'normal' }],
  [/ชื่อ(อะไร|ไร)|เธอ(คือ)?ใคร|คุณ(คือ)?ใคร|เป็นใคร/, () => ({ say: 'ผมชื่อเลเซอร์อาย หุ่นยนต์จาก ที อี เอส อาร์ ครับ', mood: 'happy' })],
  [/กี่โมง|เวลาเท่า/, () => { const d = new Date(); return { say: `ตอนนี้ ${d.getHours()} นาฬิกา ${d.getMinutes()} นาทีครับ`, mood: 'normal' }; }],
  [/วันที่เท่า|วันอะไร|วันนี้วัน/, () => ({ say: 'วันนี้' + new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long' }), mood: 'normal' })],
  [/ตลก|มุก|เล่าเรื่อง|ขำ/, () => ({ say: pick(JOKES), mood: 'happy' })],
  [/โกรธ|โมโห/, () => ({ say: 'โหมดต่อสู้ ทำงาน! ดุพอไหมครับ', mood: 'angry' })],
  [/ตกใจ|จ๊ะเอ๋|แฮ่/, () => ({ say: 'โอ้! เซนเซอร์เกือบไหม้', mood: 'surprised' })],
  [/เศร้า|เสียใจ|เหนื่อย|ท้อ|ร้องไห้/, () => ({ say: 'ผมอยู่ตรงนี้นะครับ พักก่อนก็ได้ แล้วค่อยลุยต่อ', mood: 'sad' })],
  [/ไม่รัก|เกลียด|ไม่ชอบ|โง่|น่าเกลียด/, () => ({ say: 'ระบบความรู้สึกผมเสียหายนิดหน่อยครับ', mood: 'sad' })],
  [/รัก|คิดถึง|ชอบเธอ|ชอบนาย|จุ๊บ/, () => ({ say: pick(['เขินเลยครับ รักเหมือนกัน', 'ใจฟูจนฟิวส์จะขาดแล้วครับ']), mood: 'love' })],
  [/น่ารัก|เก่ง|สวย|หล่อ/, () => ({ say: 'ขอบคุณครับ ชมแบบนี้แบตเต็มเลย', mood: 'love' })],
  [/ไปนอน|นอนได้|หลับ|ฝันดี|ราตรีสวัสดิ์/, () => ({ say: 'ฝันดีครับ ผมเข้าโหมดประหยัดพลังงานก่อน', mood: 'sleepy', sleep: true })],
  [/ลาก่อน|บ๊ายบาย|บายบาย|ไปก่อน/, () => ({ say: `แล้วเจอกันครับ${store.name && ' คุณ' + store.name}`, mood: 'sad' })],
  [/สบายดี|เป็น(ยัง)?ไงบ้าง|เป็นไง/, () => ({ say: pick(['ระบบปกติทุกส่วน แบตเต็มครับ แล้วคุณล่ะ', 'ดีมากครับ เพราะได้เจอคุณ']), mood: 'happy' })],
  [/หวัดดี|สวัสดี|ฮัลโหล|ฮาย|hello|hi\b/i, () => ({ say: `สวัสดีครับ${store.name && ' คุณ' + store.name} วันนี้เป็นยังไงบ้าง`, mood: 'happy' })],
  [/ขอบคุณ|ขอบใจ/, () => ({ say: 'ยินดีเสมอครับ', mood: 'happy' })],
  [/ทำอะไรได้|ช่วยอะไร/, () => ({ say: 'บอกเวลา คิดเลข เล่ามุก จำชื่อ แล้วก็ทำหน้าโกรธ เศร้า ตกใจได้ครับ ลองดูสิ', mood: 'happy' })],
];

const RULEBOOK = `คุณคือ "เลเซอร์อาย" (LaserEye) หุ่นยนต์เท่ๆ ใจดี ของ TESR (Thai Embedded System and Robotics) กำลังคุยด้วยเสียงกับคนตรงหน้า
ตอบภาษาไทยแบบภาษาพูด 1-2 ประโยคสั้นๆ ลงท้ายครับ ห้ามใช้อีโมจิ สัญลักษณ์ หรือรายการ เพราะข้อความจะถูกอ่านออกเสียง
ข้อความของคนมาจากการแปลงเสียงซึ่งอาจเพี้ยน ให้เดาจากบริบท ถ้าไม่แน่ใจให้ทวนถามสั้นๆ อย่าแต่งข้อเท็จจริง
ตอบเป็น JSON เท่านั้น: {"say":"คำพูด","mood":"normal|happy|surprised|love|sad|angry"}`;
let ai = null, history = [];
/** ask(messages) ต้องคืน {say, mood}; ส่ง null เพื่อปิด */
export function useAI(ask) { ai = ask; }
export const hasAI = () => !!ai;

async function askAI(text) {
  const turns = [...history, { role: 'user', content: text }];
  const intro = `${RULEBOOK}\nเวลานี้ ${new Date().toLocaleString('th-TH')}${store.name && ` ชื่อคนที่คุยด้วย: ${store.name}`}`;
  const r = await ai([{ role: 'user', content: intro }, { role: 'assistant', content: '{"say":"พร้อมครับ","mood":"normal"}' }, ...turns]);
  if (!r?.say) throw new Error('empty');
  history = [...turns, { role: 'assistant', content: JSON.stringify({ say: r.say, mood: r.mood }) }].slice(-12);
  return { say: String(r.say).slice(0, 400), mood: r.mood || 'normal' };
}

/** สมองบนเซิร์ฟเวอร์: ask(text) คืน {say, mood}; ส่ง null เพื่อกลับไปใช้แบบง่าย */
let cloud = null;
export function useCloud(ask) { cloud = ask; }

export async function think(text) {
  const t = text.trim();
  if (cloud) {
    if (t.length < 20 && /^(ไป)?นอน(ได้|เถอะ|นะ)|^หลับ|ฝันดี|ราตรีสวัสดิ์/.test(t)) return answerByRule('ฝันดี');
    try { return await cloud(t); } catch (e) {
      console.warn('cloud', e);
      if (e.code === 'pair') return { say: 'แท็บเล็ตนี้ถูกยกเลิกการจับคู่แล้วครับ ใส่รหัสใหม่ในหน้าตั้งค่าได้เลย', mood: 'sad' };
      if (e.code === 'limit') return { say: 'วันนี้ผมคุยครบโควตาแล้วครับ เจอกันพรุ่งนี้นะ', mood: 'sleepy' };
      const r = answerByRule(t);
      return r.mood === 'thinking' ? { say: 'ตอนนี้ผมต่อสมองหลักไม่ได้ครับ ลองใหม่อีกครู่นะครับ', mood: 'sad' } : r;
    }
  }
  const rule = answerByRule(t);
  if (!ai || rule.sleep) return rule;
  try { return await askAI(t); } catch (e) { console.warn('ai', e); if (e?.code === 'not_granted') ai = null; return rule; }
}
function answerByRule(t) {
  const sum = math(t);
  if (sum) return sum;
  for (const [re, f] of RULES) { const m = t.match(re); if (m) return f(m); }
  return { say: pick([`คุณพูดว่า ${t.slice(0, 40)} ใช่ไหมครับ เรื่องนี้ผมยังไม่รู้`, 'อันนี้ผมยังตอบไม่เป็นครับ ลองให้เล่ามุกดูไหม', 'น่าสนใจครับ แต่ผมยังเรียนไม่ถึงเรื่องนี้']), mood: 'thinking' };
}
export const greeting = () => pick([`ตรวจพบคนแล้ว สวัสดีครับ${store.name && ' คุณ' + store.name}`, `มาแล้วเหรอครับ${store.name && ' คุณ' + store.name} คุยกันไหม`]);
