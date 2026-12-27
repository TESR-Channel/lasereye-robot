// อัปเดตหน้าเว็บในแอปผ่านเน็ต โดยไม่ต้องติดตั้ง APK ใหม่
import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater as Up } from '@capgo/capacitor-updater';

export const VERSION = __VERSION__;       // เลขรันของ GitHub Actions
const FEED = __FEED__;                    // ที่อยู่ latest.json ว่างไว้ = ยังไม่เปิดใช้
const NATIVE = __NATIVE__;                // เพิ่มเลขใน package.json เมื่อเพิ่มปลั๊กอิน (ต้องลง APK ใหม่)

const native = Capacitor.isNativePlatform();
// บอกว่าเวอร์ชันนี้เปิดได้จริง ถ้าไม่บอกภายใน 15 วินาที แอปจะถอยกลับเวอร์ชันก่อนเอง
export const markHealthy = () => native && Up.notifyAppReady().catch(() => {});

/** หน้าเว็บ: เลขรุ่นล่าสุดที่อยู่บนเซิร์ฟเวอร์ หรือ 0 ถ้าเช็กไม่ได้ */
export async function latestWeb() {
  try {
    const r = await fetch(new URL(`latest.json?t=${Date.now()}`, document.baseURI), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    return r.ok ? (await r.json()).version | 0 : 0;
  } catch { return 0; }
}

/** canRestart() = true ถ้าสลับเวอร์ชันได้ทันทีโดยไม่ขัดจังหวะคนใช้ */
export async function checkUpdate(canRestart) {
  if (!native) return 'เปิดเว็บใหม่ก็ได้เวอร์ชันล่าสุด';
  if (!FEED) return 'ยังไม่ได้ตั้งที่อยู่อัปเดต';
  try {
    const res = await fetch(`${FEED}?t=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(res.status);
    const { version, url, checksum, native: needs } = await res.json();
    if (version <= VERSION) return 'ล่าสุดแล้ว';
    if (needs > NATIVE) return 'มีเวอร์ชันใหม่ที่ต้องติดตั้งแอปอีกครั้ง';
    const { bundles } = await Up.list();
    const have = bundles.find(b => b.version === String(version));
    if (have?.status === 'error') return `เวอร์ชัน ${version} เปิดไม่ได้ จึงใช้เวอร์ชันเดิม`;
    const b = have && have.status !== 'downloading' ? have
      : await Up.download({ url: new URL(url, FEED).href, version: String(version), checksum });
    if (canRestart()) await Up.set({ id: b.id });
    else await Up.next({ id: b.id });
    return `เวอร์ชัน ${version} พร้อมแล้ว จะเปลี่ยนเมื่อเปิดแอปครั้งหน้า`;
  } catch (e) { console.warn('update', e); return 'เช็กไม่ได้ ใช้เวอร์ชันเดิมต่อ'; }
}
