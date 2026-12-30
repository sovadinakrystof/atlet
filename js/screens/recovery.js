// 04 — Regenerace: ranní check-in, připravenost, spánek, zátěž, doporučení.
import { getState, update, dateKey, addDays, parseKey } from '../store.js';
import { readiness, loadInfo, suggestion, weightLog, lastWeight, setWeight, stampTargets, profile, fmtInt, fmtDec, fmtHM, fmtDateShort, dayShort } from '../calc.js';
import { esc, icon, ring, openSheet, toast, num } from '../ui.js';
import { typeKey } from '../goals.js';
import { openHistory } from './history.js';

export function render() {
  const key = dateKey(), s = getState();
  const r = readiness(key), prev = readiness(dateKey(addDays(new Date(), -1)));
  const c = r?.checkin;
  const load = loadInfo(key);
  const delta = r && prev ? r.score - prev.score : null;
  const sleepDays = Array.from({ length: 7 }, (_, i) => { const d = addDays(new Date(), i - 6); const ci = s.checkins[dateKey(d)]; return { d, h: ci ? ci.sleepMin / 60 : 0 }; });
  const withSleep = sleepDays.filter(x => x.h > 0);
  const avg = withSleep.length ? withSleep.reduce((a, x) => a + x.h, 0) / withSleep.length : 0;
  const maxH = Math.max(9, ...sleepDays.map(x => x.h));
  const sug = suggestion(r?.score);
  const rec = !r ? 'Vyplň ranní check-in a doporučíme ti ideální trénink na dnešek.'
    : load.status === 'Vysoká' ? 'Zátěž za poslední týden rychle roste. Zařaď lehčí den, ať předejdeš přetížení.'
    : `Dnes: ${sug.title.toLowerCase()} – ${sug.sub.charAt(0).toLowerCase() + sug.sub.slice(1)}.${r.score < 65 ? ' Večer si dopřej dřív spánek.' : ''}`;
  const soreTxt = ['Žádná', 'Nízká', 'Střední', 'Vyšší', 'Vysoká'];

  return `
  <header class="page-head">
    <div class="col gap-2"><span class="b-s muted">${c ? `Dnes ráno · ${esc(c.wake)}` : 'Dnes zatím bez check-inu'}</span><span class="t-l">Regenerace</span></div>
    <div class="row gap-10">
      <button class="icon-btn" data-act="history" type="button" aria-label="Kalendář">${icon('calendar', 's20')}</button>
      <button class="icon-btn" data-act="checkin" type="button" aria-label="Ranní check-in">${icon('moon', 's20')}</button>
    </div>
  </header>

  ${r ? `
  <div class="card pad-20" style="align-items:center;gap:16px">
    ${ring(176, 14, r.score / 100, 'accent', `<span class="d-xl num" style="font-size:68px">${r.score}</span><span class="b-s muted">Připravenost</span>`)}
    <span class="pill soft">${icon('bolt', 's14')}${esc(r.label)}${delta !== null ? ` · ${delta >= 0 ? '+' : '−'}${Math.abs(delta)} od včera` : ''}</span>
    <div class="row" style="width:100%;padding-top:4px">
      ${[[c.hrv || '–', 'ms', 'HRV'], [c.rhr || '–', 'bpm', 'Tep v klidu'], [fmtHM(c.sleepMin), 'h', 'Spánek']].map(([v, u, l], i) => `
      ${i ? '<span class="divider-v"></span>' : ''}
      <div class="col grow" style="align-items:center"><div class="row baseline gap-4"><span class="d-m num">${v}</span><span class="b-s muted">${u}</span></div><span class="b-s muted">${l}</span></div>`).join('')}
    </div>
  </div>` : `
  <button class="card tap cta-card pad-20" data-act="checkin" type="button" style="align-items:center;text-align:center;gap:14px">
    ${ring(140, 12, 0, 'accent', `<span class="d-l muted">?</span>`)}
    <span class="t-m">Jak ses dnes vyspal?</span>
    <span class="b-s muted">Odpověz na pár otázek a spočítáme tvoji připravenost k tréninku.</span>
    <span class="btn primary">Ranní check-in</span>
  </button>`}

  <div class="card" style="gap:14px">
    <div class="row between">
      <div class="row gap-10"><span class="chip-ico bg-violet">${icon('moon', 's18')}</span>
        <div class="col"><span class="t-s">Spánek</span><span class="b-s muted" style="font-size:11px">${c ? `${esc(c.bed)} – ${esc(c.wake)} · kvalita ${c.quality}/5` : 'Posledních 7 dní'}</span></div></div>
      <div class="row baseline gap-4"><span class="d-m num">${c ? fmtHM(c.sleepMin) : avg ? fmtDec(avg, 1) : '–'}</span><span class="b-s muted">h</span></div>
    </div>
    <div class="bars">
      <div class="goal" style="bottom:${8 / maxH * 92 + 20}px"></div>
      ${sleepDays.map((x, i) => `<div class="b violet ${i === 6 ? 'hi' : ''}"><span class="v">${x.h ? fmtDec(x.h, 1) : ''}</span><i style="height:${Math.round(x.h / maxH * 92)}px"></i><span class="x">${dayShort(x.d)}</span></div>`).join('')}
    </div>
    <div class="row between b-s muted"><span>Průměr ${avg ? fmtDec(avg, 1) + ' h' : '–'}</span><span>Cíl 8 h</span></div>
  </div>

  ${weightCard()}

  <div class="metric-row">
    <div class="card metric">
      <div class="top"><span class="chip-ico bg-orange">${icon('bolt', 's20')}</span><span class="b-s accent">${c ? soreTxt[c.soreness - 1] : '—'}</span></div>
      <span class="b-s muted">Svalová únava</span>
      <div class="row baseline gap-4"><span class="d-m num">${c ? Math.round((c.soreness - 1) / 4 * 100) : '–'}</span><span class="b-s muted">%</span></div>
    </div>
    <div class="card metric">
      <div class="top"><span class="chip-ico bg-blue">${icon('dumbbell', 's20')}</span><span class="b-s ${load.status === 'Vysoká' ? 'c-red' : 'accent'}">${load.status}</span></div>
      <span class="b-s muted">Zátěž 7 dní</span>
      <div class="row baseline gap-4"><span class="d-m num">${fmtInt(load.acute)}</span><span class="b-s muted">body</span></div>
    </div>
  </div>

  <div class="rec-card">
    <span class="chip-ico">${icon('bolt', 's20')}</span>
    <div class="col gap-2 grow"><span class="t-s">Doporučení trenéra</span><span class="b-s muted">${esc(rec)}</span></div>
  </div>
  <p class="b-s muted" style="margin:-6px 8px 0;text-align:center">Zátěž = minuty tréninku × náročnost (1–10) za posledních 7 dní.</p>`;
}

