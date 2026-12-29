// Databáze potravin: základní suroviny, produkty z obchodů v Česku a okolí (celé v telefonu), hledání
// v evropských produktech a 3,3 milionu čárových kódů (stahuje se jen malý blok, který je zrovna potřeba).
import { BASIC } from './basic.js';
import { EXTRA } from './basic-extra.js';
import { norm } from './norm.js';

// datum exportu; po obnovení databáze změnit (kódy a hledání se obnovují zvlášť)
const V_CODES = '2026-12-23', V_SEARCH = '2026-12-29b';
const DB_CACHE = 'atlet-db-' + V_SEARCH;
export const DB_INFO = { codes: 3328529, date: '2026-12-29' };

/** Obchodní řetězce – písmeno je i ve sloupci databáze (viz tools/foods-chains.mjs). */
export const CHAINS = { l: 'Lidl', k: 'Kaufland', a: 'Albert', b: 'Billa', p: 'Penny', t: 'Tesco', g: 'Globus', d: 'dm', r: 'Rossmann' };

const STATES = {
  s: { label: 'Syrové', raw: true }, d: { label: 'Suché', raw: true },
  v: { label: 'Vařené' }, p: { label: 'Pečené' }, g: { label: 'Grilované' }, f: { label: 'Smažené' }, u: { label: 'Dušené' },
};
export const stateOf = code => STATES[code] || null;

const val = v => (v === '' || v == null || !isFinite(v) ? null : +v);
const basicPhoto = name => { const k = EXTRA[name]?.[0]; return k ? `img/food/${k}.jpg` : ''; };

export const FOODS = BASIC.map(([name, label, grams, kcal, protein, carbs, fat, alias = '', state = '', group = '']) => ({
  image: basicPhoto(name), photo: EXTRA[name]?.[0] || '', more: detail(...(EXTRA[name] || []).slice(1)),
  state, group, name, title: name, brand: '', servingLabel: label, servingG: grams, src: 'basic',
  per100: { kcal, protein, carbs, fat }, hay: ' ' + norm(name + ' ' + alias),
}));

const order = f => 'sdvpguf'.indexOf(f.state); // syrové před upraveným
/** Stejná potravina v ostatních stavech (syrová, pečená, …) včetně jí samotné. */
export const variantsOf = f => (f.group ? FOODS.filter(x => x.group === f.group).sort((a, b) => order(a) - order(b)) : [f]);

