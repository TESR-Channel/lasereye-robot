import { defineConfig } from 'vite';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

// ไฟล์ตรวจจับใบหน้าต้องอยู่ในแอป จึงคัดลอกจากแพ็กเกจก่อน build
mkdirSync('public/vision', { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'])
  cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/vision/${f}`);

// หูที่รอฟังชื่อเรียก: ตัวที่แจกมาอ่านไฟล์ผ่าน Node จึงแก้ให้อ่านจากหน่วยความจำเมื่ออยู่ในเบราว์เซอร์
const sherpa = 'node_modules/sherpa-onnx/';
let engine = readFileSync(`${sherpa}sherpa-onnx-wasm-nodejs.js`, 'utf8');
for (const [from, to] of [
  ['if(!ENVIRONMENT_IS_NODE){throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', ''],
  ['require("path")', 'webPath'],
  ['for(var _key in NODERAWFS)', 'if(ENVIRONMENT_IS_NODE)for(var _key in NODERAWFS)'],
]) {
  if (!engine.includes(from)) throw new Error('sherpa-onnx เปลี่ยนรูปแบบ ต้องแก้ vite.config.js');
  engine = engine.replace(from, to);
}
const webPath = `var webPath=(()=>{
const normalize=p=>{const out=[];for(const s of p.split('/')){if(s==='..')out.pop();else if(s&&s!=='.')out.push(s)}return (p[0]==='/'?'/':'')+out.join('/')||'.'};
const join=(...a)=>normalize(a.filter(Boolean).join('/'));
const resolve=(...a)=>normalize('/'+a.reduce((all,p)=>p[0]==='/'?p:all+'/'+p,''));
return {isAbsolute:p=>p[0]==='/',normalize,join,dirname:p=>{const i=p.lastIndexOf('/');return i>0?p.slice(0,i):i?'.':'/'},basename:p=>p.replace(/\\/+$/,'').split('/').pop(),posix:{resolve,relative:(from,to)=>resolve(to)}};
})();
`;
writeFileSync('public/ear/sherpa.js', webPath + engine);
cpSync(`${sherpa}sherpa-onnx-kws.js`, 'public/ear/sherpa-kws.js');
cpSync(`${sherpa}sherpa-onnx-wasm-nodejs.wasm`, 'public/ear/sherpa.wasm');

// ตัวคำนวณของเสียงผู้ชายไทย
for (const ext of ['mjs', 'wasm']) cpSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.${ext}`, `public/voice/ort.${ext}`);

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { target: 'es2022', rollupOptions: { input: ['index.html', 'admin.html', 'my.html'],
    // ตั้งชื่อไฟล์ของหลังบ้านให้ขึ้นต้นด้วย admin จะได้ตัดออกจากชุดอัปเดตของแอปง่าย
    output: { chunkFileNames: c => `assets/${c.moduleIds.some(id => id.includes('/src/admin/')) ? 'admin-shared' : '[name]'}-[hash].js` } } },
  define: {
    __VERSION__: Number(process.env.APP_VERSION || 0),
    __BUILT__: Date.now(),
    __FEED__: JSON.stringify(process.env.APP_FEED || ''),
    __NATIVE__: pkg.nativeLevel,
  },
});
