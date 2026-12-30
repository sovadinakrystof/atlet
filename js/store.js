// Lokální úložiště aplikace – všechna data zůstávají v zařízení (localStorage).
const KEY = 'atlet:v1';
const listeners = new Set();

const empty = () => ({
  version: 1,
  profile: null,          // { name, sex, age, height, weight, sport, city, since }
  settings: { stepGoal: 10000, stepCounting: false, waterGoal: 3000, kcalGoal: null, macros: {}, pieces: {}, diet: null }, // diet: { goal: lose | maintain | gain, activity }; macros: { protein, carbs, fat } v gramech, chybějící = automaticky; pieces: vlastní váhy kusů
  goal: null,             // hlavní cíl, tvar podle typu viz js/goals.js
  days: {},               // 'YYYY-MM-DD' -> { steps, water, meals: {…}, targets?, activeKcal? }
  workouts: [],           // dokončené tréninky
  checkins: {},           // 'YYYY-MM-DD' -> ranní check-in
  weights: {},            // 'YYYY-MM-DD' -> tělesná váha v kg
  customFoods: [],        // vlastní potraviny
});

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && raw.version === 1) {
      const e = empty();
      return { ...e, ...raw, settings: { ...e.settings, ...raw.settings } };
    }
  } catch (err) { console.warn('Načtení dat selhalo', err); }
  return empty();
}

let state = load();
let saveTimer = null;

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (err) { console.warn('Uložení dat selhalo', err); }
}

export function save() { clearTimeout(saveTimer); saveTimer = setTimeout(persist, 250); }
export function saveNow() { clearTimeout(saveTimer); persist(); }
export const getState = () => state;
const notify = () => listeners.forEach(fn => fn());

/** Změní stav, uloží ho a překreslí obrazovky. */
export function update(fn) { fn(state); save(); notify(); }
/** Změní stav a uloží ho bez překreslení (častá data jako kroky). */
export function quietUpdate(fn) { fn(state); save(); }
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function replaceState(next) { const e = empty(); state = { ...e, ...next, settings: { ...e.settings, ...(next.settings || {}) }, version: 1 }; saveNow(); notify(); }
export function resetState() { state = empty(); saveNow(); notify(); }

// ---------- datum ----------
const pad = n => String(n).padStart(2, '0');
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

export const emptyDay = () => ({ steps: 0, water: 0, meals: { breakfast: [], lunch: [], snack: [], dinner: [] } });
/** Den pro zápis (vytvoří ho, pokud neexistuje). */
export function day(key) { if (!state.days[key]) state.days[key] = emptyDay(); return state.days[key]; }
/** Den pro čtení (nic nevytváří). */
export function peekDay(key) { return state.days[key] || emptyDay(); }

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
