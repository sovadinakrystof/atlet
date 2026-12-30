// Kalendář všech dnů: měsíc s regenerací, spánkem, pohybem a stravou; klepnutí na den otevře jeho celý souhrn.
import { getState, dateKey, parseKey, addDays, peekDay, subscribe } from '../store.js';
import { MEALS, dayTotals, targetsFor, readiness, fmtInt, fmtDec, fmtKm, fmtHM, fmtDateLong, fmtMonthYear, fmtDurShort, cap } from '../calc.js';
import { esc, icon, ring, progress, openSheet } from '../ui.js';
import { nav } from '../services.js';
import { rowHtml as workoutRow, openWorkoutDetail } from './train.js';
import { openCheckin } from './recovery.js';
import { showDay } from './food.js';

/** Barva skóre připravenosti – stejné hranice jako slovní hodnocení v calc.js. */
const scoreColor = n => (n >= 80 ? 'accent' : n >= 65 ? 'teal' : n >= 45 ? 'orange' : 'red');
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const grid = (cells, n = cells.length) => `<div class="n100" style="grid-template-columns:repeat(${n},1fr)">${cells.map(([v, l]) => `<div><span class="t-s num" style="white-space:nowrap">${v}</span><span class="b-s muted" style="font-size:11px">${l}</span></div>`).join('')}</div>`;

/** Bez data otevře měsíc, s datem rovnou souhrn daného dne. */
export function openHistory(key = null) {
  const today = dateKey(), st = { key, y: 0, m: 0 };
  const showMonthOf = k => { const d = parseKey(k); st.y = d.getFullYear(); st.m = d.getMonth(); };
  showMonthOf(key || today);
  const to = (sh, k) => { st.key = k; if (k) showMonthOf(k); sh.rerender(); sh.el.scrollTop = 0; };

  const sheet = openSheet({
    title: () => (st.key ? fmtDateLong(parseKey(st.key)) : 'Kalendář'),
    eyebrow: () => (!st.key ? 'Klepni na den a uvidíš celý souhrn' : st.key === today ? 'Souhrn dne · dnes' : st.key === dateKey(addDays(parseKey(today), -1)) ? 'Souhrn dne · včera' : `Souhrn dne · ${parseKey(st.key).getFullYear()}`),
    render: () => (st.key ? dayHtml(st.key, today) : monthHtml(st.y, st.m, today)),
    onClose: () => off(),
    actions: {
      mon(el, sh) { const d = new Date(st.y, st.m + +el.dataset.n, 1); st.y = d.getFullYear(); st.m = d.getMonth(); sh.rerender(); },
      day(el, sh) { to(sh, el.dataset.key); },
      month(_, sh) { to(sh, null); },
      workout(el) { openWorkoutDetail(el.dataset.id); },
      food(_, sh) { const k = st.key; sh.close(); showDay(k); },
      checkin(_, sh) { sh.close(); openCheckin(); },
    },
  });
  // změna dat pod otevřeným souhrnem (např. smazaný trénink) se hned promítne
  const off = subscribe(() => sheet.rerender());
}

