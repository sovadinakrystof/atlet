// 01 — Přehled
import { getState, dateKey, addDays, peekDay, update } from '../store.js';
import { profile, initials, firstName, dayTotals, readiness, suggestion, kcalGoal, macroGoals, TYPES, typeOf, fmtInt, fmtDec, fmtKm, fmtDurShort, fmtDateLong, fmtHM, dayShort } from '../calc.js';
import { esc, icon, ring, progress, openSheet, avatar } from '../ui.js';
import { steps, enableStepCounting, disableStepCounting, nav } from '../services.js';
import * as W from '../workout.js';
import { openCheckin } from './recovery.js';
import { openWorkoutDetail } from './train.js';
import { openHistory } from './history.js';

export function render() {
  const s = getState(), p = profile(), key = dateKey();
  const t = dayTotals(key), y = dayTotals(dateKey(addDays(new Date(), -1)));
  const r = readiness(key);
  const goal = s.settings.stepGoal;
  const counting = s.settings.stepCounting;
  const needsTap = counting && !steps.running;
  const kcalTrend = y.burned > 0 ? Math.round((t.burned / y.burned - 1) * 100) : null;
  const sug = suggestion(r?.score);
  const kg = kcalGoal(), mg = macroGoals();
  const active = W.getActive();

  return `
  <header class="page-head">
    <div class="row gap-12" style="min-width:0">
      ${avatar(p)}
      <div class="col gap-2" style="min-width:0">
        <button class="date-btn" data-act="history" type="button" aria-label="${fmtDateLong()}, otevřít kalendář">${fmtDateLong()}${icon('chevron', 's14')}</button>
        <span class="t-m ellipsis" style="font-size:21px">Ahoj, ${esc(firstName(p.name))}</span>
      </div>
    </div>
    <div class="row gap-10">
      <button class="icon-btn wide-only" data-act="history" type="button" aria-label="Kalendář">${icon('calendar', 's20')}</button>
      <button class="icon-btn" data-act="checkin" type="button" aria-label="Ranní check-in">${icon('bell', 's20')}${r ? '' : '<i class="badge-dot"></i>'}</button>
    </div>
  </header>

  ${r ? `
  <button class="card tap row gap-18" data-act="recovery" type="button" style="flex-direction:row;align-items:center">
    ${ring(104, 10, r.score / 100, 'accent', `<span class="d-l num">${r.score}</span><span class="b-s muted" style="font-size:11px">z 100</span>`)}
    <div class="col gap-6 grow">
      <span class="lbl accent">Připravenost</span>
      <span class="t-m">${esc(r.label)}</span>
      <span class="b-s muted">${esc(r.text)}</span>
      <div class="row gap-6 wrap" style="padding-top:4px">
        ${r.checkin.hrv ? `<span class="pill">${icon('heart', 's14 c-red')}HRV ${r.checkin.hrv} ms</span>` : ''}
        <span class="pill">${icon('moon', 's14 c-violet')}${fmtHM(r.checkin.sleepMin)} h</span>
      </div>
    </div>
  </button>` : `
  <button class="card tap cta-card" data-act="checkin" type="button">
    <div class="row gap-12">
      <span class="chip-ico bg-accent">${icon('moon', 's20')}</span>
      <div class="col gap-2 grow"><span class="lbl accent">Ranní check-in</span><span class="t-s">Jak ses vyspal?</span></div>
      ${icon('chevron', 's20 muted')}
    </div>
    <span class="b-s muted">Za 30 sekund spočítáme tvoji připravenost a doporučíme ideální trénink.</span>
  </button>`}

  <div class="metric-row">
    <button class="card metric tap" data-act="steps" type="button">
      <div class="top"><span class="chip-ico bg-blue">${icon('steps', 's20')}</span>
        <span class="b-s num ${counting ? 'c-blue' : 'muted'}">${needsTap ? 'Klepni' : counting ? `${Math.round(t.steps / goal * 100)} %` : 'Vypnuto'}</span></div>
      <span class="b-s muted">Kroky</span>
      <div class="row baseline gap-4"><span class="d-m num">${fmtInt(t.steps)}</span><span class="b-s muted">/ ${fmtInt(goal)}</span></div>
    </button>
    <button class="card metric tap" data-act="food" type="button">
      <div class="top"><span class="chip-ico bg-orange">${icon('flame', 's20')}</span>
        <span class="b-s num ${kcalTrend === null ? 'muted' : 'accent'}">${kcalTrend === null ? '—' : `${kcalTrend > 0 ? '+' : kcalTrend < 0 ? '−' : ''}${Math.abs(kcalTrend)} %`}</span></div>
      <span class="b-s muted">Spálené kalorie</span>
      <div class="row baseline gap-4"><span class="d-m num">${fmtInt(t.burned)}</span><span class="b-s muted">kcal</span></div>
    </button>
  </div>

  <div class="section-head"><span class="t-m">Dnešní plán</span><button class="link" data-act="train" type="button">Trénink</button></div>
  ${active ? `
  <button class="workout-card tap" data-act="live" type="button" style="border:0;text-align:left">
    <div class="row between"><span class="lbl">Probíhá · ${TYPES[active.type].label}</span><span class="pill dark">${active.paused ? 'Pozastaveno' : 'Živě'}</span></div>
    <div class="row between gap-12"><div class="col gap-2"><span class="title">${fmtKm(active.distance)} km</span><span class="b-s">Klepni pro návrat ke sledování</span></div>
    <span class="play">${icon('chevron', 's22')}</span></div>
  </button>` : `
  <div class="workout-card">
    <div class="row between"><span class="lbl">${esc(sug.tag)}${r ? '' : ' · bez check-inu'}</span><span class="pill dark">Zóna ${sug.zone}</span></div>
    <div class="row between gap-12">
      <div class="col gap-2"><span class="title">${esc(sug.title)}</span><span class="b-s">${esc(sug.sub)}</span></div>
      <button class="play" data-act="startPlan" data-type="${sug.type}" type="button" aria-label="Začít trénink">${icon('play', 's22')}</button>
    </div>
    <div class="row gap-16">
      <span class="meta-item">${icon('clock', 's16')}${sug.min} min</span>
      ${sug.km ? `<span class="meta-item">${icon('map', 's16')}${fmtKm(sug.km * 1000, 1)} km</span>` : ''}
      <span class="meta-item">${icon('flame', 's16')}${fmtInt(sug.kcal)} kcal</span>
    </div>
  </div>`}
  ${t.workouts.length ? `<div class="list">${t.workouts.map(w => `
    <button class="list-row" data-act="workout" data-id="${w.id}" type="button">
      <span class="chip-ico bg-accent">${icon('check', 's20')}</span>
      <div class="col gap-2 grow"><span class="t-s">Hotovo: ${typeOf(w).label}</span><span class="b-s muted">${fmtDurShort(w.duration)}${w.distance ? ` · ${fmtKm(w.distance)} km` : ''}</span></div>
      <span class="t-s num">${fmtInt(w.kcal)} kcal</span>
    </button>`).join('')}</div>` : ''}

  <div class="section-head"><span class="t-m">Výživa dnes</span><button class="link" data-act="food" type="button">Detail</button></div>
  <button class="card tap" data-act="food" type="button" style="gap:14px">
    <div class="row between">
      <div class="row baseline gap-6"><span class="d-m num">${fmtInt(t.kcal)}</span><span class="b-s muted">/ ${fmtInt(kg)} kcal</span></div>
      <span class="pill soft">${kg - t.kcal >= 0 ? `Zbývá ${fmtInt(kg - t.kcal)} kcal` : `Nad cílem ${fmtInt(t.kcal - kg)} kcal`}</span>
    </div>
    ${progress(t.kcal / kg, 'accent', 'h8')}
    <div class="row gap-12">
      ${[['Bílkoviny', t.protein, mg.protein, 'blue'], ['Sacharidy', t.carbs, mg.carbs, 'orange'], ['Tuky', t.fat, mg.fat, 'violet']].map(([l, v, g, c]) => `
      <div class="col gap-6 grow"><span class="b-s muted">${l}</span><span class="t-s num" style="font-size:14px">${fmtInt(v)} / ${fmtInt(g)} g</span>${progress(v / g, c)}</div>`).join('')}
    </div>
  </button>`;
}

