// Import z Apple Zdraví (Apple Watch / iPhone): kroky, spánek, klidový tep, HRV a tréninky s trasou.
// Uživatel v aplikaci Zdraví vytvoří export (export.zip) a tady ho vybere. Soubor se čte postupně
// (stream), takže zvládne i stovky MB. Nic se nikam neodesílá.
import { update, day, dateKey, uid } from './store.js';
import { setWeight, stampTargets, workoutKcal } from './calc.js';

const ACTIVITY = {
  Running: 'run', Walking: 'walk', Hiking: 'walk', Cycling: 'bike', HandCycling: 'bike',
  TraditionalStrengthTraining: 'strength', FunctionalStrengthTraining: 'strength', CoreTraining: 'strength',
  HighIntensityIntervalTraining: 'strength', CrossTraining: 'strength',
};
const LABELS = {
  Swimming: 'Plavání', Yoga: 'Jóga', Elliptical: 'Eliptický trenažér', Rowing: 'Veslování', Soccer: 'Fotbal',
  Tennis: 'Tenis', Basketball: 'Basketbal', Volleyball: 'Volejbal', Hockey: 'Hokej', Dance: 'Tanec', CardioDance: 'Tanec',
  SocialDance: 'Tanec', Pilates: 'Pilates', Climbing: 'Lezení', CrossCountrySkiing: 'Běžky', DownhillSkiing: 'Lyžování',
  Snowboarding: 'Snowboard', SkatingSports: 'Bruslení', StairClimbing: 'Schody', Stairs: 'Schody', MixedCardio: 'Kardio',
  Cooldown: 'Protažení', Flexibility: 'Strečink', MindAndBody: 'Mysl a tělo', Boxing: 'Box', MartialArts: 'Bojové sporty',
  JumpRope: 'Švihadlo', Badminton: 'Badminton', TableTennis: 'Stolní tenis', Squash: 'Squash', Golf: 'Golf',
  PaddleSports: 'Pádlování', SurfingSports: 'Surfování', WaterFitness: 'Aquafitness', Other: 'Trénink',
};

const toTs = s => Date.parse(s.replace(' ', 'T').replace(/ ([+-]\d\d)(\d\d)$/, '$1:$2'));
export const attrs = line => { const o = {}; for (const m of line.matchAll(/(\w+)="([^"]*)"/g)) o[m[1]] = m[2]; return o; };
const toMeters = (v, unit) => { const x = parseFloat(v); if (!(x > 0)) return 0; return unit === 'km' ? x * 1000 : unit === 'mi' ? x * 1609.344 : unit === 'yd' ? x * 0.9144 : unit === 'm' ? x : unit === 'ft' ? x * 0.3048 : 0; };
const toKcal = (v, unit) => { const x = parseFloat(v); if (!(x > 0)) return 0; return unit === 'kJ' ? x / 4.184 : unit === 'Cal' || unit === 'kcal' ? x : 0; };

// ---------- ZIP (jen čtení, bez knihoven) ----------
export async function zipEntries(file) {
  const tailLen = Math.min(file.size, 65557 + 20);
  const tail = new DataView(await file.slice(file.size - tailLen).arrayBuffer());
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip');
  let count = tail.getUint16(eocd + 10, true), cdSize = tail.getUint32(eocd + 12, true), cdOff = tail.getUint32(eocd + 16, true);
  if (cdOff === 0xFFFFFFFF || count === 0xFFFF) { // ZIP64
    const loc = eocd - 20;
    if (loc < 0 || tail.getUint32(loc, true) !== 0x07064b50) throw new Error('zip64');
    const z64Off = Number(tail.getBigUint64(loc + 8, true));
    const z = new DataView(await file.slice(z64Off, z64Off + 56).arrayBuffer());
    count = Number(z.getBigUint64(32, true)); cdSize = Number(z.getBigUint64(40, true)); cdOff = Number(z.getBigUint64(48, true));
  }
  const cd = new DataView(await file.slice(cdOff, cdOff + cdSize).arrayBuffer());
  const dec = new TextDecoder(), out = [];
  for (let p = 0, n = 0; n < count && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true);
    let comp = cd.getUint32(p + 20, true), size = cd.getUint32(p + 24, true), off = cd.getUint32(p + 42, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    for (let x = p + 46 + nl; x < p + 46 + nl + xl;) { // ZIP64 extra
      const id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true);
      if (id === 1) {
        let q = x + 4;
        if (size === 0xFFFFFFFF) { size = Number(cd.getBigUint64(q, true)); q += 8; }
        if (comp === 0xFFFFFFFF) { comp = Number(cd.getBigUint64(q, true)); q += 8; }
        if (off === 0xFFFFFFFF) { off = Number(cd.getBigUint64(q, true)); }
      }
      x += 4 + len;
    }
    out.push({ name, method, comp, size, off });
    p += 46 + nl + xl + cl;
  }
  return out;
}