function monthHtml(y, m, today) {
  const s = getState(), first = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(), pad = (first.getDay() + 6) % 7;
  const days = Array.from({ length: n }, (_, i) => {
    const k = dateKey(new Date(y, m, i + 1));
    if (k > today) return { k, d: i + 1 };
    return { k, d: i + 1, t: dayTotals(k), r: readiness(k), goal: targetsFor(k).kcal };
  });
  const past = days.filter(x => x.t), scores = past.filter(x => x.r).map(x => x.r.score), sleep = past.filter(x => x.r).map(x => x.r.checkin.sleepMin);
  const eaten = past.filter(x => x.t.kcal).map(x => x.t.kcal), workouts = past.reduce((a, x) => a + x.t.workouts.length, 0);
  const bar = (c, v) => `<i><b style="width:${Math.min(100, Math.max(0, v * 100))}%;background:var(--${c})"></b></i>`;
  const cell = x => {
    if (!x.t) return `<button class="cal-day hist" type="button" disabled><span class="t-s num">${x.d}</span></button>`;
    const move = x.t.workouts.length ? 1 : x.t.steps / s.settings.stepGoal, sl = x.r ? x.r.checkin.sleepMin / 480 : 0;
    const label = [`${x.d}. ${m + 1}.`, x.r && `připravenost ${x.r.score}, spánek ${fmtHM(x.r.checkin.sleepMin)} h`, x.t.steps && `${fmtInt(x.t.steps)} kroků`, x.t.workouts.length && 'trénink', x.t.kcal && `přijato ${fmtInt(x.t.kcal)} kcal`].filter(Boolean).join(', ');
    return `<button class="cal-day hist ${x.k === today ? 'today' : ''}" data-act="day" data-key="${x.k}" type="button" aria-label="${label}">
      <span class="b-s num muted">${x.d}</span><span class="sc num ${x.r ? `c-${scoreColor(x.r.score)}` : 'muted'}">${x.r ? x.r.score : '–'}</span>
      <span class="tri">${bar('violet', sl)}${bar('blue', move)}${bar('orange', x.t.kcal / x.goal)}</span></button>`;
  };
  return `
    <div class="week-nav">
      <button class="icon-btn sm" data-act="mon" data-n="-1" type="button" aria-label="Předchozí měsíc">${icon('back', 's18')}</button>
      <span class="t-s">${cap(fmtMonthYear(first))}</span>
      <button class="icon-btn sm" data-act="mon" data-n="1" type="button" aria-label="Další měsíc" ${dateKey(new Date(y, m + 1, 1)) > today ? 'disabled' : ''}>${icon('chevron', 's18')}</button>
    </div>
    <div class="cal">${['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(d => `<span class="b-s muted" style="text-align:center">${d}</span>`).join('')}${'<span></span>'.repeat(pad)}${days.map(cell).join('')}</div>
    <div class="legend b-s muted"><span><b>86</b>Skóre regenerace</span><span><i style="background:var(--violet)"></i>Spánek</span><span><i style="background:var(--blue)"></i>Pohyb</span><span><i style="background:var(--orange)"></i>Strava</span></div>
    ${grid([[scores.length ? fmtInt(mean(scores)) : '–', 'ø skóre'], [sleep.length ? `${fmtHM(mean(sleep))} h` : '–', 'ø spánek'], [workouts, 'tréninků'], [eaten.length ? fmtInt(mean(eaten)) : '–', 'ø kcal']])}
    <p class="b-s muted" style="margin:0">Proužky ukazují, kolik jsi splnil z cíle: 8 hodin spánku, kroky (den s tréninkem je plný) a kalorie.</p>`;
}

