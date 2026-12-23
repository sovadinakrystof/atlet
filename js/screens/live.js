// 02 — Živé sledování tréninku (mapa, čas, tempo, tep, ovládání).
import { TYPES, ZONES, zoneFor, fmtDur, fmtKm, fmtDec, fmtInt, fmtPace } from '../calc.js';
import { esc, icon, openSheet, confirmSheet, toast } from '../ui.js';
import { hr, connectHr, bus } from '../services.js';
import { createMap, segments, routeStyle } from '../map.js';
import * as W from '../workout.js';

let map = null, line = null, me = null, timer = null, unsubs = [], follow = true, onClose = null;
const $ = id => document.getElementById(id);

export function isOpen() { return !$('live').hidden; }

export function openLive(closeCb) {
  const a = W.getActive();
  if (!a) return;
  onClose = closeCb;
  const el = $('live');
  const t = TYPES[a.type];
  el.hidden = false;
  el.innerHTML = `
    <div class="live-map ${t.gps ? '' : 'no-gps'}" id="lv-map">${t.gps ? '' : `<div class="col center gap-10 muted"><span class="chip-ico" style="width:88px;height:88px;border-radius:44px;background:var(--accent-soft);color:var(--accent)">${icon(t.icon, 's34')}</span><span class="b-m">${t.label}</span></div>`}</div>
    <div class="live-top">
      <button class="icon-btn" data-act="min" type="button" aria-label="Zpět">${icon('back', 's20')}</button>
      <span class="live-pill" id="lv-pill"></span>
      <button class="icon-btn" data-act="lock" type="button" aria-label="Zamknout obrazovku">${icon('lock', 's20')}</button>
    </div>
    ${t.gps ? `<span class="live-tip" id="lv-elev" style="top:calc(var(--safe-t) + 74px)">${icon('mountain', 's14 c-accent')}<span>+0 m</span></span>
    <button class="live-tip" id="lv-center" data-act="center" type="button" style="top:calc(var(--safe-t) + 74px);right:auto;left:var(--screen)" hidden>${icon('pin', 's14 c-blue')}<span>Moje poloha</span></button>` : ''}
    <div class="panel" id="lv-panel">
      <div class="grip"></div>
      <div class="col center" style="gap:0"><span class="lbl muted">Čas tréninku</span><span class="d-xl timer num" id="lv-time">00:00:00</span></div>
      <div class="stats3">
        <div class="col"><div class="row baseline gap-4"><span class="d-m num" id="lv-a">0</span><span class="b-s muted" id="lv-au"></span></div><span class="b-s muted" id="lv-al"></span></div>
        <span class="divider-v"></span>
        <div class="col"><div class="row baseline gap-4"><span class="d-m num" id="lv-b">0</span><span class="b-s muted" id="lv-bu"></span></div><span class="b-s muted" id="lv-bl"></span></div>
        <span class="divider-v"></span>
        <div class="col"><div class="row baseline gap-4"><span class="d-m num" id="lv-c">0</span><span class="b-s muted" id="lv-cu"></span></div><span class="b-s muted" id="lv-cl"></span></div>
      </div>
      <div class="zone" id="lv-zone"></div>
      <div class="controls" id="lv-controls"></div>
    </div>
    <div class="lock-overlay" id="lv-lock" hidden>
      <button class="btn secondary hold-btn" id="lv-unlock" type="button">${icon('lock', 's18')}Podrž pro odemčení</button>
    </div>`;

  el.onclick = onClick;
  bindHold();
  renderControls(); renderZone(); tick();
  const panel = $('lv-panel');
  $('lv-map').style.height = `${el.clientHeight - panel.offsetHeight + 32}px`;

  if (t.gps) {
    follow = true;
    const last = a.lastFix || (a.route.length ? { lat: a.route[a.route.length - 1][0], lon: a.route[a.route.length - 1][1] } : null);
    map = createMap($('lv-map'), { center: last ? [last.lat, last.lon] : [50.0755, 14.4378], zoom: last ? 16 : 13 });
    if (map) {
      line = L.polyline(segments(a.route, p => p[3] === 1), routeStyle).addTo(map);
      me = L.marker(last ? [last.lat, last.lon] : [0, 0], { icon: L.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [20, 20], iconAnchor: [10, 10] }), opacity: last ? 1 : 0 }).addTo(map);
      map.on('dragstart', () => { follow = false; $('lv-center').hidden = false; });
      setTimeout(() => map && map.invalidateSize(), 60);
    }
  }

  timer = setInterval(tick, 1000);
  unsubs = [
    W.onWorkout(what => {
      if (what === 'fix') onFix();
      else if (what === 'pause' || what === 'resume') { renderControls(); tick(); }
      else if (what === 'gpserror') gpsError();
    }),
    bus.on('hr', () => renderZone()),
    bus.on('hrstate', () => renderZone()),
  ];
}