function openStepsSheet() {
  const sheet = openSheet({
    title: 'Kroky', eyebrow: 'Počítání z akcelerometru',
    render: () => {
      const s = getState(), goal = s.settings.stepGoal;
      const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(new Date(), i - 6); return { d, v: peekDay(dateKey(d)).steps }; });
      const max = Math.max(goal, ...days.map(x => x.v)) || 1;
      return `
      <div class="card"><div class="bars">
        <div class="goal" style="bottom:${(goal / max) * 92 + 20}px"></div>
        ${days.map((x, i) => `<div class="b ${i === 6 ? 'hi' : ''}"><span class="v">${x.v ? fmtDec(x.v / 1000, 1) + 'k' : ''}</span><i style="height:${Math.round(x.v / max * 92)}px;${x.v >= goal ? 'background:var(--accent)' : ''}"></i><span class="x">${dayShort(x.d)}</span></div>`).join('')}
      </div></div>
      <label class="setting-row" style="cursor:pointer">
        <span class="chip-ico bg-blue">${icon('steps', 's20')}</span>
        <span class="col gap-2 grow"><span class="t-s">Počítat kroky</span><span class="b-s muted">Funguje, když je aplikace otevřená.</span></span>
        <input type="checkbox" class="switch" data-act="toggle" ${s.settings.stepCounting ? 'checked' : ''}>
      </label>
      <label class="field"><span>Denní cíl kroků</span><input class="input num" id="step-goal" type="number" inputmode="numeric" min="1000" step="500" value="${goal}"></label>
      <button class="btn primary full" data-act="save" type="button">Uložit</button>`;
    },
    actions: {
      async toggle(el) { if (el.checked) { if (!(await enableStepCounting())) el.checked = false; } else disableStepCounting(); },
      save(_, sh) {
        const v = parseInt(sh.el.querySelector('#step-goal').value, 10);
        if (v >= 500) update(s => { s.settings.stepGoal = v; });
        sh.close();
      },
    },
  });
  return sheet;
}

export const actions = {
  checkin: () => openCheckin(),
  history: () => openHistory(),
  recovery: () => nav.go('recovery'),
  train: () => nav.go('train'),
  food: () => nav.go('food'),
  live: () => nav.openLive(),
  workout: el => openWorkoutDetail(el.dataset.id),
  startPlan: el => { W.start(el.dataset.type); nav.openLive(); },
  async steps() {
    const s = getState().settings;
    if (!s.stepCounting) { if (await enableStepCounting()) return; }
    else if (!steps.running) { await enableStepCounting(); return; }
    openStepsSheet();
  },
};
