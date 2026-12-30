// Výpočty: kalorie, makra, připravenost, zátěž, statistiky a formátování.
import { getState, dateKey, parseKey, addDays, peekDay } from './store.js';

export const MEALS = [
  { key: 'breakfast', label: 'Snídaně', icon: 'food', color: 'orange', share: 0.25 },
  { key: 'lunch', label: 'Oběd', icon: 'food', color: 'teal', share: 0.35 },
  { key: 'snack', label: 'Svačina', icon: 'bolt', color: 'violet', share: 0.10 },
  { key: 'dinner', label: 'Večeře', icon: 'moon', color: 'blue', share: 0.30 },
];

export const TYPES = {
  run: { label: 'Běh', icon: 'run', gps: true, maxSpeed: 8, color: 'accent' },
  walk: { label: 'Chůze', icon: 'steps', gps: true, maxSpeed: 4, color: 'blue' },
  bike: { label: 'Kolo', icon: 'bike', gps: true, maxSpeed: 25, color: 'orange' },
  strength: { label: 'Posilování', icon: 'dumbbell', gps: false, color: 'violet' },
  other: { label: 'Jiný sport', icon: 'bolt', gps: false, color: 'teal', hidden: true },
};
/** Typ tréninku včetně vlastního názvu (např. Plavání z Apple Watch). */
export const typeOf = w => { const t = TYPES[w.type] || TYPES.other; return w.label ? { ...t, label: w.label } : t; };

export const SPORTS = ['Běh', 'Cyklistika', 'Triatlon', 'Posilování', 'Jiný sport'];
export const ZONES = ['Regenerace', 'Aerobní', 'Tempo', 'Práh', 'Maximum'];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- profil ----------
export function profile() {
  return getState().profile || { name: 'Sportovec', sex: 'm', age: 30, height: 175, weight: 72, sport: 'Běh', city: '' };
}
export const initials = name => (name || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();
export const firstName = name => (name || '').trim().split(/\s+/)[0] || 'sportovče';
export const strideM = () => (profile().height * 0.415) / 100;
export const maxHr = () => 220 - (profile().age || 30);

export function bmr(p = profile()) {
  return 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'f' ? -161 : 5);
}
export const autoKcal = () => dietPlan().kcal;

// ---------- cíl jídelníčku ----------
export const DIET_GOALS = [
  { key: 'lose', label: 'Zhubnout', icon: 'flame', protein: 2, fat: 0.8 },
  { key: 'maintain', label: 'Udržet váhu', icon: 'scale', protein: 1.6, fat: 1 },
  { key: 'gain', label: 'Nabrat svaly', icon: 'dumbbell', protein: 1.8, fat: 1 },
];
export const dietGoal = key => DIET_GOALS.find(g => g.key === key) || DIET_GOALS[1];
/** Násobek klidového výdeje podle množství pohybu (běžný den i tréninky). */
export const ACTIVITY = [
  { k: 1.2, label: 'Málo', sub: 'Sedavá práce, bez tréninku' },
  { k: 1.375, label: 'Lehce', sub: '1–2 tréninky týdně' },
  { k: 1.55, label: 'Středně', sub: '3–5 tréninků týdně' },
  { k: 1.725, label: 'Hodně', sub: '6 a více tréninků týdně' },
];
const r50 = v => Math.round(v / 50) * 50;
/**
 * Doporučené kalorie a živiny. Výdej: Mifflin–St Jeor × aktivita. Hubnutí: −20 %, nejvíc 500 kcal a nikdy
 * pod klidový výdej; nabírání: +10 %, nejvíc 300 kcal. Bílkoviny a tuky podle váhy, zbytek jsou sacharidy.
 * Bez zvoleného cíle (diet = null) platí původní výchozí hodnoty aplikace.
 */