export function closeLive() {
  clearInterval(timer); unsubs.forEach(u => u()); unsubs = [];
  map?.remove(); map = line = me = null;
  const el = $('live'); el.hidden = true; el.innerHTML = ''; el.onclick = null;
  onClose && onClose();
}

function tick() {
  const a = W.getActive(); if (!a) return;
  const t = TYPES[a.type], ms = W.elapsed();
  $('lv-time').textContent = fmtDur(ms);
  const set = (k, v, u, l) => { $('lv-' + k).textContent = v; $('lv-' + k + 'u').textContent = u; $('lv-' + k + 'l').textContent = l; };
  if (t.gps) {
    set('a', fmtKm(a.distance), 'km', 'Vzdálenost');
    if (a.type === 'bike') set('b', fmtDec(a.distance / 1000 / (ms / 3.6e6) || 0, 1), 'km/h', 'Rychlost');
    else { const cur = W.currentPace(); set('b', fmtPace(isFinite(cur) ? cur : ms / 1000 / (a.distance / 1000)), '/km', isFinite(cur) ? 'Tempo' : 'Prům. tempo'); }
    set('c', fmtInt(W.liveKcal()), 'kcal', 'Kalorie');
    const ev = $('lv-elev'); if (ev) ev.lastElementChild.textContent = `+${Math.round(a.elev)} m`;
  } else {
    set('a', fmtInt(W.liveKcal()), 'kcal', 'Kalorie');
    set('b', a.hrN ? String(Math.round(a.hrSum / a.hrN)) : '–', 'bpm', 'Prům. tep');
    set('c', fmtInt(a.steps), '', 'Kroky');
  }
  const pill = $('lv-pill');
  const gpsTxt = !t.gps ? t.label : a.gps === 'denied' ? 'GPS zamítnuto' : a.gps === 'ok' ? t.label : 'Hledám GPS…';
  pill.innerHTML = `<i class="live-dot ${a.paused ? 'paused' : ''}"></i><span class="lbl" style="color:${a.paused ? 'var(--orange)' : 'var(--red)'}">${a.paused ? 'Pauza' : 'Živě'}</span><span>${esc(gpsTxt)}</span>`;
}

function onFix() {
  const a = W.getActive(); if (!a || !map) return;
  const f = a.lastFix; if (!f) return;
  me.setLatLng([f.lat, f.lon]); me.setOpacity(1);
  line.setLatLngs(segments(a.route, p => p[3] === 1));
  if (follow) map.setView([f.lat, f.lon], Math.max(map.getZoom(), 16), { animate: true });
  tick();
}

function gpsError() {
  const a = W.getActive(); if (!a) return;
  a.gps = 'denied';
  toast('Nemám přístup k poloze. Povol ho v nastavení prohlížeče (vyžaduje HTTPS).', 4500);
  tick();
}

function renderControls() {
  const a = W.getActive(); if (!a) return;
  $('lv-controls').innerHTML = `
    <button class="ctl" data-act="lap" type="button" aria-label="Nový úsek">${icon('flag', 's22')}</button>
    <button class="ctl main" data-act="${a.paused ? 'resume' : 'pause'}" type="button" aria-label="${a.paused ? 'Pokračovat' : 'Pozastavit'}">${icon(a.paused ? 'play' : 'pause', 's34')}</button>
    <button class="ctl stop" data-act="stop" type="button" aria-label="Ukončit">${icon('stop', 's22')}</button>`;
}

