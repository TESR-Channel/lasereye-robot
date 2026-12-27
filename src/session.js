// iPhone แยกโวลูมเป็นสองชุด: ตอนเปิดไมค์ใช้โวลูมโทรศัพท์ ตอนเล่นเสียงใช้โวลูมสื่อ (WebKit ตั้ง play-and-record เป็นโหมดวิดีโอคอล)
// จึงต้องอยู่ในโหมดเล่นเสียงเสมอ ยกเว้นช่วงที่ฟังจริงๆ ปุ่มโวลูมจะได้ปรับเสียงหุ่นยนต์ตรงๆ
const nav = globalThis.navigator;
export const APPLE = !!nav?.audioSession || /iPhone|iPad/.test(nav?.userAgent || '');
let changed = 0;
const set = type => { try { if (nav?.audioSession && nav.audioSession.type !== type) { nav.audioSession.type = type; changed = Date.now(); } } catch { /* ไม่รองรับ */ } };
export const micMode = () => set('play-and-record');
export const speakerMode = () => set('playback');
/** หลังสลับโหมด ลำโพงต้องใช้เวลาครู่หนึ่งก่อนเสียงจะออกเต็ม */
export const speakerReady = () => { speakerMode(); return new Promise(r => setTimeout(r, Math.max(0, changed + 350 - Date.now()))); };