export function dietPlan(diet = getState().settings.diet, p = profile()) {
  const rest = bmr(p), tdee = r50(rest * (diet?.activity || 1.55)), m = p.height / 100, bmi = p.weight / (m * m);
  const g = diet ? dietGoal(diet.goal) : { key: 'maintain', protein: 2, fat: 1 };
  const minor = p.age < 18, thin = bmi < 18.5, stop = g.key === 'lose' && (minor || thin);
  let kcal = tdee, note = '';
  if (g.key === 'lose' && !stop) kcal = Math.min(tdee, Math.max(r50(tdee - Math.min(500, tdee * 0.2)), Math.ceil(Math.max(rest, 1200) / 50) * 50));
  if (g.key === 'gain') kcal = r50(tdee + Math.min(300, tdee * 0.1));
  if (stop) note = minor ? 'Do 18 let ti kalorie neubírám, tělo ještě roste. Hubnutí prober s dětským lékařem.' : 'Tvoje váha je pod zdravým rozmezím (BMI pod 18,5), proto ti kalorie neubírám. Hubnutí prober s lékařem.';
  else if (g.key === 'lose' && kcal === tdee) note = 'Tvoje denní potřeba je nízká a míň jíst už není rozumné. Na hubnutí ti víc pomůže přidat pohyb.';
  else if (minor) note = 'Do 18 let je výpočet jen hrubý odhad, tělo ještě roste.';
  // při vyšší nadváze se nepočítá celá váha navíc, jinak by bílkoviny vyšly zbytečně vysoko
  const w = diet ? Math.min(p.weight, 27 * m * m + Math.max(0, p.weight - 27 * m * m) * 0.4) : p.weight;
  const protein = Math.min(Math.round(w * g.protein), Math.round(kcal * 0.4 / 4));
  const fat = Math.min(Math.round(diet ? Math.max(w * g.fat, kcal * 0.2 / 9) : w * g.fat), Math.round(kcal * 0.35 / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4)), diff = kcal - tdee;
  const why = stop || g.key === 'maintain' ? '' : g.key === 'lose' ? 'Víc bílkovin pomáhá při hubnutí udržet svaly.' : 'Mírný přebytek a bílkoviny podporují růst svalů, potřebuješ k tomu ale i silový trénink.';
  return { kcal, tdee, diff, weekly: diff * 7 / 7700, protein, carbs, fat, note, why };
}
/** Přepsal si uživatel kalorie nebo živiny ručně? */
export const hasManualTargets = () => { const s = getState().settings; return !!s.kcalGoal || Object.values(s.macros || {}).some(v => v != null); };

export const macroKcal = m => Math.round(m.protein * 4 + m.carbs * 4 + m.fat * 9);
/** Denní cíle z nastavení. Co uživatel nevyplní, dopočítá se (kcal z váhy a věku, sacharidy ze zbytku kalorií). */
export function buildTargets(kcalSet, set = {}) {
  const auto = dietPlan(), has = k => set[k] != null;
  const all = has('protein') && has('carbs') && has('fat');
  const kcal = kcalSet || (all ? macroKcal(set) : auto.kcal);
  // když je kalorií málo, ubere se nejdřív z automaticky zvolených tuků a bílkovin
  let protein = has('protein') ? set.protein : Math.min(auto.protein, Math.round(kcal * 0.4 / 4));
  let fat = has('fat') ? set.fat : Math.min(auto.fat, Math.round(kcal * 0.35 / 9));
  const carbs = has('carbs') ? set.carbs : Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  if (has('carbs') && !all) { // zbytek kalorií připadne na nevyplněnou živinu
    if (!has('fat')) fat = Math.max(0, Math.round((kcal - protein * 4 - carbs * 4) / 9));
    else if (!has('protein')) protein = Math.max(0, Math.round((kcal - fat * 9 - carbs * 4) / 4));
  }
  return { kcal, protein, carbs, fat };
}
export function currentTargets() { const s = getState().settings; return buildTargets(s.kcalGoal, s.macros); }
/** Cíle platné v daný den: minulé dny si pamatují, jaké cíle tehdy byly nastavené. */
export function targetsFor(key = dateKey()) {
  return (key < dateKey() && getState().days[key]?.targets) || currentTargets();
}
/** Uloží dnešní cíle ke dni, aby pozdější změna nepřepsala historii. */
export function stampTargets() { const k = dateKey(), d = getState().days[k]; if (d) d.targets = currentTargets(); }
export const kcalGoal = key => targetsFor(key).kcal;
export const macroGoals = key => targetsFor(key);