/** Karta tělesné váhy s vývojem za poslední měsíc. */
function weightCard() {
  const log = weightLog(), last = log[log.length - 1];
  const from = dateKey(addDays(new Date(), -30)), pts = log.filter(x => x.key >= from);
  const head = (sub, val) => `<div class="row between">
      <div class="row gap-10"><span class="chip-ico bg-teal">${icon('scale', 's18')}</span>
        <div class="col"><span class="t-s">Tělesná váha</span><span class="b-s muted" style="font-size:11px">${sub}</span></div></div>${val}</div>`;
  if (!last) return `<button class="card tap" data-act="weight" type="button">${head('Zapiš ji v ranním check-inu nebo tady', icon('plus', 's20 accent'))}</button>`;
  const diff = pts.length > 1 ? last.kg - pts[0].kg : null;
  return `<button class="card tap" data-act="weight" type="button" style="gap:14px">
    ${head(last.key === dateKey() ? 'Dnes' : fmtDateShort(parseKey(last.key)), `<div class="row baseline gap-4"><span class="d-m num">${fmtDec(last.kg, 1)}</span><span class="b-s muted">kg</span></div>`)}
    ${pts.length > 1 ? weightLine(pts) : ''}
    <div class="row between b-s muted"><span>${diff === null ? 'Vývoj uvidíš po dvou zápisech' : `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${fmtDec(Math.abs(diff), 1)} kg od ${fmtDateShort(parseKey(pts[0].key))}`}</span>${goalKg() ? `<span>Cíl ${fmtDec(goalKg(), 1)} kg</span>` : ''}</div>
  </button>`;
}
const goalKg = () => { const g = getState().goal; return g && typeKey(g) === 'weight' ? g.goal : null; };

