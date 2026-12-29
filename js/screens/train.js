// 02 — Trénink: výběr aktivity, start, historie a detail tréninku.
import { getState, update } from '../store.js';
import { profile, TYPES, typeOf, fmtInt, fmtKm, fmtDec, fmtDurShort, fmtDur, fmtPace, fmtDateShort, fmtClock, ZONES, zoneFor } from '../calc.js';
import { esc, icon, openSheet, confirmSheet, toast } from '../ui.js';
import { hr, connectHr, nav } from '../services.js';
import { createMap, drawSavedRoute } from '../map.js';
import * as W from '../workout.js';
import { SIM } from '../sensors.js';
import { openHealthSheet } from './watch.js';

let selType = null;

const speedStr = w => w.type === 'bike'
  ? { v: fmtDec(w.distance / 1000 / (w.duration / 3.6e6) || 0, 1), u: 'km/h', l: 'Rychlost' }
  : { v: fmtPace(w.duration / 1000 / (w.distance / 1000)), u: '/km', l: 'Tempo' };

export function render() {
  const s = getState(), p = profile();
  if (!selType) selType = p.sport === 'Cyklistika' ? 'bike' : p.sport === 'Posilování' ? 'strength' : 'run';
  const active = W.getActive();
  const t = TYPES[selType];

  return `
  <header class="page-head">
    <div class="col gap-2"><span class="b-s muted">Záznam aktivity</span><span class="t-l">Trénink</span></div>
    ${SIM || navigator.bluetooth
      ? `<button class="icon-btn ${hr.connected ? 'lime' : ''}" data-act="hr" type="button" aria-label="Tepový pás">${icon('heart', 's20')}</button>`
      : `<button class="icon-btn" data-act="watch" type="button" aria-label="Data z hodinek">${icon('watch', 's20')}</button>`}
  </header>

  ${active ? `
  <button class="workout-card" data-act="live" type="button" style="border:0;text-align:left">
    <div class="row between"><span class="lbl">Probíhá · ${TYPES[active.type].label}</span><span class="pill dark">${active.paused ? 'Pozastaveno' : 'Živě'}</span></div>
    <div class="row between"><span class="title num">${fmtDur(W.elapsed())}</span><span class="play">${icon('chevron', 's22')}</span></div>
  </button>` : `
  <div class="type-grid">
    ${Object.entries(TYPES).filter(([, v]) => !v.hidden).map(([k, v]) => `
    <button class="type-card ${k === selType ? 'sel' : ''}" data-act="type" data-type="${k}" type="button">
      <span class="chip-ico bg-surface2">${icon(v.icon, 's20')}</span>
      <span class="col gap-2"><span class="t-s">${v.label}</span><span class="b-s muted">${v.gps ? 'GPS trasa a tempo' : 'Čas, kalorie, tep'}</span></span>
    </button>`).join('')}
  </div>

  ${SIM || navigator.bluetooth ? `
  <div class="card">
    <div class="row gap-12">
      <span class="chip-ico ${hr.connected ? 'bg-red' : 'bg-surface2'}">${icon('heart', 's20')}</span>
      <div class="col gap-2 grow"><span class="t-s">Tepový pás</span>
        <span class="b-s muted">${hr.connected ? `${esc(hr.name)} · ${hr.bpm || '–'} bpm` : 'Volitelné – Bluetooth hrudní pás nebo hodinky'}</span></div>
      <button class="btn secondary sm" data-act="hr" type="button">${hr.connected ? 'Odpojit' : 'Připojit'}</button>
    </div>
  </div>` : ''}
  <div class="card">
    <div class="row gap-12">
      <span class="chip-ico bg-teal">${icon('watch', 's20')}</span>
      <div class="col gap-2 grow"><span class="t-s">Apple Watch a Garmin</span>
        <span class="b-s muted">Načti z hodinek tréninky, kalorie, tep a trasy</span></div>
      <button class="btn secondary sm" data-act="watch" type="button">Načíst</button>
    </div>
  </div>

  <button class="btn primary full" data-act="start" type="button" style="height:58px;border-radius:29px;font-size:16px">${icon('play', 's20')}Začít trénink · ${t.label}</button>
  <p class="b-s muted" style="margin:-8px 8px 0;text-align:center">${t.gps ? 'Trasa se zaznamenává přes GPS. Nech aplikaci otevřenou – obrazovka zůstane zapnutá.' : 'Měří se čas, kalorie a tep z pásu.'}</p>`}

  <div class="section-head"><span class="t-m">Poslední tréninky</span><span class="b-s muted">${s.workouts.length}</span></div>
  ${s.workouts.length ? `<div class="list">${s.workouts.slice(0, 30).map(rowHtml).join('')}</div>` : `
  <div class="card empty">${icon('dumbbell')}<span class="b-m">Zatím žádný trénink.<br>Vyber aktivitu a začni.</span></div>`}`;
}