/* ---------- stahování a mezipaměť ---------- */
const openCache = () => ('caches' in self ? caches.open(DB_CACHE).catch(() => null) : null);
async function grab(file, off, len) {
  const url = `db/${file}?v=${file.startsWith('codes') ? V_CODES : V_SEARCH}`, key = off == null ? url : `${url}&b=${off}-${len}`;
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

/** Podrobné živiny na 100 g; null = zdroj je neuvádí. */
function detail(sat, sugars, fiber, salt) { return { sat: val(sat), sugars: val(sugars), fiber: val(fiber), salt: val(salt) }; }

/** Adresa fotky obalu na serveru Open Food Facts. */
function offImage(code, ver) {
  if (!/^[a-z]{2}\.\d+$/.test(ver || '')) return '';
  const c = String(+code).padStart(13, '0');
  return `https://images.openfoodfacts.org/images/products/${c.slice(0, 3)}/${c.slice(3, 6)}/${c.slice(6, 9)}/${c.slice(9)}/front_${ver}.200.jpg`;
}

/* ---------- produkty ---------- */
const pad = n => String(n).padStart(n < 1e8 ? 8 : 13, '0');
const pos = v => { const x = parseFloat(v); return x > 0 && x < 5000 ? x : null; };
// sloupce: kód, název, značka, balení g, porce g, kcal, bílkoviny, sacharidy, tuky, Nutri-Score, stav, řetězec s vlastní značkou, řetězce kde se prodává,
// fotka obalu (jazyk.verze), nasycené tuky, cukry, vláknina, sůl
function product(a) {
  const title = a[1], brand = a[2] && !norm(title).includes(norm(a[2])) ? a[2] : '';
  return {
    code: pad(+a[0]), title, brand, name: [title, brand].filter(Boolean).join(' – '), src: 'off',
    per100: { kcal: +a[5], protein: +a[6], carbs: +a[7], fat: +a[8] },
    servingG: pos(a[4]), packageG: pos(a[3]), quantity: '', image: offImage(a[0], a[13]), more: detail(a[14], a[15], a[16], a[17]), nutri: a[9] || '', state: a[10] || '', chain: a[11] || '', chains: (a[11] || '') + (a[12] || ''),
  };
}

let local = null; // [{ a, hay }]
export const loadLocal = once(async () => {
  const lines = (await unzip(await grab('local.gz'))).split('\n').slice(1);
  local = lines.map(l => { const a = l.split('\t'); return { a, ch: (a[11] || '') + (a[12] || ''), hay: ' ' + norm(a[1] + ' ' + a[2]) }; });
  // staré verze databáze už nejsou potřeba
  if ('caches' in self) caches.keys().then(ks => ks.filter(k => k.startsWith('atlet-db-') && k !== DB_CACHE).forEach(k => caches.delete(k))).catch(() => {});
  return local.length;
});

/* ---------- hledání ---------- */
const words = q => norm(q).split(' ').filter(Boolean);
const matches = (hay, ws) => ws.every(w => hay.includes(' ' + w));
const uniq = list => { const seen = new Set(); return list.filter(p => { const k = norm(p.name) + Math.round(p.per100.kcal / 5); return !seen.has(k) && seen.add(k); }); };

const stem = ws => ws.map(w => (w.length >= 5 ? w.slice(0, -1) : w)); // jiný pád nebo číslo: „jablka“ → „jablk“

function searchIn(ws, custom, limit, chain) {
  const own = chain ? [] : custom.filter(f => matches(' ' + norm(f.name), ws));
  const starts = f => (!ws.length || f.hay.startsWith(' ' + ws[0]) ? 0 : 1);
  const find = w => FOODS.filter(f => matches(f.hay, w)).sort((x, y) => starts(x) - starts(y) || (x.group || x.name).length - (y.group || y.name).length || order(x) - order(y) || x.name.length - y.name.length);
  const exact = chain ? [] : find(ws), sw = stem(ws);
  const basic = [...exact, ...(chain ? [] : find(sw).filter(f => !exact.includes(f)))].slice(0, 16);
  const first = [], rest = [];
  if (local) for (const r of local) {
    if (chain && !r.ch.includes(chain)) continue;
    if (!matches(r.hay, ws)) continue;
    (starts(r) || (chain && r.a[11] !== chain) ? rest : first).push(r);
    if (first.length >= limit) break;
  }
  return { own, basic, products: uniq([...first, ...rest].slice(0, limit).map(r => product(r.a))) };
}

/** Hledá v telefonu: vlastní potraviny, základní suroviny a produkty z obchodů; `chain` omezí hledání na jeden řetězec. */
export function searchFoods(q, custom = [], chain = '', limit = 60) {
  const ws = words(q);
  if (!ws.length) return chain ? searchIn([], custom, limit, chain) : { own: custom.slice(0, 20), basic: FOODS.slice(0, 40), products: [] };
  const r = searchIn(ws, custom, limit, chain);
  if (r.own.length || r.products.length) return r;
  const x = searchIn(stem(ws), custom, limit, chain);
  return { ...x, basic: r.basic };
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

const offDetail = n => detail(n['saturated-fat_100g'], n.sugars_100g, n.fiber_100g, n.salt_100g);

/** Doplní k produktu fotku obalu a podrobné živiny, které v databázi chybí (jen když je telefon online). */
export async function productMore(p) {
  try {
    const x = await off(p.code, 'image_front_small_url,nutriments'); if (!x) return false;
    p.image ||= safeImage(x.image_front_small_url);
    const d = offDetail(x.nutriments || {});
    for (const k in d) p.more[k] ??= d[k];
    return true;
  } catch { return false; }
}

/** Najde potravinu k zapsané položce: podle kódu, jinak podle názvu. */
export async function foodOf(item) {
  const b = FOODS.find(f => f.name === item.name); if (b) return b;
  if (item.code) return findCode(item.code).catch(() => null);
  await loadLocal().catch(() => {});
  const n = norm(item.name).split(' ')[0], r = local?.find(x => x.hay.includes(' ' + n) && product(x.a).name === item.name);
  return r ? product(r.a) : null;
}

/** Autor a licence fotky základní potraviny. */
export const photoCredit = async key => (await import('./photo-credits.js')).CREDITS[key] || null;

async function lookupOnline(code) {
  const p = await off(code, 'product_name,product_name_cs,brands,nutriments,serving_size,serving_quantity,product_quantity,quantity,image_front_small_url,nutriscore_grade');
  if (!p) return null;
  const n = p.nutriments || {};
  const kcal100 = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (kcal100 == null) return null;
  const title = (p.product_name_cs || p.product_name || '').trim() || `Produkt ${code}`;
  const brand = (p.brands || '').split(',')[0].trim();
  return {
    state: '', chain: '', chains: '',
    code, title, brand, name: [title, brand].filter(Boolean).join(' – '), src: 'off',
    per100: { kcal: kcal100, protein: n.proteins_100g || 0, carbs: n.carbohydrates_100g || 0, fat: n.fat_100g || 0 },
    servingG: pos(p.serving_quantity), packageG: pos(p.product_quantity), quantity: (p.quantity || '').replace(/\s*[e℮]$/, ''),
    image: safeImage(p.image_front_small_url), more: offDetail(n), nutri: /^[a-e]$/.test(p.nutriscore_grade || '') ? p.nutriscore_grade : '',
  };
}
