import { defineConfig } from 'vite';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';

// ไฟล์ตรวจจับใบหน้าต้องอยู่ในแอป จึงคัดลอกจากแพ็กเกจก่อน build
mkdirSync('public/vision', { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'])
  cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/vision/${f}`);

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
export default defineConfig({
  base: './',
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
