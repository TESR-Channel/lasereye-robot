// หาหน้าคนจากกล้อง ประมวลผลในเครื่องทั้งหมด ภาพไม่ถูกส่งออกไปไหน
let detector, stream, facing = 'user', timer, starting = 0;

async function load() {
  if (detector) return;
  const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const base = new URL('vision', document.baseURI).href;
  const files = await FilesetResolver.forVisionTasks(base);
  detector = await FaceDetector.createFromOptions(files, {
    baseOptions: { modelAssetPath: `${base}/face.tflite`, delegate: 'CPU' },
    runningMode: 'VIDEO', minDetectionConfidence: .55,
  });
}

export function stopCamera() {
  starting++;
  clearTimeout(timer);
  stream?.getTracks().forEach(t => t.stop());
  stream = null;
}

/** onFace({x,y,size}) เมื่อเห็นหน้า, onFace(null) เมื่อไม่เห็น */
export async function startCamera(video, onFace, wanted = facing) {
  stopCamera();
  const me = starting;
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('no camera');
  facing = wanted;
  const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 } } });
  if (me !== starting) { s.getTracks().forEach(t => t.stop()); return facing; }
  stream = s;
  video.srcObject = s;
  await video.play();
  await load();
  if (me !== starting) return facing;
  // บางเครื่องให้กล้องอีกตัวมาแทน จึงเชื่อค่าที่กล้องรายงาน
  facing = s.getVideoTracks()[0].getSettings().facingMode || facing;
  let seen = -1, found = performance.now();
  const loop = () => {
    if (me !== starting) return;
    if (!document.hidden && video.readyState >= 2 && video.currentTime !== seen) {
      seen = video.currentTime;
      const { detections } = detector.detectForVideo(video, performance.now());
      let best = null;
      for (const { boundingBox: b } of detections) if (b && (!best || b.width > best.width)) best = b;
      if (best) {
        const x = (best.originX + best.width / 2) / video.videoWidth * 2 - 1;
        const y = (best.originY + best.height / 2) / video.videoHeight * 2 - 1;
        // กล้องหน้าหันเข้าหาคน ซ้ายขวาจึงกลับด้านกับจอ
        found = performance.now();
        onFace({ x: facing === 'environment' ? x : -x, y, size: best.width / video.videoWidth });
      } else onFace(null);
    }
    // เห็นหน้าคน: ตามให้ลื่น ไม่มีใครนานแล้ว: ตรวจห่างลงเพื่อประหยัดแบต
    timer = setTimeout(loop, performance.now() - found < 4000 ? 80 : 260);
  };
  loop();
  return facing;
}
export const flipCamera = (video, onFace) => startCamera(video, onFace, facing === 'user' ? 'environment' : 'user');
