// Scanner QR: BarcodeDetector bila ada, jika tidak pakai jsQR (dimuat dari CDN)
let stream, on = false;

export async function start(video, cb) {
  if (!navigator.mediaDevices?.getUserMedia) throw { name: 'Unsupported' };
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  video.srcObject = stream; await video.play(); on = true;
  const det = 'BarcodeDetector' in window ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
  if (!det && !window.jsQR) await new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'; s.onload = ok; s.onerror = no; document.head.append(s);
  });
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  (async function tick() {
    if (!on) return;
    try {
      let t = null;
      if (det) t = (await det.detect(video))[0]?.rawValue;
      else if (video.videoWidth) {
        c.width = video.videoWidth; c.height = video.videoHeight; x.drawImage(video, 0, 0);
        t = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data;
      }
      if (t) { if (cb(t) !== false) return; return setTimeout(tick, 1500); }  // false = kode salah, lanjut memindai
    } catch {}
    setTimeout(tick, 250);
  })();
}

export function stop() { on = false; stream?.getTracks().forEach(t => t.stop()); stream = null; }