// ---------- tělesná váha ----------
/** Záznamy váhy od nejstaršího: [{ key, kg }]. */
export const weightLog = () => Object.entries(getState().weights || {}).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([key, kg]) => ({ key, kg }));
export const lastWeight = () => weightLog().pop() || null;
/** Zapíše váhu ke dni; nejnovější záznam se propíše i do profilu (počítají se z ní kalorie). */
export function setWeight(s, key, kg) {
  (s.weights ||= {})[key] = kg;
  if (s.profile && Object.keys(s.weights).every(k => k <= key)) s.profile.weight = kg;
}

// ---------- energie ----------
export const stepsKcal = steps => steps * profile().weight * 0.0005;

export function workoutKcal(type, distanceM, durationMs) {
  const w = profile().weight, h = durationMs / 3.6e6, km = distanceM / 1000;
  switch (type) {
    case 'run': return Math.round(km > 0.2 ? w * km * 1.0 : 9 * w * h);
    case 'walk': return Math.round(Math.max(w * km * 0.5, 3.5 * w * h));
    case 'bike': {
      const v = h > 0 ? km / h : 0;
      const met = km < 0.5 ? 7 : v < 16 ? 6 : v < 20 ? 8 : v < 25 ? 10 : 12;
      return Math.round(met * w * h);
    }
    default: return Math.round(5 * w * h);
  }
}

export const workoutsOn = key => getState().workouts.filter(w => dateKey(new Date(w.start)) === key);

export function dayTotals(key) {
  const d = peekDay(key);
  const t = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const m of MEALS) for (const it of d.meals[m.key] || []) {
    t.kcal += it.kcal; t.protein += it.protein || 0; t.carbs += it.carbs || 0; t.fat += it.fat || 0;
  }
  const ws = workoutsOn(key);
  const wSteps = ws.reduce((a, w) => a + (w.steps || 0), 0);
  const wKcal = ws.reduce((a, w) => a + (w.kcal || 0), 0);
  // aktivní kalorie z hodinek mají přednost před odhadem z kroků
  const burned = Math.round(d.activeKcal ? Math.max(d.activeKcal, wKcal) : stepsKcal(Math.max(0, d.steps - wSteps)) + wKcal);
  return { ...t, burned, steps: d.steps, water: d.water, workouts: ws, activeMs: ws.reduce((a, w) => a + w.duration, 0) };
}

// ---------- zátěž a připravenost ----------
export const sessionLoad = w => (w.duration / 60000) * (w.rpe || 5);

export function loadInfo(key = dateKey()) {
  const end = parseKey(key).getTime() + 86400000;
  const ws = getState().workouts;
  const sum = days => ws.filter(w => w.start < end && w.start >= end - days * 86400000).reduce((a, w) => a + sessionLoad(w), 0);
  const acute = sum(7), chronic = sum(28) / 4;
  const acwr = chronic > 0 ? acute / chronic : null;
  const status = acwr === null ? (acute > 0 ? 'Začínáme' : 'Málo dat') : acwr < 0.8 ? 'Nízká' : acwr <= 1.3 ? 'Optimální' : 'Vysoká';
  return { acute: Math.round(acute), chronic: Math.round(chronic), acwr, status };
}

