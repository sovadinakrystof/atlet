// Krok 2: z produkty.tsv sestaví databázi pro aplikaci do složky db/.
// node tools/foods-build.mjs produkty.tsv db codes|search|local 2026-12-23
//  local.gz     – produkty z Česka a Slovenska + vlastní značky řetězců z okolních zemí, telefon si je stáhne celé (hledání i offline)
//  codes-N.bin  – všechny čárové kódy, seřazené a rozdělené do malých bloků (stahuje se jen potřebný blok)
//  search-N.bin – hledání podle názvu v ostatních evropských produktech, bloky podle začátku slova
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import readline from 'readline';
import { norm } from '../js/norm.js';
import { stateOfProduct } from './foods-chains.mjs';
const [, , src, dst, part, date] = process.argv;
const PACK = 40e6, BLOCK = 400, LEAF = 1200, TOP = 500, MAXP = 8;
const gz = s => zlib.gzipSync(s, { level: 9 });
const isCz = a => /cz|sk/.test(a[10]) || /^85[89]/.test(a[0]) && a[0].length === 13;
// vlastní značky řetězců, které jsou i v Česku, z okolních zemí: stejný výrobek má často stejný kód
const isChain = a => /[lkbp]/.test(a[14]) && /de|at|pl|hu/.test(a[10]) && +a[11] >= 1;
const isLocal = a => isCz(a) || isChain(a);
const row = a => a.slice(1, 10).join('\t');
const rowX = a => [...a.slice(1, 10), stateOfProduct(a[1], a[16], +a[5], +a[6], +a[7], +a[8]), a[14], [...a[15]].filter(c => c !== a[14]).join(''), ...a.slice(17, 22)].join('\t').replace(/\t+$/, '');

const rows = [];
for await (const l of readline.createInterface({ input: fs.createReadStream(src) })) {
  const a = l.split('\t'); if (a.length < 22) continue;
  const local = isLocal(a);
  if (part === 'local' && !local) continue;
  if (part === 'search' && (local || !a[10] || !(/at|pl|hu/.test(a[10]) || +a[11] >= (/de/.test(a[10]) ? 1 : 3)))) continue;
  rows.push(part === 'codes' ? [+a[0], row(a), +a[12]] : a);
}
class Packs {
  constructor(name) { this.name = name; this.n = -1; this.size = Infinity; }
  add(buf) {
    if (this.size + buf.length > PACK) { this.close(); this.n++; this.size = 0; this.fd = fs.openSync(path.join(dst, `${this.name}-${this.n}.bin`), 'w'); }
    fs.writeSync(this.fd, buf); const off = this.size; this.size += buf.length; return [this.n, off, buf.length];
  }
  close() { if (this.fd) fs.closeSync(this.fd); this.fd = null; }
}
const save = (n, o) => { const b = gz(JSON.stringify(o)); fs.writeFileSync(path.join(dst, n), b); return b.length; };

if (part === 'local') {
  const score = a => (/^85[89]/.test(a[0]) ? 3 : 0) + (isCz(a) ? 4 : 0)
    + (/[ěščřžůťďňľĺŕ]/i.test(a[1]) ? 2.5 : 0) - (/[a-z]{2}/i.test(a[1]) ? 0 : 8) + Math.log2(1 + +a[11]) + +a[12];
  const best = new Map();
  for (const a of rows) { const p = best.get(a[0]); if (!p || score(a) > score(p)) best.set(a[0], a); }
  const list = [...best.values()].sort((a, b) => score(b) - score(a)), out = list.map(a => +a[0] + '\t' + rowX(a));
  const per = {}; for (const a of list) for (const c of a[15]) per[c] = (per[c] || 0) + 1;
  console.log('Česko a Slovensko', list.filter(isCz).length, 'řetězce', per);
  const b = gz(`#${date}\n` + out.join('\n')); fs.writeFileSync(path.join(dst, 'local.gz'), b);
  console.log('local', out.length, b.length);
}
if (part === 'codes') {
  rows.sort((a, b) => a[0] - b[0] || b[2] - a[2]);
  const u = rows.filter((r, i) => !i || rows[i - 1][0] !== r[0]);
  const packs = new Packs('codes'), first = [], loc = [];
  for (let i = 0; i < u.length; i += BLOCK) {
    const g = u.slice(i, i + BLOCK); let prev = g[0][0];
    const [p, , len] = packs.add(gz(g.map(r => { const d = r[0] - prev; prev = r[0]; return d + '\t' + r[1]; }).join('\n')));
    first.push(g[0][0]); loc.push([p, len]);
  }
  packs.close();
  const idx = { date, count: u.length, first: first.map((x, i) => i ? x - first[i - 1] : x), pack: loc.map(x => x[0]), len: loc.map(x => x[1]) };
  console.log('codes', u.length, 'blocks', first.length, 'index', save('codes.idx.gz', idx));
}
if (part === 'search') {
  rows.sort((a, b) => +b[11] - +a[11]);
  const lines = rows.map(a => +a[0] + '\t' + rowX(a)), toks = rows.map(a => [...new Set(norm(a[1] + ' ' + a[2]).split(' ').filter(t => t.length >= 3))]);
  const packs = new Packs('search'), idx = {}; let refs = 0;
  const put = (p, ids, full) => { refs += ids.length; const [n, o, l] = packs.add(gz(ids.map(i => lines[i]).join('\n'))); idx[p] = full ? [n, o, l, 1] : [n, o, l]; };
  const group = (ids, len, parent) => {
    const m = new Map();
    for (const i of ids) { const s = new Set(); for (const t of toks[i]) if (t.length >= len && (!parent || t.startsWith(parent))) s.add(t.slice(0, len)); for (const k of s) { let g = m.get(k); if (!g) m.set(k, g = []); g.push(i); } }
    for (const [k, g] of m) {
      if (g.length <= LEAF || len >= MAXP) put(k, g.slice(0, LEAF), g.length <= LEAF);
      else { put(k, g.slice(0, TOP), false); group(g, len + 1, k); }
    }
  };
  group(rows.map((_, i) => i), 3, '');
  packs.close();
  console.log('search', rows.length, 'refs', refs, 'keys', Object.keys(idx).length, 'index', save('search.idx.gz', { date, count: rows.length, idx }));
}
