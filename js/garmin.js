// Tréninky ze souborů Garmin (a jiných hodinek): FIT, TCX, GPX nebo ZIP z „Exportovat originál“.
// Soubor se čte přímo v telefonu, nic se nikam neodesílá.
import { zipEntries, entryStream, attrs, routeStats } from './health.js';

const FIT_EPOCH = 631065600;           // FIT počítá sekundy od 31. 12. 1989
const SEMI = 180 / 2 ** 31;            // souřadnice ve FIT → stupně
const SPORT = { 1: 'Running', 2: 'Cycling', 5: 'Swimming', 6: 'Basketball', 7: 'Soccer', 8: 'Tennis', 11: 'Walking', 12: 'CrossCountrySkiing',
  13: 'DownhillSkiing', 14: 'Snowboarding', 15: 'Rowing', 16: 'Hiking', 17: 'Hiking', 19: 'PaddleSports', 21: 'Cycling', 25: 'Golf', 30: 'SkatingSports',
  31: 'Climbing', 33: 'SkatingSports', 37: 'PaddleSports', 38: 'SurfingSports', 41: 'PaddleSports', 47: 'Boxing', 62: 'HighIntensityIntervalTraining' };
const SUB = { 14: 'Rowing', 15: 'Elliptical', 16: 'StairClimbing', 20: 'TraditionalStrengthTraining', 26: 'MixedCardio', 43: 'Yoga', 44: 'Pilates', 70: 'HighIntensityIntervalTraining' };
const TEXT_SPORT = [[/run|běh/i, 'Running'], [/bik|cycl|ride|kolo/i, 'Cycling'], [/hik/i, 'Hiking'], [/walk|chůze/i, 'Walking'], [/swim/i, 'Swimming'], [/strength/i, 'TraditionalStrengthTraining'], [/yoga/i, 'Yoga'], [/row/i, 'Rowing']];
const fromText = t => TEXT_SPORT.find(([r]) => r.test(t || ''))?.[1] || 'Other';

// ---------- FIT (binární formát hodinek) ----------
const READ = { // základní typ → [velikost, čtení, neplatná hodnota]
  0: [1, (v, o) => v.getUint8(o), 0xFF], 1: [1, (v, o) => v.getInt8(o), 0x7F], 2: [1, (v, o) => v.getUint8(o), 0xFF],
  3: [2, (v, o, l) => v.getInt16(o, l), 0x7FFF], 4: [2, (v, o, l) => v.getUint16(o, l), 0xFFFF],
  5: [4, (v, o, l) => v.getInt32(o, l), 0x7FFFFFFF], 6: [4, (v, o, l) => v.getUint32(o, l), 0xFFFFFFFF],
  8: [4, (v, o, l) => v.getFloat32(o, l), NaN], 10: [1, (v, o) => v.getUint8(o), 0], 11: [2, (v, o, l) => v.getUint16(o, l), 0], 12: [4, (v, o, l) => v.getUint32(o, l), 0],
};
const WANTED = new Set([18, 20]); // 18 = souhrn aktivity, 20 = záznam po sekundách

export function parseFit(buf) {
  const v = new DataView(buf), out = { 18: [], 20: [] };
  if (buf.byteLength < 14 || v.getUint32(8, true) !== 0x5449462E) throw new Error('fit');
  let p = v.getUint8(0), lastTs = 0;
  const end = Math.min(buf.byteLength, p + v.getUint32(4, true)), defs = {};
  while (p < end) {
    const h = v.getUint8(p++), compressed = h & 0x80, id = compressed ? (h >> 5) & 3 : h & 15;
    if (!compressed && h & 0x40) { // definice zprávy
      const le = v.getUint8(p + 1) === 0, msg = v.getUint16(p + 2, le), n = v.getUint8(p + 4), fields = [];
      p += 5;
      let size = 0;
      for (let i = 0; i < n; i++, p += 3) { const len = v.getUint8(p + 1); fields.push([v.getUint8(p), len, v.getUint8(p + 2) & 0x1F, size]); size += len; }
      if (h & 0x20) { const dn = v.getUint8(p++); for (let i = 0; i < dn; i++, p += 3) size += v.getUint8(p + 1); }
      defs[id] = { msg, le, fields, size };
      continue;
    }
    const d = defs[id]; if (!d) throw new Error('fit');
    if (p + d.size > buf.byteLength) break; // useknutý soubor – použije se, co je celé
    const m = {};
    for (const [num, len, type, off] of d.fields) {
      if (num !== 253 && !WANTED.has(d.msg)) continue;
      const r = READ[type]; if (!r || len < r[0]) continue;
      const x = r[1](v, p + off, d.le); if (x !== r[2] && !Number.isNaN(x)) m[num] = x;
    }
    if (m[253]) lastTs = m[253];
    else if (compressed) { lastTs += ((h & 31) - (lastTs & 31) + 32) & 31; m[253] = lastTs; }
    if (WANTED.has(d.msg)) out[d.msg].push(m);
    p += d.size;
  }
  return out;
}