function baseline(field, key) {
  const cs = getState().checkins, vals = [];
  for (let i = 1; i <= 21; i++) { const c = cs[dateKey(addDays(parseKey(key), -i))]; if (c && c[field]) vals.push(c[field]); }
  return vals.length >= 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function readiness(key = dateKey()) {
  const c = getState().checkins[key];
  if (!c) return null;
  let s = 0;
  s += Math.min(1, c.sleepMin / 60 / 8) * 35;
  s += ((c.quality || 3) - 1) / 4 * 15;
  s += (5 - (c.soreness || 3)) / 4 * 15;
  s += ((c.energy || 3) - 1) / 4 * 10;
  const hb = baseline('hrv', key);
  s += c.hrv && hb ? clamp((c.hrv / hb - 0.85) / 0.3, 0, 1) * 15 : 10;
  const rb = baseline('rhr', key);
  s += c.rhr && rb ? clamp((1.1 - c.rhr / rb) / 0.2, 0, 1) * 10 : 7;
  const { acwr } = loadInfo(key);
  if (acwr && acwr > 1.5) s -= 8;
  const score = Math.round(clamp(s, 1, 100));
  const [label, text] =
    score >= 80 ? ['Výborná forma', 'Tělo je zotavené – dnes zvládneš intenzivní trénink.'] :
    score >= 65 ? ['Dobrá forma', 'Jsi v dobré kondici. Ideální den na středně náročný trénink.'] :
    score >= 45 ? ['Mírná únava', 'Zvol lehčí trénink a dopřej si kvalitní spánek.'] :
                  ['Čas na odpočinek', 'Tělo potřebuje regeneraci. Dej si volno nebo lehký pohyb.'];
  return { score, label, text, checkin: c };
}

export function suggestion(score) {
  const p = profile();
  const kind = p.sport === 'Cyklistika' ? 'bike' : p.sport === 'Posilování' ? 'strength' : 'run';
  const lvl = score == null ? 2 : score >= 80 ? 3 : score >= 65 ? 2 : score >= 45 ? 1 : 0;
  const plans = {
    run: [
      { type: 'walk', tag: 'Regenerace', title: 'Procházka 30 min', sub: 'Volné tempo, zóna 1', min: 30, km: 2.5, zone: 1 },
      { type: 'run', tag: 'Lehký běh', title: 'Klusání 6 km', sub: 'Konverzační tempo v zóně 2', min: 38, km: 6, zone: 2 },
      { type: 'run', tag: 'Tempo', title: 'Tempový běh 8 km', sub: '3 km v tempu, zbytek volně', min: 48, km: 8, zone: 3 },
      { type: 'run', tag: 'Intervaly', title: 'Intervaly 6 × 800 m', sub: 'Rychlé úseky v zóně 4, pauza 2 min', min: 50, km: 8, zone: 4 },
    ],
    bike: [
      { type: 'walk', tag: 'Regenerace', title: 'Procházka 30 min', sub: 'Volné tempo, zóna 1', min: 30, km: 2.5, zone: 1 },
      { type: 'bike', tag: 'Lehká jízda', title: 'Vyjížďka 60 min', sub: 'Plynulé šlapání v zóně 2', min: 60, km: 25, zone: 2 },
      { type: 'bike', tag: 'Tempo', title: 'Tempová jízda 90 min', sub: '3 × 10 min v zóně 3', min: 90, km: 42, zone: 3 },
      { type: 'bike', tag: 'Intervaly', title: 'Intervaly 5 × 4 min', sub: 'Úseky v zóně 4, pauza 3 min', min: 70, km: 32, zone: 4 },
    ],
    strength: [
      { type: 'walk', tag: 'Regenerace', title: 'Procházka 30 min', sub: 'Volné tempo, zóna 1', min: 30, km: 2.5, zone: 1 },
      { type: 'strength', tag: 'Mobilita', title: 'Mobilita a core', sub: 'Strečink, stabilita, 3 kola', min: 30, km: 0, zone: 1 },
      { type: 'strength', tag: 'Síla', title: 'Celé tělo', sub: '5 cviků × 4 série po 8–10', min: 55, km: 0, zone: 3 },
      { type: 'strength', tag: 'Těžký trénink', title: 'Silové maximum', sub: 'Dřep, mrtvý tah, tlaky – 5 × 5', min: 65, km: 0, zone: 4 },
    ],
  };
  const plan = plans[kind][lvl];
  return { ...plan, kcal: plan.km ? workoutKcal(plan.type, plan.km * 1000, plan.min * 60000) : workoutKcal(plan.type, 0, plan.min * 60000) };
}

// ---------- statistiky ----------
export function monthStats(d = new Date()) {
  const ws = getState().workouts.filter(w => { const x = new Date(w.start); return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear(); });
  return { km: ws.reduce((a, w) => a + w.distance, 0) / 1000, count: ws.length, hours: ws.reduce((a, w) => a + w.duration, 0) / 3.6e6 };
}

export function weekStart(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }

export function weeklyVolume(n = 8) {
  const ws = getState().workouts, out = [];
  const start = weekStart();
  for (let i = n - 1; i >= 0; i--) {
    const a = addDays(start, -7 * i).getTime(), b = a + 7 * 86400000;
    out.push(ws.filter(w => w.start >= a && w.start < b).reduce((s, w) => s + w.distance, 0) / 1000);
  }
  return out;
}

export function records() {
  const runs = getState().workouts.filter(w => w.type === 'run' && w.distance > 0);
  return [['5 km', 5000], ['10 km', 10000], ['Půlmaraton', 21097.5], ['Maraton', 42195]].map(([label, d]) => {
    let best = null;
    for (const w of runs) if (w.distance >= d) { const t = w.duration * (d / w.distance); if (!best || t < best.time) best = { time: t, date: w.start }; }
    return { label, ...best };
  }).filter(r => r.time);
}

export function level() {
  const km = getState().workouts.reduce((a, w) => a + w.distance, 0) / 1000;
  return 1 + Math.floor(km / 25);
}

export function zoneFor(bpm) {
  if (!bpm) return 0;
  const p = bpm / maxHr();
  return p < 0.6 ? 1 : p < 0.7 ? 2 : p < 0.8 ? 3 : p < 0.9 ? 4 : 5;
}

// ---------- formátování ----------
const nf = (min, max) => new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: min, maximumFractionDigits: max });
export const fmtInt = n => nf(0, 0).format(Math.round(n || 0));
export const fmtDec = (n, d = 1) => nf(d, d).format(n || 0);
export const fmtKm = (m, d = 2) => fmtDec((m || 0) / 1000, d);
const p2 = n => String(n).padStart(2, '0');
export function fmtDur(ms) { const s = Math.max(0, Math.floor(ms / 1000)); return `${p2(Math.floor(s / 3600))}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}`; }
export function fmtDurShort(ms) { const m = Math.round(ms / 60000); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; }
export function fmtRace(ms) { const s = Math.round(ms / 1000), h = Math.floor(s / 3600); return h ? `${h}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}` : `${Math.floor(s / 60)}:${p2(s % 60)}`; }
export function fmtPace(secPerKm) { if (!isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return '–:–'; const s = Math.round(secPerKm); return `${Math.floor(s / 60)}:${p2(s % 60)}`; }
export const fmtClock = ts => { const d = new Date(ts); return `${d.getHours()}:${p2(d.getMinutes())}`; };
export const fmtHM = min => `${Math.floor(min / 60)}:${p2(Math.round(min % 60))}`;
export const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
export const fmtDateLong = (d = new Date()) => cap(d.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' }));
export const fmtDateShort = ts => new Date(ts).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long' });
export const fmtMonthYear = ts => new Date(ts).toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });
export const dayShort = d => cap(d.toLocaleDateString('cs-CZ', { weekday: 'short' }).replace('.', ''));
