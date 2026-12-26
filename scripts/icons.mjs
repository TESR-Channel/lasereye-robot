// วาดไอคอนจากลายเส้นเดียวกับหน้าหุ่นยนต์ในแอป
// ใช้: node scripts/icons.mjs  (ต้องมี Playwright ในเครื่อง ไฟล์ที่ได้ commit ไว้แล้ว ไม่ต้องรันตอน build)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import P from '../src/logo-paths.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const CX = 1204;
const curve = t => { const u = 1 - t; return [u * u * 640 + 2 * u * t * 840 + t * t * CX, u * u * 972 + 2 * u * t * 1306 + t * t * 1412]; };
const angle = t => { const [a, b] = curve(t - .02), [c, d] = curve(t + .02); return Math.atan2(d - b, c - a) * 180 / Math.PI; };
const both = draw => [-1, 1].map(side => `<g transform="${side < 0 ? '' : `translate(${2 * CX} 0) scale(-1 1)`}">${draw}</g>`).join('');
const N = 9, leds = Array.from({ length: N }, (_, i) => {
  const t = .07 + i / (N - 1) * .87, [x, y] = curve(t), lit = Math.min(1, .72 + i / (N - 1) * .5); // สว่างสุดที่กลางหน้า
  return { x, y, t, lit };
});
const led = (w, h, fill, op = 1) => leds.map(l => `<rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}" opacity="${l.lit * op}" transform="translate(${l.x} ${l.y}) rotate(${angle(l.t)})"/>`).join('');
const line = Array.from({ length: 31 }, (_, i) => curve(.01 + i / 30 * .98).map(v => v.toFixed(1)).join(' ')).join('L');
const plate = 'M640 1290 L690 1400 830 1560 860 1700 1060 1800 1350 1800 1550 1700 1580 1560 1718 1400 1768 1290Z';

/** head: ความสูงของหัวเทียบกับไอคอน, bare: ไม่มีพื้นหลัง (ชั้นหน้าของ Android) */
const icon = ({ head, bare }) => {
  const k = 1000 * head / 1590;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000">
<defs>
<radialGradient id="bg" cx=".5" cy=".46" r=".72"><stop offset="0" stop-color="#b3121f"/><stop offset=".5" stop-color="#5f0a13"/><stop offset="1" stop-color="#170406"/></radialGradient>
<linearGradient id="gold" gradientUnits="userSpaceOnUse" x1="500" y1="400" x2="1900" y2="2000"><stop offset="0" stop-color="#ffe9ad"/><stop offset=".45" stop-color="#d9b658"/><stop offset="1" stop-color="#a07a2a"/></linearGradient>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="26"/></filter>
<filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="26" stdDeviation="34" flood-color="#000" flood-opacity=".55"/></filter>
</defs>
${bare ? '' : '<rect width="1000" height="1000" fill="url(#bg)"/>'}
<g transform="translate(500 500) scale(${k}) translate(${-CX} -1204)">
<g filter="url(#drop)" fill-rule="evenodd"><g fill="#0b0b0d"><path d="${P.helmetS}"/><path d="${plate}"/><path d="${P.jawS}"/><path d="${P.visorS}"/></g></g>
<g fill="url(#gold)" fill-rule="evenodd"><path d="${P.helmet}"/><path d="${P.jaw}"/></g>
<path d="${P.visorS}" fill="#0b0b0d" fill-rule="evenodd"/><path d="${P.visor}" fill="url(#gold)" fill-rule="evenodd"/>
${both(`<path d="M${line}" fill="none" stroke="#0a0304" stroke-width="46" stroke-linecap="round" stroke-linejoin="round"/>`)}
<g filter="url(#glow)">${both(led(84, 56, '#ff1a1a'))}</g>
${both(led(60, 28, '#ff2a26'))}${both(led(40, 9, '#ffd9d0', .9))}
</g></svg>`;
};

const res = 'android/app/src/main/res';
const jobs = [
  ['public/icons/apple-touch-icon.png', 180, { head: .86 }],
  ['public/icons/icon-192.png', 192, { head: .86 }],
  ['public/icons/icon-512.png', 512, { head: .86 }],
  ['public/icons/favicon.png', 48, { head: .96 }],
  [`${res}/drawable-xxxhdpi/ic_launcher_foreground.png`, 432, { head: .55, bare: true }],
];
mkdirSync('public/icons', { recursive: true }); mkdirSync(`${res}/drawable-xxxhdpi`, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage();
for (const [file, size, how] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0;background:none}svg{display:block;width:${size}px;height:${size}px}</style>${icon(how)}`);
  writeFileSync(file, await page.screenshot({ omitBackground: true }));
}
await browser.close();
