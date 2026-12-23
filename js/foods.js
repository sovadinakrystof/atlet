// Databáze potravin: základní suroviny, české a slovenské produkty (celé v telefonu)
// a 3,3 milionu čárových kódů z celého světa (stahuje se jen malý blok, který je zrovna potřeba).
import { BASIC } from './basic.js';
import { norm } from './norm.js';

const DB_VERSION = '2026-12-23';           // datum exportu; po obnovení databáze změnit
const DB_CACHE = 'atlet-db-' + DB_VERSION;
export const DB_INFO = { codes: 3328529, date: DB_VERSION };

export const FOODS = BASIC.map(([name, label, grams, kcal, protein, carbs, fat, alias = '']) => ({
  name, title: name, brand: '', servingLabel: label, servingG: grams, src: 'basic',
  per100: { kcal, protein, carbs, fat }, hay: ' ' + norm(name + ' ' + alias),
}));

/* ---------- stahování a mezipaměť ---------- */
const openCache = () => ('caches' in self ? caches.open(DB_CACHE).catch(() => null) : null);
async function grab(file, off, len) {
  const url = `db/${file}?v=${DB_VERSION}`, key = off == null ? url : `${url}&b=${off}-${len}`;
  const cache = await openCache();
  const hit = await cache?.match(key).catch(() => null);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url, off == null ? {} : { headers: { Range: `bytes=${off}-${off + len - 1}` } });
  if (!res.ok) throw new Error('db ' + res.status);
  let buf = await res.arrayBuffer();
  if (off != null && res.status === 200) buf = buf.slice(off, off + len); // server neumí částečné stažení
  if (off != null && buf.byteLength !== len) throw new Error('db range');
  await cache?.put(key, new Response(buf)).catch(() => {});
  return buf;
}
async function unzip(buf) {
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const once = fn => { let p; return () => (p ??= fn().catch(e => { p = null; throw e; })); };
const codesIdx = once(async () => {
  const x = JSON.parse(await unzip(await grab('codes.idx.gz')));
  let acc = 0; x.first = x.first.map(d => (acc += d));
  let pack = -1, off = 0; x.off = x.len.map((l, i) => { if (x.pack[i] !== pack) { pack = x.pack[i]; off = 0; } const o = off; off += l; return o; });
  return x;
});
const searchIdx = once(async () => JSON.parse(await unzip(await grab('search.idx.gz'))));

/* ---------- produkty ---------- */
const pad = n => String(n).padStart(n < 1e8 ? 8 : 13, '0');
const pos = v => { const x = parseFloat(v); return x > 0 && x < 5000 ? x : null; };
// sloupce: kód, název, značka, balení g, porce g, kcal, bílkoviny, sacharidy, tuky, Nutri-Score
function product(a) {
  const title = a[1], brand = a[2] && !norm(title).includes(norm(a[2])) ? a[2] : '';
  return {
    code: pad(+a[0]), title, brand, name: [title, brand].filter(Boolean).join(' – '), src: 'off',
    per100: { kcal: +a[5], protein: +a[6], carbs: +a[7], fat: +a[8] },
    servingG: pos(a[4]), packageG: pos(a[3]), quantity: '', image: '', nutri: a[9] || '',
  };
}

let local = null; // [{ a, hay }]
export const loadLocal = once(async () => {
  const lines = (await unzip(await grab('local.gz'))).split('\n').slice(1);
  local = lines.map(l => { const a = l.split('\t'); return { a, hay: ' ' + norm(a[1] + ' ' + a[2]) }; });
  // staré verze databáze už nejsou potřeba
  if ('caches' in self) caches.keys().then(ks => ks.filter(k => k.startsWith('atlet-db-') && k !== DB_CACHE).forEach(k => caches.delete(k))).catch(() => {});
  return local.length;
});

/* ---------- hledání ---------- */
const words = q => norm(q).split(' ').filter(Boolean);
const matches = (hay, ws) => ws.every(w => hay.includes(' ' + w));
const uniq = list => { const seen = new Set(); return list.filter(p => { const k = norm(p.name) + Math.round(p.per100.kcal / 5); return !seen.has(k) && seen.add(k); }); };

function searchIn(ws, custom, limit) {
  const own = custom.filter(f => matches(' ' + norm(f.name), ws));
  const starts = f => (f.hay.startsWith(' ' + ws[0]) ? 0 : 1);
  const basic = FOODS.filter(f => matches(f.hay, ws)).sort((x, y) => starts(x) - starts(y) || x.name.length - y.name.length).slice(0, 12);
  const first = [], rest = [];
  if (local) for (const r of local) {
    if (!matches(r.hay, ws)) continue;
    (starts(r) ? rest : first).push(r);
    if (first.length >= limit) break;
  }
  return { own, basic, products: uniq([...first, ...rest].slice(0, limit).map(r => product(r.a))) };
}

/** Hledá v telefonu: vlastní potraviny, základní suroviny a česko-slovenské produkty. */
export function searchFoods(q, custom = [], limit = 60) {
  let ws = words(q);
  if (!ws.length) return { own: custom.slice(0, 20), basic: FOODS.slice(0, 40), products: [] };
  let r = searchIn(ws, custom, limit);
  if (!r.own.length && !r.basic.length && !r.products.length) { // jiný pád nebo číslo: „jablka“ → „jablk“
    ws = ws.map(w => (w.length >= 5 ? w.slice(0, -1) : w));
    r = searchIn(ws, custom, limit);
  }
  return r;
}

/** Hledá podle názvu mezi zahraničními produkty (stáhne jeden blok podle začátku slova). */
export async function searchWorld(q, limit = 40) {
  const ws = words(q), long = ws.filter(w => w.length >= 3);
  if (!long.length) return [];
  const { idx } = await searchIdx();
  let best = null;
  for (const w of long) {
    let hit = null;
    for (let n = Math.min(w.length, 8); n >= 3 && !hit; n--) hit = idx[w.slice(0, n)] || null;
    if (!hit) return [];
    // přednost má úplný blok, pak ten menší
    if (!best || (hit[3] || 0) > (best[3] || 0) || ((hit[3] || 0) === (best[3] || 0) && hit[2] < best[2])) best = hit;
  }
  const rows = (await unzip(await grab(`search-${best[0]}.bin`, best[1], best[2]))).split('\n');
  const out = [];
  for (const l of rows) { const a = l.split('\t'); if (matches(' ' + norm(a[1] + ' ' + a[2]), ws)) { out.push(product(a)); if (out.length >= limit) break; } }
  return uniq(out);
}

/* ---------- čárové kódy ---------- */
async function findCode(code) {
  const n = +code;
  await loadLocal().catch(() => {});
  const l = local?.find(r => +r.a[0] === n);
  if (l) return product(l.a);
  const x = await codesIdx();
  let lo = 0, hi = x.first.length - 1;
  if (n < x.first[0]) return null;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (x.first[m] <= n) lo = m; else hi = m - 1; }
  let acc = x.first[lo];
  for (const row of (await unzip(await grab(`codes-${x.pack[lo]}.bin`, x.off[lo], x.len[lo]))).split('\n')) {
    const a = row.split('\t'); acc += +a[0];
    if (acc === n) { a[0] = acc; return product(a); }
    if (acc > n) break;
  }
  return null;
}