function weightLine(pts) {
  const W = 300, H = 96, t = k => parseKey(k).getTime(), a = t(pts[0].key), b = t(pts[pts.length - 1].key), g = goalKg();
  const vals = pts.map(p => p.kg), mid = vals[vals.length - 1], show = g && Math.abs(g - mid) <= 6;
  if (show) vals.push(g);
  let lo = Math.min(...vals), hi = Math.max(...vals); if (hi - lo < 1) { const m = (hi + lo) / 2; lo = m - 0.5; hi = m + 0.5; }
  const x = k => 5 + (t(k) - a) / (b - a || 1) * (W - 10), y = v => 10 + (hi - v) / (hi - lo) * (H - 20);
  const last = pts[pts.length - 1];
  return `<svg class="weight-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vývoj váhy: ${fmtDec(pts[0].kg, 1)} až ${fmtDec(last.kg, 1)} kg">
    ${show ? `<line x1="0" x2="${W}" y1="${y(g)}" y2="${y(g)}" stroke="var(--accent)" stroke-opacity=".5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}
    <polyline points="${pts.map(p => `${x(p.key).toFixed(1)},${y(p.kg).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--teal)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${x(last.key)}" cy="${y(last.kg)}" r="4.5" fill="var(--teal)" stroke="var(--surface)" stroke-width="2"/></svg>`;
}

const okWeight = kg => kg >= 30 && kg <= 250;

function openWeight() {
  openSheet({
    title: 'Tělesná váha', eyebrow: 'Nejpřesnější je ráno, před jídlem',
    render: () => {
      const log = weightLog().reverse(), w = getState().weights[dateKey()];
      return `<div class="fields" style="align-items:flex-end">
        <label class="field"><span>Dnešní váha (kg)</span><input class="input num" id="w-kg" type="number" inputmode="decimal" step="0.1" value="${w || ''}" placeholder="${fmtDec(lastWeight()?.kg ?? profile().weight, 1)}"></label>
        <button class="btn primary" data-act="save" type="button" style="height:48px;flex:none">Uložit</button></div>
      ${log.length ? `<div class="card" style="gap:0;padding:4px 14px">${log.slice(0, 30).map(x => `<div class="setting-row" style="padding:8px 4px"><span class="b-m muted grow">${fmtDateShort(parseKey(x.key))}</span><span class="t-s num">${fmtDec(x.kg, 1)} kg</span>
        <button class="icon-btn sm" data-act="del" data-key="${x.key}" type="button" aria-label="Smazat zápis z ${fmtDateShort(parseKey(x.key))}">${icon('trash', 's16')}</button></div>`).join('')}</div>` : ''}`;
    },
    actions: {
      save(_, sh) {
        const kg = +num(sh.el.querySelector('#w-kg').value, 0).toFixed(1);
        if (!okWeight(kg)) return toast('Zkontroluj váhu.');
        update(s => { setWeight(s, dateKey(), kg); stampTargets(); });
        sh.close(); toast(`Váha uložena: ${fmtDec(kg, 1)} kg`);
      },
      del(el, sh) {
        update(s => { delete s.weights[el.dataset.key]; const l = lastWeight(); if (l && s.profile) s.profile.weight = l.kg; stampTargets(); });
        sh.rerender();
      },
    },
  });
}

function minutesBetween(bed, wake) {
  const [bh, bm] = bed.split(':').map(Number), [wh, wm] = wake.split(':').map(Number);
  let m = (wh * 60 + wm) - (bh * 60 + bm);
  if (m <= 0) m += 1440;
  return m;
}

export function openCheckin() {
  const key = dateKey(), s = getState();
  const prevKey = Object.keys(s.checkins).sort().pop();
  const base = s.checkins[key] || { ...(prevKey ? s.checkins[prevKey] : {}), quality: 3, soreness: 2, energy: 3 };
  const st = { bed: base.bed || '23:00', wake: base.wake || '7:00', quality: base.quality || 3, soreness: base.soreness || 2, energy: base.energy || 3, kg: s.weights[key] || '' };
  const scale = (name, val, labels) => `<div class="col gap-8"><div class="row between"><span class="t-s">${labels[0]}</span><span class="b-s muted">${labels[1]}</span></div>
    <div class="scale">${[1, 2, 3, 4, 5].map(v => `<button class="${v === val ? 'sel' : ''}" data-act="set" data-k="${name}" data-v="${v}" type="button">${v}</button>`).join('')}</div></div>`;
  openSheet({
    title: 'Ranní check-in', eyebrow: 'Zabere 30 sekund',
    render: () => `
      <div class="fields">
        <label class="field"><span>Usnul jsem</span><input class="input num" id="ci-bed" type="time" value="${st.bed.padStart(5, '0')}"></label>
        <label class="field"><span>Vstal jsem</span><input class="input num" id="ci-wake" type="time" value="${st.wake.padStart(5, '0')}"></label>
      </div>
      <label class="field"><span>Váha těla v kg (volitelné)</span><input class="input num" id="ci-kg" type="number" inputmode="decimal" step="0.1" value="${st.kg}" placeholder="Naposledy ${fmtDec(lastWeight()?.kg ?? profile().weight, 1)}"></label>
      ${scale('quality', st.quality, ['Kvalita spánku', '1 = špatná · 5 = výborná'])}
      ${scale('soreness', st.soreness, ['Svalová únava', '1 = žádná · 5 = velká'])}
      ${scale('energy', st.energy, ['Energie', '1 = vyčerpaný · 5 = plný síly'])}
      <div class="fields">
        <label class="field"><span>Tep v klidu (volitelné)</span><input class="input num" id="ci-rhr" type="number" inputmode="numeric" placeholder="bpm" value="${st.rhr ?? (base.rhr || '')}"></label>
        <label class="field"><span>HRV (volitelné)</span><input class="input num" id="ci-hrv" type="number" inputmode="numeric" placeholder="ms" value="${st.hrv ?? (s.checkins[key]?.hrv || '')}"></label>
      </div>
      <p class="b-s muted" style="margin:-6px 0 0">Tep v klidu si změř hned po probuzení (15 s × 4). HRV ukazují chytré hodinky.</p>
      <button class="btn primary full" data-act="save" type="button">Uložit check-in</button>`,
    actions: {
      set(el, sh) { st.bed = sh.el.querySelector('#ci-bed').value; st.wake = sh.el.querySelector('#ci-wake').value; st.kg = sh.el.querySelector('#ci-kg').value; st.rhr = sh.el.querySelector('#ci-rhr').value; st.hrv = sh.el.querySelector('#ci-hrv').value; st[el.dataset.k] = +el.dataset.v; sh.rerender(); },
      save(_, sh) {
        const bed = sh.el.querySelector('#ci-bed').value, wake = sh.el.querySelector('#ci-wake').value;
        if (!bed || !wake) return toast('Vyplň čas usnutí a probuzení.');
        const rhr = Math.round(num(sh.el.querySelector('#ci-rhr').value, 0)), hrv = Math.round(num(sh.el.querySelector('#ci-hrv').value, 0));
        const rawKg = sh.el.querySelector('#ci-kg').value.trim(), kg = +num(rawKg, 0).toFixed(1);
        if (rawKg && !okWeight(kg)) return toast('Zkontroluj váhu.');
        const strip = t => t.replace(/^0(\d)/, '$1');
        update(s2 => { if (rawKg) { setWeight(s2, key, kg); stampTargets(); } s2.checkins[key] = { bed: strip(bed), wake: strip(wake), sleepMin: minutesBetween(bed, wake), quality: st.quality, soreness: st.soreness, energy: st.energy, rhr: rhr > 25 && rhr < 130 ? rhr : null, hrv: hrv > 5 && hrv < 250 ? hrv : null }; });
        sh.close();
        const r = readiness(key);
        toast(`Připravenost: ${r.score} – ${r.label}`);
      },
    },
  });
}

export const actions = { checkin: () => openCheckin(), history: () => openHistory(), weight: () => openWeight() };

