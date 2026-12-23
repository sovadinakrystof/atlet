// 04 — Regenerace: ranní check-in, připravenost, spánek, zátěž, doporučení.
import { getState, update, dateKey, addDays, parseKey } from '../store.js';
import { readiness, loadInfo, suggestion, fmtInt, fmtDec, fmtHM, dayShort } from '../calc.js';
import { esc, icon, ring, openSheet, toast, num } from '../ui.js';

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
    <button class="icon-btn" data-act="checkin" type="button" aria-label="Ranní check-in">${icon('calendar', 's20')}</button>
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
  const st = { bed: base.bed || '23:00', wake: base.wake || '7:00', quality: base.quality || 3, soreness: base.soreness || 2, energy: base.energy || 3 };
  const scale = (name, val, labels) => `<div class="col gap-8"><div class="row between"><span class="t-s">${labels[0]}</span><span class="b-s muted">${labels[1]}</span></div>
    <div class="scale">${[1, 2, 3, 4, 5].map(v => `<button class="${v === val ? 'sel' : ''}" data-act="set" data-k="${name}" data-v="${v}" type="button">${v}</button>`).join('')}</div></div>`;
  openSheet({
    title: 'Ranní check-in', eyebrow: 'Zabere 30 sekund',
    render: () => `
      <div class="fields">
        <label class="field"><span>Usnul jsem</span><input class="input num" id="ci-bed" type="time" value="${st.bed.padStart(5, '0')}"></label>
        <label class="field"><span>Vstal jsem</span><input class="input num" id="ci-wake" type="time" value="${st.wake.padStart(5, '0')}"></label>
      </div>
      ${scale('quality', st.quality, ['Kvalita spánku', '1 = špatná · 5 = výborná'])}
      ${scale('soreness', st.soreness, ['Svalová únava', '1 = žádná · 5 = velká'])}
      ${scale('energy', st.energy, ['Energie', '1 = vyčerpaný · 5 = plný síly'])}
      <div class="fields">
        <label class="field"><span>Tep v klidu (volitelné)</span><input class="input num" id="ci-rhr" type="number" inputmode="numeric" placeholder="bpm" value="${base.rhr || ''}"></label>
        <label class="field"><span>HRV (volitelné)</span><input class="input num" id="ci-hrv" type="number" inputmode="numeric" placeholder="ms" value="${s.checkins[key]?.hrv || ''}"></label>
      </div>
      <p class="b-s muted" style="margin:-6px 0 0">Tep v klidu si změř hned po probuzení (15 s × 4). HRV ukazují chytré hodinky.</p>
      <button class="btn primary full" data-act="save" type="button">Uložit check-in</button>`,
    actions: {
      set(el, sh) { st.bed = sh.el.querySelector('#ci-bed').value; st.wake = sh.el.querySelector('#ci-wake').value; st[el.dataset.k] = +el.dataset.v; sh.rerender(); },
      save(_, sh) {
        const bed = sh.el.querySelector('#ci-bed').value, wake = sh.el.querySelector('#ci-wake').value;
        if (!bed || !wake) return toast('Vyplň čas usnutí a probuzení.');
        const rhr = Math.round(num(sh.el.querySelector('#ci-rhr').value, 0)), hrv = Math.round(num(sh.el.querySelector('#ci-hrv').value, 0));
        const strip = t => t.replace(/^0(\d)/, '$1');
        update(s2 => { s2.checkins[key] = { bed: strip(bed), wake: strip(wake), sleepMin: minutesBetween(bed, wake), quality: st.quality, soreness: st.soreness, energy: st.energy, rhr: rhr > 25 && rhr < 130 ? rhr : null, hrv: hrv > 5 && hrv < 250 ? hrv : null }; });
        sh.close();
        const r = readiness(key);
        toast(`Připravenost: ${r.score} – ${r.label}`);
      },
    },
  });
}

export const actions = { checkin: () => openCheckin() };

