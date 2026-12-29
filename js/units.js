// Množství potraviny v kusech, plátcích, porcích nebo gramech – převody a české tvary.

// klíč: [tvar za desetinným číslem, 1, 2–4, 5 a víc, popis na přepínači]
const U = {
  ks: ['ks', 'ks', 'ks', 'ks', 'Kusy'], porce: ['porce', 'porce', 'porce', 'porcí', 'Porce'], baleni: ['balení', 'balení', 'balení', 'balení', 'Balení'],
  vejce: ['vejce', 'vejce', 'vejce', 'vajec', 'Vejce'], platek: ['plátku', 'plátek', 'plátky', 'plátků', 'Plátky'], krajic: ['krajíce', 'krajíc', 'krajíce', 'krajíců', 'Krajíce'],
  dilek: ['dílku', 'dílek', 'dílky', 'dílků', 'Dílky'], lzice: ['lžíce', 'lžíce', 'lžíce', 'lžic', 'Lžíce'], lzicka: ['lžičky', 'lžička', 'lžičky', 'lžiček', 'Lžičky'],
  hrst: ['hrsti', 'hrst', 'hrsti', 'hrstí', 'Hrsti'], miska: ['misky', 'miska', 'misky', 'misek', 'Misky'], talir: ['talíře', 'talíř', 'talíře', 'talířů', 'Talíře'],
  sklenice: ['sklenice', 'sklenice', 'sklenice', 'sklenic', 'Sklenice'], sklenka: ['sklenky', 'sklenka', 'sklenky', 'sklenek', 'Sklenky'], hrnek: ['hrnku', 'hrnek', 'hrnky', 'hrnků', 'Hrnky'],
  salek: ['šálku', 'šálek', 'šálky', 'šálků', 'Šálky'], velke: ['půllitru', 'půllitr', 'půllitry', 'půllitrů', 'Půllitry'], panak: ['panáku', 'panák', 'panáky', 'panáků', 'Panáky'],
  kelimek: ['kelímku', 'kelímek', 'kelímky', 'kelímků', 'Kelímky'], vanicka: ['vaničky', 'vanička', 'vaničky', 'vaniček', 'Vaničky'], plechovka: ['plechovky', 'plechovka', 'plechovky', 'plechovek', 'Plechovky'],
  sacek: ['sáčku', 'sáček', 'sáčky', 'sáčků', 'Sáčky'], kapsicka: ['kapsičky', 'kapsička', 'kapsičky', 'kapsiček', 'Kapsičky'], odmerka: ['odměrky', 'odměrka', 'odměrky', 'odměrek', 'Odměrky'],
  kopecek: ['kopečku', 'kopeček', 'kopečky', 'kopečků', 'Kopečky'], kulicka: ['kuličky', 'kulička', 'kuličky', 'kuliček', 'Kuličky'], klas: ['klasu', 'klas', 'klasy', 'klasů', 'Klasy'],
  strouzek: ['stroužku', 'stroužek', 'stroužky', 'stroužků', 'Stroužky'], rapik: ['řapíku', 'řapík', 'řapíky', 'řapíků', 'Řapíky'], pizza: ['pizzy', 'pizza', 'pizzy', 'pizz', 'Pizzy'],
};
const WORD = { kus: 'ks', kusy: 'ks', kusů: 'ks', kusu: 'ks', velké: 'velke' };
for (const [k, f] of Object.entries(U)) for (const w of f.slice(0, 4)) WORD[w] ??= k;

/** „2 plátky“ → { k: 'platek', n: 2 }, „½ ks“ → { k: 'ks', n: 0.5 }, „150 g“ → { k: 'g', n: 150 }; neznámé → null. */
export function parsePortion(label) {
  const m = /^\s*(\d+(?:[.,]\d+)?|½)?\s*([^\s\d]+)/.exec(String(label || '').toLowerCase());
  if (!m) return null;
  const n = m[1] === '½' ? 0.5 : m[1] ? parseFloat(m[1].replace(',', '.')) : 1;
  const k = m[2] === 'g' ? 'g' : WORD[m[2]];
  return k && n > 0 ? { k, n } : null;
}

export const unitTab = k => (k === 'g' ? 'Gramy' : U[k][4]);
/** Správný tvar jednotky k číslu: 1 plátek, 2 plátky, 5 plátků, 1,5 plátku. */
export const unitWord = (k, n) => (k === 'g' ? 'g' : U[k][n % 1 ? 0 : n === 1 ? 1 : n >= 2 && n <= 4 ? 2 : 3]);

// kusy se nabízejí tam, kde běžná míra není sama kusem
const WITH_KS = new Set(['porce', 'hrst', 'miska', 'g']);
const isEgg = p => /^(vejce|vajíčka|vajíčko|vajcia|vajíčka)(\s|$)/i.test(p.title || '') && p.per100.kcal >= 120 && p.per100.kcal <= 170;

export const unitKey = (p, k) => `${p.code || p.name}|${k}`;

/**
 * Jednotky, ve kterých jde potravinu zapsat: [{ k, g: váha jedné v gramech (null = neznámá) }].
 * `saved` jsou váhy, které si uživatel dřív upravil.
 */
export function unitsFor(p, saved = {}) {
  if (!p.per100) { const x = parsePortion(p.portion); return [x ? { k: x.k, base: x.n } : { k: 'porce', base: 1, free: true }]; }
  const list = [{ k: 'g', g: 1 }], add = (k, g) => { if (!list.some(u => u.k === k)) list.push({ k, g: saved[unitKey(p, k)] || g }); };
  const x = p.servingG ? parsePortion(p.servingLabel || '1 porce') : null;
  if (x && x.k !== 'g') add(x.k, p.servingG / x.n);
  if (!x || WITH_KS.has(x.k)) add('ks', isEgg(p) ? 55 : null);
  if (p.packageG) add('baleni', p.packageG);
  return list;
}

/** Co se předvyplní po otevření potraviny: { k, n }. */
export function defaultAmount(p, units, saved = {}) {
  if (!p.per100) return { k: units[0].k, n: units[0].base };
  if (saved[unitKey(p, 'ks')]) return { k: 'ks', n: 1 };
  const x = p.servingLabel ? parsePortion(p.servingLabel) : null;
  if (x && x.k !== 'g' && x.k !== 'porce') return { k: x.k, n: x.n };
  if (isEgg(p)) return { k: 'ks', n: 1 };
  return { k: 'g', n: p.servingG || 100 };
}

/** Zapsané množství zpět na čísla: „2 ks · 360 g“ → { k: 'ks', n: 2, g: 360 }, „150 g“ → { k: 'g', n: 150, g: 150 }. */
export function parseAmount(text) {
  const t = String(text || '').replace(/(\d)[\s\u00a0\u202f](?=\d)/g, '$1'), x = parsePortion(t);
  if (x?.k === 'g') return { ...x, g: x.n };
  const g = /· ([\d,]+) g$/.exec(t);
  return g ? { k: x?.k || '', n: x?.n || 1, g: parseFloat(g[1].replace(',', '.')) } : x && { ...x, g: 0 };
}