function fitWorkouts(buf) {
  const { 18: sessions, 20: recs } = parseFit(buf);
  return sessions.filter(s => s[2] && (s[8] || s[7])).map(s => {
    const start = s[2], elapsed = (s[7] || s[8]) / 1000, stop = start + elapsed;
    const mine = recs.filter(r => r[253] >= start - 1 && r[253] <= stop + 1);
    const alt = r => { const a = r[78] ?? r[2]; return a == null ? null : a / 5 - 500; };
    const st = routeStats(mine.filter(r => r[0] != null && r[1] != null).map(r => [r[0] * SEMI, r[1] * SEMI, alt(r)]));
    const act = SUB[s[6]] || SPORT[s[5]] || 'Other';
    const t0 = (start + FIT_EPOCH) * 1000;
    return { act, start: t0, end: t0 + elapsed * 1000, duration: Math.round(s[8] || s[7]), distance: s[9] ? s[9] / 100 : st.dist, kcal: s[11] || 0,
      avgHr: s[16] || 0, maxHr: s[17] || 0, elev: s[22] ?? st.gain, steps: /Running|Walking|Hiking/.test(act) ? (s[10] || 0) * 2 : 0, route: st.route };
  });
}

// ---------- TCX a GPX ----------
const tag = (x, t) => { const m = new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>\\s*([^<]*)`).exec(x); return m ? m[1].trim() : ''; };
const nums = (x, t) => [...x.matchAll(new RegExp(`<(?:\\w+:)?${t}\\b[^>]*>\\s*([\\d.]+)`, 'g'))].map(m => +m[1]);
const mean = l => (l.length ? Math.round(l.reduce((a, b) => a + b, 0) / l.length) : 0);
const top = l => l.reduce((a, b) => Math.max(a, b), 0);

export function tcxWorkouts(text) {
  return [...text.matchAll(/<Activity\b([^>]*)>([\s\S]*?)<\/Activity>/g)].map(([, a, body]) => {
    const laps = [...body.matchAll(/<Lap\b([^>]*)>([\s\S]*?)<\/Lap>/g)].map(m => ({ start: Date.parse(attrs(m[1]).StartTime), x: m[2].split('<Track>')[0] + ' ' + (m[2].split('</Track>').pop() || ''), full: m[2] }));
    if (!laps.length || !laps[0].start) return null;
    const pts = [], hrs = [];
    for (const m of body.matchAll(/<Trackpoint>([\s\S]*?)<\/Trackpoint>/g)) {
      const lat = parseFloat(tag(m[1], 'LatitudeDegrees')), lon = parseFloat(tag(m[1], 'LongitudeDegrees')), ele = parseFloat(tag(m[1], 'AltitudeMeters'));
      if (isFinite(lat) && isFinite(lon)) pts.push([lat, lon, isFinite(ele) ? ele : null]);
      const h = /<HeartRateBpm[^>]*>\s*<Value>(\d+)/.exec(m[1]); if (h) hrs.push(+h[1]);
    }
    const st = routeStats(pts), sum = t => laps.reduce((s, l) => s + (parseFloat(tag(l.x, t)) || 0), 0);
    const secs = sum('TotalTimeSeconds'), last = [...body.matchAll(/<Time>([^<]+)/g)].pop();
    const end = last ? Date.parse(last[1]) : laps[0].start + secs * 1000;
    return { act: fromText(attrs(a).Sport), start: laps[0].start, end, duration: Math.round(secs * 1000), distance: sum('DistanceMeters') || st.dist, kcal: sum('Calories'),
      avgHr: mean(hrs), maxHr: top(hrs), elev: st.gain, steps: 0, route: st.route };
  }).filter(w => w && w.duration > 0);
}

export function gpxWorkouts(text) {
  return [...text.matchAll(/<trk>([\s\S]*?)<\/trk>/g)].map(([, trk]) => {
    const pts = [], times = [];
    for (const m of trk.matchAll(/<trkpt\b([^>]*)>([\s\S]*?)<\/trkpt>/g)) {
      const a = attrs(m[1]), ele = parseFloat(tag(m[2], 'ele')), t = Date.parse(tag(m[2], 'time'));
      pts.push([+a.lat, +a.lon, isFinite(ele) ? ele : null]); if (t) times.push(t);
    }
    if (times.length < 2) return null; // jen naplánovaná trasa, ne trénink
    let moving = 0; for (let i = 1; i < times.length; i++) { const d = times[i] - times[i - 1]; if (d > 0 && d < 60000) moving += d; }
    const st = routeStats(pts), hrs = nums(trk, 'hr');
    return { act: fromText(tag(trk, 'type') || tag(trk, 'name')), start: times[0], end: times[times.length - 1], duration: moving || times[times.length - 1] - times[0],
      distance: st.dist, kcal: 0, avgHr: mean(hrs), maxHr: top(hrs), elev: st.gain, steps: 0, route: st.route };
  }).filter(Boolean);
}

async function one(name, blob) {
  if (/\.fit$/i.test(name)) return fitWorkouts(await blob.arrayBuffer());
  if (/\.tcx$/i.test(name)) return tcxWorkouts(await blob.text());
  if (/\.gpx$/i.test(name)) return gpxWorkouts(await blob.text());
  return null;
}

/** Přečte vybrané soubory a vrátí tréninky; `bad` je počet souborů, které se přečíst nepodařilo. */
export async function readActivityFiles(files, onProgress = () => {}) {
  const workouts = []; let bad = 0, done = 0;
  for (const f of files) {
    try {
      if (/\.zip$/i.test(f.name)) {
        const list = (await zipEntries(f)).filter(e => /\.(fit|tcx|gpx)$/i.test(e.name));
        if (!list.length) bad++;
        for (const e of list) {
          try { workouts.push(...await one(e.name, await new Response(await entryStream(f, e)).blob())); } catch { bad++; }
          onProgress(++done);
        }
      } else { const w = await one(f.name, f); if (w) workouts.push(...w); else bad++; onProgress(++done); }
    } catch (e) { console.warn(e); bad++; }
  }
  return { workouts, bad };
}