/** Vyhledá produkt podle čárového kódu: nejdřív ve vlastní databázi, pak živě v Open Food Facts. */
export async function lookupBarcode(code) {
  const own = await findCode(code).catch(() => null);
  return own || lookupOnline(code);
}

const safeImage = u => (/^https:\/\/[a-z.]*openfoodfacts\.org\//.test(u || '') ? u : '');
async function off(code, fields) {
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('network');
  const data = await res.json();
  return data.status === 1 && data.product ? data.product : null;
}

/** Fotka obalu k produktu z databáze (jen když je telefon online). */
export async function productImage(code) {
  try { return safeImage((await off(code, 'image_front_small_url'))?.image_front_small_url); } catch { return ''; }
}

async function lookupOnline(code) {
  const p = await off(code, 'product_name,product_name_cs,brands,nutriments,serving_size,serving_quantity,product_quantity,quantity,image_front_small_url,nutriscore_grade');
  if (!p) return null;
  const n = p.nutriments || {};
  const kcal100 = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (kcal100 == null) return null;
  const title = (p.product_name_cs || p.product_name || '').trim() || `Produkt ${code}`;
  const brand = (p.brands || '').split(',')[0].trim();
  return {
    code, title, brand, name: [title, brand].filter(Boolean).join(' – '), src: 'off',
    per100: { kcal: kcal100, protein: n.proteins_100g || 0, carbs: n.carbohydrates_100g || 0, fat: n.fat_100g || 0 },
    servingG: pos(p.serving_quantity), packageG: pos(p.product_quantity), quantity: (p.quantity || '').replace(/\s*[e℮]$/, ''),
    image: safeImage(p.image_front_small_url), nutri: /^[a-e]$/.test(p.nutriscore_grade || '') ? p.nutriscore_grade : '',
  };
}