function renderZone() {
  const el = $('lv-zone'); if (!el) return;
  if (!hr.connected) {
    el.innerHTML = `<div class="row between"><span class="row gap-8 b-m muted">${icon('heart', 's18')}Tepový pás nepřipojen</span>
      <button class="link" data-act="hr" type="button">Připojit</button></div>`;
    return;
  }
  const bpm = hr.bpm, z = zoneFor(bpm);
  const colors = ['blue', 'teal', 'accent', 'orange', 'red'];
  el.innerHTML = `
    <div class="row between">
      <span class="row gap-8">${icon('heart', 's18 c-red')}<span class="t-s">${z ? `Zóna ${z} · ${ZONES[z - 1]}` : 'Měřím tep…'}</span></span>
      <span class="row baseline gap-4"><span class="d-s num" style="color:var(--${colors[(z || 1) - 1]})">${bpm || '–'}</span><span class="b-s muted">bpm</span></span>
    </div>
    <div class="zone-bar">${colors.map((c, i) => `<i class="${i + 1 === z ? 'on' : ''}" style="background:var(--${c})"></i>`).join('')}</div>`;
}

function bindHold() {
  const btn = $('lv-unlock'); let t = null;
  const start = e => { e.preventDefault(); btn.classList.add('holding'); t = setTimeout(() => { $('lv-lock').hidden = true; btn.classList.remove('holding'); }, 1000); };
  const cancel = () => { clearTimeout(t); btn.classList.remove('holding'); };
  btn.addEventListener('pointerdown', start);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => btn.addEventListener(ev, cancel));
}

async function onClick(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'min') closeLive();
  else if (act === 'lock') $('lv-lock').hidden = false;
  else if (act === 'pause') W.pause();
  else if (act === 'resume') W.resume();
  else if (act === 'center') { follow = true; $('lv-center').hidden = true; onFix(); }
  else if (act === 'hr') { await connectHr(); renderZone(); }
  else if (act === 'lap') {
    const l = W.lap();
    if (l) toast(`Úsek ${l.n}: ${l.distance ? fmtKm(l.distance) + ' km za ' : ''}${fmtDur(l.time).replace(/^00:/, '')}`);
  } else if (act === 'stop') finishSheet();
}

function finishSheet() {
  W.pause();
  const a = W.getActive(); if (!a) return;
  const t = TYPES[a.type];
  let rpe = 6;
  openSheet({
    title: 'Ukončit trénink?', eyebrow: t.label,
    render: () => `
      <div class="card" style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
        <div class="col gap-2"><span class="d-s num">${fmtDur(W.elapsed())}</span><span class="b-s muted">Čas</span></div>
        <div class="col gap-2"><span class="d-s num">${t.gps ? fmtKm(a.distance) + ' km' : fmtInt(a.steps)}</span><span class="b-s muted">${t.gps ? 'Vzdálenost' : 'Kroky'}</span></div>
        <div class="col gap-2"><span class="d-s num">${fmtInt(W.liveKcal())}</span><span class="b-s muted">kcal</span></div>
      </div>
      <div class="col gap-8"><span class="t-s">Jak náročné to bylo? <span class="muted b-s">(1 = velmi lehké, 10 = maximum)</span></span>
        <div class="scale">${Array.from({ length: 10 }, (_, i) => `<button class="${i + 1 === rpe ? 'sel' : ''}" data-act="rpe" data-v="${i + 1}" type="button">${i + 1}</button>`).join('')}</div></div>
      <label class="field"><span>Poznámka (volitelné)</span><input class="input" id="fin-note" maxlength="200" placeholder="Např. nohy těžké, foukal vítr…"></label>
      <button class="btn primary full" data-act="save" type="button">${icon('check', 's20')}Uložit trénink</button>
      <div class="fields"><button class="btn secondary full" data-act="cont" type="button">Pokračovat</button>
      <button class="btn danger full" data-act="discard" type="button">Zahodit</button></div>`,
    actions: {
      rpe(el, sh) { rpe = +el.dataset.v; sh.el.querySelectorAll('[data-act="rpe"]').forEach(x => x.classList.toggle('sel', +x.dataset.v === rpe)); },
      save(_, sh) { const note = sh.el.querySelector('#fin-note').value.trim(); sh.close(); W.finish({ rpe, note }); toast('Trénink uložen'); },
      cont(_, sh) { sh.close(); W.resume(); },
      async discard(_, sh) {
        if (await confirmSheet({ title: 'Zahodit trénink?', text: 'Záznam se neuloží.', ok: 'Zahodit', danger: true })) { sh.close(); W.discard(); }
      },
    },
  });
}