function dayHtml(key, today) {
  const s = getState(), t = dayTotals(key), d = peekDay(key), g = targetsFor(key), r = readiness(key), c = r?.checkin;
  const isToday = key === today, step = n => dateKey(addDays(parseKey(key), n)), kg = s.weights?.[key];
  const dist = t.workouts.reduce((a, w) => a + (w.distance || 0), 0), stepGoal = s.settings.stepGoal;
  const head = (ic, color, title, right = '') => `<div class="row between"><div class="row gap-10"><span class="chip-ico bg-${color}">${icon(ic, 's18')}</span><span class="t-m">${title}</span></div>${right}</div>`;
  const meals = MEALS.map(m => ({ ...m, items: d.meals[m.key] || [] })).filter(m => m.items.length);
  const moved = t.steps || t.burned || t.workouts.length;
  return `
    <div class="week-nav">
      <button class="icon-btn sm" data-act="day" data-key="${step(-1)}" type="button" aria-label="Předchozí den">${icon('back', 's18')}</button>
      <button class="week-label" data-act="month" type="button">${icon('calendar', 's16')}<span>Celý měsíc</span></button>
      <button class="icon-btn sm" data-act="day" data-key="${step(1)}" type="button" aria-label="Další den" ${isToday ? 'disabled' : ''}>${icon('chevron', 's18')}</button>
    </div>

    <div class="card" style="gap:16px">
      ${head('moon', 'violet', 'Regenerace a spánek')}
      ${r ? `<div class="row gap-18">
        ${ring(104, 10, r.score / 100, scoreColor(r.score), `<span class="d-l num">${r.score}</span><span class="b-s muted" style="font-size:11px">z 100</span>`)}
        <div class="col gap-4 grow"><span class="t-s">${esc(r.label)}</span>
          <div class="row baseline gap-4"><span class="d-m num">${fmtHM(c.sleepMin)}</span><span class="b-s muted">h spánku</span></div>
          <span class="b-s muted">${c.bed && c.wake ? `${esc(c.bed)} – ${esc(c.wake)}` : ''}${c.quality ? `${c.bed && c.wake ? ' · ' : ''}kvalita ${c.quality}/5` : ''}</span></div>
      </div>
      ${grid([[c.hrv ? `${c.hrv} ms` : '–', 'HRV'], [c.rhr ? `${c.rhr}` : '–', 'tep v klidu'], [c.soreness ? `${c.soreness}/5` : '–', 'únava'], [c.energy ? `${c.energy}/5` : '–', 'energie']])}`
      : `<span class="b-m muted">${isToday ? 'Dnes ještě nemáš ranní check-in.' : 'Ten den chybí ranní check-in, proto neznám skóre ani spánek.'}</span>
        ${isToday ? '<button class="btn secondary sm full" data-act="checkin" type="button">Vyplnit check-in</button>' : ''}`}
      ${kg ? `<div class="row between"><span class="row gap-10 b-m muted">${icon('scale', 's18')}Váha</span><span class="t-s num">${fmtDec(kg, 1)} kg</span></div>` : ''}
    </div>

    <div class="card" style="gap:16px">
      ${head('run', 'blue', 'Pohyb')}
      ${moved ? `<div class="col gap-8"><div class="row between"><div class="row baseline gap-6"><span class="d-m num">${fmtInt(t.steps)}</span><span class="b-s muted">/ ${fmtInt(stepGoal)} kroků</span></div><span class="b-s num c-blue">${Math.round(t.steps / stepGoal * 100)} %</span></div>${progress(t.steps / stepGoal, 'blue', 'h8')}</div>
      ${grid([[fmtInt(t.burned), 'kcal spáleno'], [t.activeMs ? fmtDurShort(t.activeMs) : '–', 'trénink'], [dist ? `${fmtKm(dist, 1)} km` : '–', 'vzdálenost']])}`
      : `<span class="b-m muted">${isToday ? 'Dnes zatím žádný zaznamenaný pohyb.' : 'Ten den není zaznamenaný žádný pohyb.'}</span>`}
    </div>
    ${t.workouts.length ? `<div class="list">${t.workouts.map(workoutRow).join('')}</div>` : ''}

    <div class="card" style="gap:16px">
      ${head('food', 'orange', 'Strava')}
      ${t.kcal ? `<div class="col gap-8"><div class="row between"><div class="row baseline gap-6"><span class="d-m num">${fmtInt(t.kcal)}</span><span class="b-s muted">/ ${fmtInt(g.kcal)} kcal</span></div><span class="b-s num ${t.kcal > g.kcal * 1.05 ? 'c-red' : 'muted'}">${t.kcal <= g.kcal ? `${fmtInt(g.kcal - t.kcal)} pod cílem` : `${fmtInt(t.kcal - g.kcal)} nad cílem`}</span></div>${progress(t.kcal / g.kcal, t.kcal > g.kcal * 1.05 ? 'red' : 'accent', 'h8')}</div>
      <div class="row gap-12">${[['Bílkoviny', t.protein, g.protein, 'blue'], ['Sacharidy', t.carbs, g.carbs, 'orange'], ['Tuky', t.fat, g.fat, 'violet']].map(([l, v, x, col]) => `
        <div class="col gap-6 grow"><span class="b-s muted">${l}</span><span class="t-s num" style="font-size:14px;white-space:nowrap">${fmtInt(v)} / ${fmtInt(x)} g</span>${progress(x ? v / x : 0, col)}</div>`).join('')}</div>
      <div class="col">${meals.map(m => `<div class="hist-meal"><div class="row between"><span class="t-s">${m.label}</span><span class="t-s num">${fmtInt(m.items.reduce((a, x) => a + x.kcal, 0))} kcal</span></div><span class="b-s muted">${esc(m.items.map(x => x.name).join(', '))}</span></div>`).join('')}</div>`
      : `<span class="b-m muted">${isToday ? 'Dnes zatím nemáš zapsané jídlo.' : 'Ten den není zapsané žádné jídlo.'}</span>`}
      <div class="row between"><span class="row gap-10 b-m muted">${icon('drop', 's18')}Voda</span><span class="t-s num">${fmtDec(d.water / 1000, 1)} / ${fmtDec(s.settings.waterGoal / 1000, 1)} l</span></div>
      <button class="btn secondary sm full" data-act="food" type="button">${t.kcal ? 'Upravit ve Stravě' : 'Zapsat jídlo'}</button>
    </div>`;
}