export function rowHtml(w) {
  const t = typeOf(w);
  return `<button class="list-row" data-act="workout" data-id="${w.id}" type="button">
    <span class="chip-ico lg bg-${t.color === 'accent' ? 'accent' : t.color}">${icon(t.icon, 's22')}</span>
    <div class="col gap-2 grow"><span class="t-s">${t.label}${w.distance ? ` · ${fmtKm(w.distance)} km` : ''}</span>
      <span class="b-s muted">${fmtDateShort(w.start)}, ${fmtClock(w.start)} · ${fmtDurShort(w.duration)}${w.src === 'health' ? ' · Zdraví' : w.src === 'garmin' ? ' · Garmin' : ''}</span></div>
    <span class="t-s num">${fmtInt(w.kcal)} <span class="b-s muted">kcal</span></span>
  </button>`;
}

export function openWorkoutDetail(id) {
  const w = getState().workouts.find(x => x.id === id);
  if (!w) return;
  let map = null;
  const t = typeOf(w), sp = speedStr(w);
  const stat = (v, u, l) => `<div class="col gap-2"><div class="row baseline gap-4"><span class="d-s num">${v}</span><span class="b-s muted">${u}</span></div><span class="b-s muted">${l}</span></div>`;
  const z = w.avgHr ? zoneFor(w.avgHr) : 0;
  openSheet({
    title: t.label, eyebrow: `${fmtDateShort(w.start)}, ${fmtClock(w.start)}`,
    render: () => `
      ${w.route && w.route.length > 1 ? '<div class="sheet-map" id="detail-map"></div>' : ''}
      <div class="card" style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px 10px">
        ${stat(fmtDur(w.duration), '', 'Čas')}
        ${w.distance ? stat(fmtKm(w.distance), 'km', 'Vzdálenost') : stat(fmtInt(w.kcal), 'kcal', 'Kalorie')}
        ${w.distance ? stat(sp.v, sp.u, sp.l) : stat(w.rpe, '/10', 'Náročnost')}
        ${w.distance ? stat(fmtInt(w.kcal), 'kcal', 'Kalorie') : ''}
        ${w.distance ? stat(fmtInt(w.elev), 'm', 'Převýšení') : ''}
        ${stat(w.steps ? fmtInt(w.steps) : '–', '', 'Kroky')}
        ${w.avgHr ? stat(w.avgHr, 'bpm', 'Průměrný tep') : ''}
        ${w.maxHr ? stat(w.maxHr, 'bpm', 'Maximální tep') : ''}
        ${w.distance ? stat(w.rpe, '/10', 'Náročnost') : ''}
      </div>
      ${z ? `<div class="pill" style="align-self:flex-start">${icon('heart', 's14 c-red')}Převážně zóna ${z} · ${ZONES[z - 1]}</div>` : ''}
      ${w.laps && w.laps.length ? `<div class="card" style="gap:0"><span class="t-s" style="padding-bottom:6px">Úseky</span>
        ${w.laps.map((l, i) => { const prev = w.laps[i - 1] || { elapsed: 0, distance: 0 }; const dd = l.distance - prev.distance, dt = l.elapsed - prev.elapsed;
          return `<div class="setting-row"><span class="t-s grow">${i + 1}. úsek</span><span class="b-s muted">${fmtKm(dd)} km</span><span class="t-s num" style="width:84px;text-align:right">${fmtDur(dt).replace(/^00:/, '')}</span></div>`; }).join('')}</div>` : ''}
      ${w.note ? `<div class="card"><span class="b-s muted">Poznámka</span><span class="b-m">${esc(w.note)}</span></div>` : ''}
      <button class="btn danger full" data-act="del" type="button">${icon('trash', 's18')}Smazat trénink</button>`,
    onMount: sh => {
      const el = sh.el.querySelector('#detail-map');
      if (el) { map?.remove(); map = createMap(el, { interactive: true }); if (map) setTimeout(() => { map.invalidateSize(); drawSavedRoute(map, w.route); }, 60); }
    },
    onClose: () => map?.remove(),
    actions: {
      async del(_, sh) {
        if (await confirmSheet({ title: 'Smazat trénink?', text: 'Trénink a jeho trasa budou trvale odstraněny.', ok: 'Smazat', danger: true })) {
          update(s => { s.workouts = s.workouts.filter(x => x.id !== id); }); sh.close(); toast('Trénink smazán');
        }
      },
    },
  });
}

export const actions = {
  type(el) { selType = el.dataset.type; nav.refresh(); },
  start() { W.start(selType); nav.openLive(); },
  live: () => nav.openLive(),
  workout: el => openWorkoutDetail(el.dataset.id),
  watch: () => openHealthSheet(),
  async hr() { if (hr.connected) hr.disconnect(); else await connectHr(); nav.refresh(); },
};