export async function entryStream(file, e, onBytes) {
  const h = new DataView(await file.slice(e.off, e.off + 30).arrayBuffer());
  const start = e.off + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  let s = file.slice(start, start + e.comp).stream();
  if (onBytes) s = s.pipeThrough(new TransformStream({ transform(c, ctl) { onBytes(c.byteLength); ctl.enqueue(c); } }));
  if (e.method === 8) s = s.pipeThrough(new DecompressionStream('deflate-raw'));
  else if (e.method !== 0) throw new Error('method');
  return s;
}

async function forEachLine(stream, fn) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parts = (rest + value).split('\n');
    rest = parts.pop();
    for (const l of parts) fn(l);
  }
  if (rest) fn(rest);
}

const readText = async stream => { let t = ''; await forEachLine(stream, l => { t += l + '\n'; }); return t; };

// ---------- GPX trasy ----------
function parseGpx(text) {
  const pts = [];
  for (const m of text.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
    const a = attrs(m[1]); const ele = /<ele>([^<]+)<\/ele>/.exec(m[2]);
    const lat = parseFloat(a.lat), lon = parseFloat(a.lon);
    if (isFinite(lat) && isFinite(lon)) pts.push([lat, lon, ele ? parseFloat(ele[1]) : null]);
  }
  return pts;
}
function hav(a, b) {
  const R = 6371000, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function routeStats(pts) {
  let dist = 0, gain = 0, lastEle = null;
  for (let i = 1; i < pts.length; i++) dist += hav(pts[i - 1], pts[i]);
  for (const p of pts) if (p[2] != null) { if (lastEle == null) lastEle = p[2]; else if (Math.abs(p[2] - lastEle) >= 3) { if (p[2] > lastEle) gain += p[2] - lastEle; lastEle = p[2]; } }
  const step = Math.max(1, Math.ceil(pts.length / 400));
  const route = pts.filter((_, i) => i % step === 0 || i === pts.length - 1).map(p => [+p[0].toFixed(5), +p[1].toFixed(5)]);
  return { dist, gain, route };
}

/**
 * Přečte export z Apple Zdraví (export.zip nebo export.xml) za posledních `days` dní.
 * onProgress(0..1, text)
 */
export async function readHealthExport(file, { days = 60, onProgress = () => {} } = {}) {
  const cutoffTs = Date.now() - days * 86400000;
  const cutoff = dateKey(new Date(cutoffTs));
  const steps = new Map(), sleep = new Map(), rhr = new Map(), hrv = new Map(), energy = new Map(), mass = new Map(), workouts = [];
  let cur = null, bytes = 0;

  const add = (map, key, src, v) => { let m = map.get(key); if (!m) map.set(key, m = new Map()); m.set(src, (m.get(src) || 0) + v); };
  const onLine = line => {
    if (cur) {
      if (line.includes('<WorkoutStatistics ')) {
        const a = attrs(line), t = a.type || '';
        if (/Distance/.test(t)) cur.distance = Math.max(cur.distance, toMeters(a.sum, a.unit));
        else if (t.endsWith('ActiveEnergyBurned')) cur.kcal = Math.max(cur.kcal, toKcal(a.sum, a.unit));
        else if (t.endsWith('IdentifierHeartRate')) { cur.avgHr = Math.round(+a.average || 0); cur.maxHr = Math.round(+a.maximum || 0); }
        else if (t.endsWith('StepCount')) cur.steps = Math.round(+a.sum || 0);
      } else if (line.includes('<MetadataEntry key="HKElevationAscended"')) {
        const v = /value="([\d.]+) ?(cm|m|ft)?"/.exec(line);
        if (v) cur.elev = v[2] === 'cm' ? +v[1] / 100 : v[2] === 'ft' ? +v[1] * 0.3048 : +v[1];
      } else if (line.includes('<FileReference ')) {
        cur.routeFile = attrs(line).path || null;
      } else if (line.includes('</Workout>')) { workouts.push(cur); cur = null; }
      return;
    }
    const r = line.indexOf('<Record type="HK');
    if (r >= 0) {
      const sd = line.indexOf('startDate="');
      if (sd < 0 || line.substr(sd + 11, 10) < cutoff) return;
      if (line.includes('"HKQuantityTypeIdentifierStepCount"')) {
        const a = attrs(line); add(steps, dateKey(new Date(toTs(a.startDate))), a.sourceName || '?', +a.value || 0);
      } else if (line.includes('"HKQuantityTypeIdentifierActiveEnergyBurned"')) {
        const a = attrs(line); add(energy, dateKey(new Date(toTs(a.startDate))), a.sourceName || '?', toKcal(a.value, a.unit));
      } else if (line.includes('"HKQuantityTypeIdentifierBodyMass"')) {
        const a = attrs(line), ts = toTs(a.startDate), k = dateKey(new Date(ts)), kg = +a.value * (a.unit === 'lb' ? 0.45359237 : 1);
        if (kg >= 30 && kg <= 250 && !(mass.get(k)?.ts < ts)) mass.set(k, { ts, kg: +kg.toFixed(1) }); // první vážení dne
      } else if (line.includes('"HKCategoryTypeIdentifierSleepAnalysis"')) {
        const a = attrs(line);
        if (!/Asleep/.test(a.value || '')) return;
        const s = toTs(a.startDate), e = toTs(a.endDate);
        if (!(e > s)) return;
        const key = dateKey(new Date(e + 6 * 3600000)), src = a.sourceName || '?';
        let n = sleep.get(key); if (!n) sleep.set(key, n = new Map());
        const v = n.get(src) || { min: 0, start: s, end: e };
        v.min += (e - s) / 60000; v.start = Math.min(v.start, s); v.end = Math.max(v.end, e);
        n.set(src, v);
      } else if (line.includes('"HKQuantityTypeIdentifierRestingHeartRate"')) {
        const a = attrs(line); const k = dateKey(new Date(toTs(a.startDate))); const l = rhr.get(k) || [];
        l.push(+a.value); rhr.set(k, l);
      } else if (line.includes('"HKQuantityTypeIdentifierHeartRateVariabilitySDNN"')) {
        const a = attrs(line); const k = dateKey(new Date(toTs(a.startDate))); const l = hrv.get(k) || [];
        l.push(+a.value); hrv.set(k, l);
      }
      return;
    }
    if (line.includes('<Workout ')) {
      const a = attrs(line);
      const start = toTs(a.startDate || ''), end = toTs(a.endDate || '');
      if (!(start >= cutoffTs) || !(end > start)) { if (!line.trimEnd().endsWith('/>')) cur = { skip: true, distance: 0, kcal: 0 }; return; }
      const act = (a.workoutActivityType || '').replace('HKWorkoutActivityType', '');
      const durMin = a.durationUnit === 'min' ? +a.duration : a.durationUnit === 's' ? +a.duration / 60 : a.durationUnit === 'hr' ? +a.duration * 60 : (end - start) / 60000;
      cur = {
        act, start, end, duration: Math.round((durMin > 0 ? durMin : (end - start) / 60000) * 60000),
        distance: toMeters(a.totalDistance, a.totalDistanceUnit), kcal: toKcal(a.totalEnergyBurned, a.totalEnergyBurnedUnit),
        avgHr: 0, maxHr: 0, elev: 0, steps: 0, routeFile: null, source: a.sourceName || '',
      };
      if (line.trimEnd().endsWith('/>')) { workouts.push(cur); cur = null; }
    }
  };

  const isZip = /\.zip$/i.test(file.name) || file.type.includes('zip');
  let entries = null;
  if (isZip) {
    onProgress(0, 'Otevírám archiv…');
    entries = await zipEntries(file);
    const xml = entries.find(e => /(^|\/)export\.xml$/.test(e.name));
    if (!xml) throw new Error('noexport');
    const total = xml.comp || 1;
    await forEachLine(await entryStream(file, xml, b => { bytes += b; onProgress(Math.min(0.95, bytes / total * 0.95), 'Čtu data ze Zdraví…'); }), onLine);
  } else {
    const total = file.size || 1;
    const s = file.stream().pipeThrough(new TransformStream({ transform(c, ctl) { bytes += c.byteLength; onProgress(Math.min(0.95, bytes / total * 0.95), 'Čtu data ze Zdraví…'); ctl.enqueue(c); } }));
    await forEachLine(s, onLine);
  }

  // tréninky + trasy z GPX souborů v archivu
  const ws = workouts.filter(w => !w.skip);
  if (entries) {
    let i = 0;
    for (const w of ws) {
      if (!w.routeFile) continue;
      const base = w.routeFile.split('/').pop();
      const e = entries.find(x => x.name.endsWith('/' + base) || x.name === base);
      if (!e) continue;
      onProgress(0.95 + 0.05 * (++i / ws.length), 'Načítám trasy…');
      try {
        const pts = parseGpx(await readText(await entryStream(file, e)));
        if (pts.length > 1) { const st = routeStats(pts); w.route = st.route; if (!w.distance) w.distance = st.dist; if (!w.elev) w.elev = st.gain; }
      } catch { /* trasa se nepovedla – trénink se uloží bez ní */ }
    }
  }

  const maxBySource = m => Math.max(...m.values());
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
  return {
    steps: [...steps].map(([k, m]) => [k, Math.round(maxBySource(m))]),
    energy: [...energy].map(([k, m]) => [k, Math.round(maxBySource(m))]),
    weights: [...mass].map(([k, v]) => [k, v.kg]).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    sleep: [...sleep].map(([k, m]) => { const best = [...m.values()].sort((a, b) => b.min - a.min)[0]; return [k, best]; }),
    rhr: [...rhr].map(([k, l]) => [k, Math.round(avg(l))]),
    hrv: [...hrv].map(([k, l]) => [k, Math.round(avg(l))]),
    workouts: ws,
  };
}

const hm = ts => { const d = new Date(ts); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Přidá načtené tréninky; ty, které už v aplikaci jsou (stejný začátek), přeskočí. */
export function addWorkouts(s, list, maxHr, src) {
  const sum = { workouts: 0, skipped: 0 };
  for (const w of list) {
    if (s.workouts.some(x => Math.abs(x.start - w.start) < 120000)) { sum.skipped++; continue; }
    const type = ACTIVITY[w.act] || 'other';
    const rpe = w.avgHr ? Math.min(9, Math.max(2, Math.round((w.avgHr / maxHr - 0.5) * 20))) : 5;
    s.workouts.push({
      id: uid(), type, label: type === 'other' ? (LABELS[w.act] || w.act.replace(/([a-z])([A-Z])/g, '$1 $2')) : undefined,
      start: w.start, end: w.end, duration: w.duration, distance: Math.round(w.distance), elev: Math.round(w.elev),
      steps: w.steps, kcal: Math.round(w.kcal) || workoutKcal(type, w.distance, w.duration), avgHr: w.avgHr || null, maxHr: w.maxHr || null, hr: [],
      rpe, note: '', laps: [], route: w.route || [], src,
    });
    sum.workouts++;
  }
  s.workouts.sort((a, b) => b.start - a.start);
  return sum;
}

/** Uloží načtená data do aplikace. Vrací souhrn. */
export function applyHealthData(data, maxHr = 190) {
  const sum = { days: 0, nights: 0, workouts: 0, skipped: 0, weights: 0 };
  update(s => {
    for (const [k, v] of data.steps) { const d = day(k); if (v > (d.steps || 0)) d.steps = v; sum.days++; }
    for (const [k, v] of data.energy || []) if (v > 0) { const d = day(k); d.activeKcal = Math.max(d.activeKcal || 0, v); }
    for (const [k, kg] of data.weights || []) { setWeight(s, k, kg); sum.weights++; }
    const vit = new Map();
    for (const [k, v] of data.rhr) vit.set(k, { ...(vit.get(k) || {}), rhr: v });
    for (const [k, v] of data.hrv) vit.set(k, { ...(vit.get(k) || {}), hrv: v });
    for (const [k, v] of data.sleep) {
      if (v.min < 60) continue;
      const c = s.checkins[k] || { quality: 3, soreness: 2, energy: 3, auto: true };
      Object.assign(c, { sleepMin: Math.round(v.min), bed: hm(v.start), wake: hm(v.end), src: 'health' });
      s.checkins[k] = c; sum.nights++;
    }
    for (const [k, v] of vit) {
      const c = s.checkins[k]; if (!c) continue;
      if (v.rhr > 25 && v.rhr < 130) c.rhr = v.rhr;
      if (v.hrv > 5 && v.hrv < 250) c.hrv = v.hrv;
    }
    Object.assign(sum, addWorkouts(s, data.workouts, maxHr, 'health'));
    if (sum.weights) stampTargets();
    s.health = { lastImport: Date.now() };
  });
  return sum;
}
