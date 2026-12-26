// เสียงผู้ชายไทยที่สร้างในเครื่องเอง ไม่ใช้เน็ต ไม่ใช้กุญแจ (ที่มาและสัญญาอนุญาต: public/voice/README.md)
import { G2P } from './g2p.js';

export const RATE = 24000;
const STATES = [
  ['enc_kv', [4, 2, 1, 4, 60, 24]], ['dec_kv', [4, 2, 1, 4, 122, 40]], ['enc_pos', [1], 'int64'], ['dec_pos', [1], 'int64'],
  ['stem_buf', [1, 88, 3]], ['conv_buf', [1, 120, 90]], ['phase_state', [1]], ['ola_tail', [1, 212]], ['noise_pos', [1], 'int64'],
];
const SPOKEN = { // คำอังกฤษที่อ่านแบบไทยชัดกว่า
  lasereye: 'เลเซอร์อาย', laser: 'เลเซอร์', tesr: 'ที อี เอส อาร์', ok: 'โอเค', robot: 'โรบอท', bluetooth: 'บลูทูธ', wifi: 'ไวไฟ',
  internet: 'อินเทอร์เน็ต', website: 'เว็บไซต์', web: 'เว็บ', computer: 'คอมพิวเตอร์', android: 'แอนดรอยด์', video: 'วิดีโอ', online: 'ออนไลน์',
  server: 'เซิร์ฟเวอร์', camera: 'คาเมร่า', check: 'เช็ก', lobby: 'ล็อบบี้', lift: 'ลิฟต์', map: 'แมป', menu: 'เมนู', hotel: 'โฮเทล',
};

/** แบ่งเป็นท่อนสั้นตามเว้นวรรค เพราะเสียงชัดที่สุดกับประโยคสั้น */
export function phrases(text, max = 80) {
  const out = [];
  for (const line of text.replace(/[*_#`"“”()[\]]/g, ' ').split(/[\n!?;]+|(?<![ก-ฮ])\.(?=\s|$)/)) {
    let now = '';
    for (const word of line.trim().split(/\s+/)) {
      if (now && now.length + word.length > max) { out.push(now); now = ''; }
      now += (now ? ' ' : '') + word;
    }
    if (/[\p{L}\p{N}]/u.test(now)) out.push(now);
  }
  return out;
}

/** ort: ONNX Runtime, get(ชื่อไฟล์): คืน ArrayBuffer ของไฟล์ใน public/voice */
export function createVoice(ort, get) {
  let ready, names, english;
  const json = async name => JSON.parse(new TextDecoder().decode(await get(name)));
  const load = () => ready ||= (async () => {
    const [model, male, vocab, thai] = await Promise.all([get('model.onnx'), get('male.bin'), json('vocab.json'), json('thai.json')]);
    const session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    return { session, vocab, g2p: new G2P(thai), male: new ort.Tensor('float32', new Float32Array(male), [1, 224]) };
  })().catch(e => { ready = null; throw e; });

  async function sounds(text) { // ข้อความ -> เสียงอ่าน
    const { g2p } = await load();
    text = text.normalize('NFC').replace(/[\u200B-\u200D\uFEFF]/g, '').replace(/[A-Za-z]+/g, w => SPOKEN[w.toLowerCase()] ? ` ${SPOKEN[w.toLowerCase()]} ` : w);
    if (!g2p.oovFallback && g2p.needsOovFallback(text)) { // ชื่อเฉพาะที่ไม่มีในพจนานุกรม
      names ||= Promise.all([import('./names.js'), get('names.bin')]).then(async ([m, data]) => {
        const plain = new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')));
        g2p.setOovFallback(m.createTltkOovFallback(await plain.json()));
      });
      await names.catch(() => { names = null; }); // ไม่มีก็ยังอ่านได้ แค่ชื่อเฉพาะเพี้ยนกว่า
    }
    // คำอังกฤษเปิดพจนานุกรมอังกฤษ ตัวย่อหรือคำที่ไม่รู้จักให้สะกดทีละตัว
    let words = {};
    if (/[A-Za-z]{2}/.test(text)) words = await (english ||= json('english.json')).catch(() => { english = null; return {}; });
    return text.split(/([A-Za-z]+(?:'[a-z]+)?)/).map((part, i) => {
      if (!part.trim()) return '';
      const word = part.toLowerCase();
      return i % 2 && !/^[A-Z]{2,5}$/.test(part) && Object.hasOwn(words, word) ? words[word] : g2p.convert(part);
    }).join(' ').replace(/\s+/g, ' ').trim();
  }

  async function phrase(text) {
    const { session, vocab, male } = await load();
    const ids = [0, ...[...await sounds(text)].filter(c => Object.hasOwn(vocab, c)).map(c => vocab[c]), 0];
    const out = [];
    if (ids.length < 3) return out;
    const whole = (list, dims) => new ort.Tensor('int64', BigInt64Array.from(list, BigInt), dims);
    const state = Object.fromEntries(STATES.map(([name, dims, type = 'float32']) => {
      const n = dims.reduce((a, b) => a * b, 1);
      return [name, new ort.Tensor(type, type === 'int64' ? new BigInt64Array(n) : new Float32Array(n), dims)];
    }));
    for (let at = 0, size = 36; at < ids.length; at += size, size += 8) { // ขนาดท่อนนี้คือค่าที่ผู้สร้างเสียงกำหนด
      const commit = Math.min(size, ids.length - at), part = ids.slice(at, at + commit + 8);
      const result = await session.run({ ...state, phoneme_chunk: whole(part, [1, part.length]), voice_vec: male, commit_len: whole([commit], [1]) });
      out.push(new Float32Array(result.audio_chunk.data));
      for (const [name] of STATES) if (result[`new_${name}`]) state[name] = result[`new_${name}`];
    }
    return out;
  }

  return {
    load, sounds,
    /** คืนคลื่นเสียง Float32Array ที่ความถี่ RATE */
    async speak(text) {
      const parts = [];
      for (const p of phrases(text)) parts.push(...await phrase(p), new Float32Array(RATE * .14));
      if (!parts.length) throw new Error('nothing to say');
      const all = new Float32Array(parts.reduce((n, p) => n + p.length, 0));
      let at = 0;
      for (const p of parts) { all.set(p, at); at += p.length; }
      return all;
    },
  };
}
