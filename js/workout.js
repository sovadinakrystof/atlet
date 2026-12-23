// Probíhající trénink: čas, GPS trasa, vzdálenost, převýšení, kroky, tep, úseky.
import { update, uid } from './store.js';
import { TYPES, workoutKcal } from './calc.js';
import { GeoTracker, haversine, keepAwake } from './sensors.js';

const KEY = 'atlet:active';
let active = null;
let geo = null;
let hrNow = 0;
const subs = new Set();

export const getActive = () => active;
export const currentHr = () => hrNow;
export function onWorkout(fn) { subs.add(fn); return () => subs.delete(fn); }
const emit = (what, data) => subs.forEach(fn => fn(what, data));

export const elapsed = () => !active ? 0 : active.elapsed + (active.paused ? 0 : Date.now() - active.resumedAt);
export const liveKcal = () => active ? workoutKcal(active.type, active.distance, elapsed()) : 0;

function persist() {
  try {
    if (active) localStorage.setItem(KEY, JSON.stringify({ ...active, elapsed: elapsed(), resumedAt: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch { /* plné úložiště */ }
}
setInterval(() => { if (active) persist(); }, 5000);
document.addEventListener('visibilitychange', () => { if (active) { persist(); if (document.visibilityState === 'visible') keepAwake(true); } });

/** Obnoví trénink po zavření aplikace (jako pozastavený). */
export function restore() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    if (!a) return false;
    active = { ...a, paused: true, breakNext: true, resumedAt: Date.now(), gps: 'wait', lastAlt: null };
    return true;
  } catch { return false; }
}

function startGeo() {
  if (!TYPES[active.type].gps || geo) return;
  geo = new GeoTracker(onFix, err => emit('gpserror', err));
  geo.start();
}
function stopGeo() { if (geo) { geo.stop(); geo = null; } }

export function start(type) {
  active = {
    id: uid(), type, start: Date.now(), elapsed: 0, resumedAt: Date.now(), paused: false,
    route: [], breakNext: false, distance: 0, elev: 0, lastAlt: null, steps: 0,
    hrSum: 0, hrN: 0, hrMax: 0, hr: [], laps: [], gps: TYPES[type].gps ? 'wait' : 'off', acc: null, lastFix: null,
  };
  startGeo(); keepAwake(true); persist(); emit('start');
}

export function pause() {
  if (!active || active.paused) return;
  active.elapsed = elapsed(); active.paused = true; active.breakNext = true; persist(); emit('pause');
}
export function resume() {
  if (!active || !active.paused) return;
  active.resumedAt = Date.now(); active.paused = false; startGeo(); keepAwake(true); persist(); emit('resume');
}

export function lap() {
  if (!active) return null;
  const prev = active.laps[active.laps.length - 1] || { elapsed: 0, distance: 0 };
  const l = { elapsed: elapsed(), distance: active.distance };
  active.laps.push(l);
  emit('lap');
  return { n: active.laps.length, time: l.elapsed - prev.elapsed, distance: l.distance - prev.distance };
}

function onFix(f) {
  if (!active) return;
  active.acc = f.acc; active.gps = f.acc <= 30 ? 'ok' : 'weak'; active.lastFix = f;
  if (active.paused || f.acc > 30) return emit('fix');
  const last = active.route[active.route.length - 1];
  let brk = active.breakNext || !last;
  if (last && !active.breakNext) {
    const d = haversine({ lat: last[0], lon: last[1] }, f);
    const dt = (f.t - last[2]) / 1000;
    if (d < Math.max(3, f.acc * 0.5)) return emit('fix');                 // šum na místě
    if (dt > 0 && d / dt > TYPES[active.type].maxSpeed * 1.5) return emit('fix'); // skok GPS
    active.distance += d;
  }
  if (f.alt != null) {
    if (active.lastAlt == null) active.lastAlt = f.alt;
    else { const da = f.alt - active.lastAlt; if (Math.abs(da) >= 3) { if (da > 0) active.elev += da; active.lastAlt = f.alt; } }
  }
  active.route.push([+f.lat.toFixed(6), +f.lon.toFixed(6), f.t, brk ? 1 : 0]);
  active.breakNext = false;
  emit('fix');
}

export function addSteps(n) { if (active && !active.paused) active.steps += n; }
export function addHr(bpm) {
  hrNow = bpm;
  if (!active || active.paused || !bpm) return;
  active.hrSum += bpm; active.hrN++; active.hrMax = Math.max(active.hrMax, bpm);
  const t = elapsed();
  if (!active.hr.length || t - active.hr[active.hr.length - 1][0] >= 10000) active.hr.push([t, bpm]);
}

/** Aktuální tempo z posledních ~30 s (s/km). */
export function currentPace() {
  if (!active || active.paused) return NaN;
  const r = active.route; if (r.length < 2) return NaN;
  const last = r[r.length - 1];
  if (Date.now() - last[2] > 15000) return NaN;
  let dist = 0, i = r.length - 1;
  while (i > 0 && last[2] - r[i - 1][2] <= 30000 && !r[i][3]) { dist += haversine({ lat: r[i - 1][0], lon: r[i - 1][1] }, { lat: r[i][0], lon: r[i][1] }); i--; }
  const dt = (last[2] - r[i][2]) / 1000;
  return dist > 15 && dt > 0 ? dt / dist * 1000 : NaN;
}

function downsample(route, max) {
  if (route.length <= max) return route;
  const k = Math.ceil(route.length / max);
  return route.filter((p, i) => p[3] || i % k === 0 || i === route.length - 1);
}

export function finish({ rpe = 5, note = '' } = {}) {
  if (!active) return null;
  const a = active, dur = elapsed();
  const w = {
    id: a.id, type: a.type, start: a.start, end: Date.now(), duration: dur,
    distance: Math.round(a.distance), elev: Math.round(a.elev), steps: a.steps,
    kcal: workoutKcal(a.type, a.distance, dur),
    avgHr: a.hrN ? Math.round(a.hrSum / a.hrN) : null, maxHr: a.hrMax || null, hr: a.hr,
    rpe, note, laps: a.laps,
    route: downsample(a.route, 1500).map(p => p[3] ? [p[0], p[1], 1] : [p[0], p[1]]),
  };
  update(s => { s.workouts.unshift(w); });
  stopGeo(); active = null; persist(); keepAwake(false); emit('end', w);
  return w;
}

export function discard() {
  stopGeo(); active = null; persist(); keepAwake(false); emit('end', null);
}
