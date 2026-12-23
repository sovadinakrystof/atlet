// ATLET – vstupní bod: navigace, překreslování obrazovek, senzory, instalace.
import { getState, subscribe, saveNow } from './store.js';
import { TYPES, fmtDur, fmtKm } from './calc.js';
import { icon, toast, closeTopSheet } from './ui.js';
import { StepCounter, SIM } from './sensors.js';
import { steps, nav, bus } from './services.js';
import * as W from './workout.js';
import * as overview from './screens/overview.js';
import * as train from './screens/train.js';
import * as food from './screens/food.js';
import * as recovery from './screens/recovery.js';
import * as profile from './screens/profile.js';
import { openLive, closeLive, isOpen as liveOpen } from './screens/live.js';

const SCREENS = { overview, train, food, recovery, profile };
const $ = id => document.getElementById(id);

function render(name = nav.current) {
  const el = $('view-' + name);
  const scroll = el.scrollTop;
  el.innerHTML = SCREENS[name].render();
  el.scrollTop = scroll;
}

function go(name) {
  if (!SCREENS[name]) name = 'overview';
  nav.current = name;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.dataset.screen === name));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  render(name);
  $('view-' + name).scrollTop = 0;
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
}

function updateMini() {
  const a = W.getActive(), mini = $('mini-live');
  if (!a || liveOpen()) { mini.hidden = true; return; }
  mini.hidden = false;
  mini.innerHTML = `<i class="live-dot ${a.paused ? 'paused' : ''}"></i><span class="grow" style="text-align:left">${TYPES[a.type].label} · <span class="num">${fmtDur(W.elapsed())}</span>${TYPES[a.type].gps ? ` · ${fmtKm(a.distance)} km` : ''}</span><span class="accent">${a.paused ? 'Pozastaveno' : 'Otevřít'}</span>${icon('chevron', 's18 c-accent')}`;
}

nav.go = go;
nav.refresh = () => { render(); updateMini(); };
nav.openLive = () => {
  if (!W.getActive()) return;
  $('tabbar').hidden = true; $('mini-live').hidden = true;
  openLive(() => { $('tabbar').hidden = false; render(); updateMini(); });
};
nav.closeLive = () => closeLive();

// ---------- události ----------
$('tabbar').addEventListener('click', e => { const t = e.target.closest('.tab'); if (t) go(t.dataset.tab); });
$('mini-live').addEventListener('click', () => nav.openLive());

$('views').addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = SCREENS[nav.current].actions?.[el.dataset.act];
  if (fn) { e.preventDefault(); fn(el, e); }
});
$('views').addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[role="button"][data-act]')) { e.preventDefault(); e.target.click(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTopSheet(); });

subscribe(() => { render(); updateMini(); });

// kroky – překreslit přehled max. 1× za sekundu
let stepRenderPending = false;
bus.on('steps', () => {
  if (nav.current !== 'overview' || stepRenderPending) return;
  stepRenderPending = true;
  setTimeout(() => { stepRenderPending = false; if (nav.current === 'overview') render('overview'); }, 1000);
});
bus.on('hrstate', () => { if (nav.current === 'train') render('train'); });

W.onWorkout(what => {
  if (what === 'end') {
    if (liveOpen()) closeLive();
    $('tabbar').hidden = false;
    if (!getState().settings.stepCounting) steps.stop();
    go('train');
  }
  if (what === 'start' && !steps.running) steps.start(); // kroky během tréninku (Android bez povolení; iOS po klepnutí na Start)
  updateMini();
});
setInterval(() => {
  updateMini();
  if (W.getActive() && nav.current === 'train' && !liveOpen()) render('train');
}, 1000);

// půlnoc / návrat do aplikace – překreslit (nový den)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') render(); else saveNow(); });
window.addEventListener('pagehide', saveNow);

// ---------- start ----------
const s = getState();
if (s.settings.stepCounting && !StepCounter.needsPermission()) steps.start();
go((location.hash || '#overview').slice(1));
if (W.restore()) { toast('Trénink byl obnoven – je pozastavený.'); updateMini(); }
if (!s.profile) profile.openProfileEditor({ onboarding: true });
if (SIM) toast('Režim simulace: GPS, kroky a tep jsou simulované.');
if (!window.isSecureContext) toast('Senzory a poloha vyžadují HTTPS připojení.', 5000);

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !SIM) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
