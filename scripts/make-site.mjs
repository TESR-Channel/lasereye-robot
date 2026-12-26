// รวมเว็บ + ชุดอัปเดต + latest.json ไว้ใน site/ เพื่อขึ้น GitHub Pages
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const version = Number(process.env.APP_VERSION);
if (!(version > 0)) throw new Error('ต้องตั้ง APP_VERSION');
const { nativeLevel } = JSON.parse(readFileSync('package.json', 'utf8'));
rmSync('site', { recursive: true, force: true });
mkdirSync('site');
const zip = `bundle-${version}.zip`;
// หลังบ้านใช้ผ่านเว็บ ไม่ต้องอยู่ในแอป
execFileSync('zip', ['-qr', `../site/${zip}`, '.', '-x', 'admin.html', 'my.html', 'assets/admin*', 'assets/my*', 'assets/talk*', 'assets/pdf*'], { cwd: 'dist' });
cpSync('dist', 'site', { recursive: true });
const checksum = createHash('sha256').update(readFileSync(`site/${zip}`)).digest('hex');
writeFileSync('site/latest.json', JSON.stringify({ version, native: nativeLevel, url: zip, checksum }));
const apk = 'android/app/build/outputs/apk/debug/app-debug.apk';
if (existsSync(apk)) cpSync(apk, 'site/lasereye.apk');
