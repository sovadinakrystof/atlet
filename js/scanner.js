// Čtení čárových kódů (EAN/UPC) z kamery nebo z fotky.
// Chrome na Androidu má čtečku vestavěnou; Safari (iPhone) a ostatní použijí knihovnu ZXing (WebAssembly).
const PONYFILL = 'https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/es/ponyfill.js/+esm';
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
let detectorP = null;

export function getDetector() {
  if (!detectorP) detectorP = (async () => {
    if ('BarcodeDetector' in window) {
      try {
        const ok = (await window.BarcodeDetector.getSupportedFormats()).filter(f => FORMATS.includes(f));
        if (ok.length) return new window.BarcodeDetector({ formats: ok });
      } catch { /* použij knihovnu */ }
    }
    const mod = await import(PONYFILL);
    return new mod.BarcodeDetector({ formats: FORMATS });
  })().catch(e => { detectorP = null; throw e; });
  return detectorP;
}

/** Kontrolní číslice EAN-8/12/13 – vyřadí chybně přečtené kódy. */
export function validEan(code) {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return false;
  const d = code.split('').map(Number), check = d.pop();
  const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

async function detectCode(source) {
  const det = await getDetector();
  const res = await det.detect(source);
  return res.map(r => r.rawValue).find(validEan) || null;
}

/** Spustí kameru a čte kódy, dokud jeden nepřečte dvakrát po sobě. */
export async function startLiveScan(video, onCode) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  video.srcObject = stream;
  video.setAttribute('playsinline', ''); video.muted = true;
  await video.play().catch(() => {});
  await getDetector();
  let running = true, last = null, timer = null;
  const loop = async () => {
    if (!running) return;
    try {
      if (video.readyState >= 2) {
        const code = await detectCode(video);
        if (code && code === last) { stop(); onCode(code); return; }
        last = code;
      }
    } catch { /* další snímek */ }
    timer = setTimeout(loop, 160);
  };
  const stop = () => { running = false; clearTimeout(timer); stream.getTracks().forEach(t => t.stop()); video.srcObject = null; };
  loop();
  return stop;
}

/** Přečte kód z vyfocené fotky (zmenšené kvůli rychlosti). */
export async function scanImageFile(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, err) => { const i = new Image(); i.onload = () => ok(i); i.onerror = err; i.src = url; });
    for (const max of [1600, 1000, 2400]) {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const code = await detectCode(c);
      if (code) return code;
      if (k === 1) break;
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}
