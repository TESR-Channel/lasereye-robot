// คำเรียกหุ่นยนต์ เขียนเป็นหน่วยเสียงที่ตัวฟังรู้จัก (public/ear/tokens.txt)
// คนพูดไม่เหมือนกัน จึงใส่หลายแบบต่อหนึ่งคำ แบบเหล่านี้ได้จากการดูว่าตัวฟังได้ยินเสียงไทยเป็นอะไร
export const CALL = 'สวัสดีเลเซอร์';

const mix = (...parts) => parts.reduce((all, part) => all.flatMap(a => part.map(b => `${a} ${b}`)));
const laser = ['S ER0', 'S EH1 L', 'S OW1', 'S AA1'];
const words = {
  sawatdee: [
    ...mix(['S OW1 W AA1 T', 'S OW1 W AH1 T', 'S AH0 W AA1 T', 'S OW1 AY1 T', 'S OW1 W AA1 Z'], ['D IY1'], ['L EY1', 'L IH1'], laser),
    's uǒ w à d ì l éi s è', 's à w à d ì l éi s ōu',
  ],
  watdee: mix(['W AH1 T D IY1 L EY1'], laser), // หวัดดีเลเซอร์
  hey: mix(['HH EY1 L EY1'], ['Z ER0', ...laser.slice(0, 3)]),
  tesr: ['HH EY1 T IY1 IY1 EH1 S AA1 R', 'HH EY1 T IY1 S AA1 R', 'HH EY1 D IY1 IY1 EH1 S AA1', 'HH EY1 T EH1 S ER0', 'h ēi T IY1 EH1 S AA1'],
};
export const KEYWORDS = Object.entries(words).flatMap(([name, list]) => list.map(p => `${p} @${name}`)).join('\n') + '\n';
