// Sdílené služby: krokoměr, tepový pás, navigace a jednoduchá sběrnice událostí.
import { StepCounter, HeartRate } from './sensors.js';
import { getState, update, quietUpdate, day, dateKey } from './store.js';
import * as W from './workout.js';
import { toast } from './ui.js';

const handlers = {};
export const bus = {
  on(evt, fn) { (handlers[evt] ||= new Set()).add(fn); return () => handlers[evt].delete(fn); },
  emit(evt, data) { handlers[evt]?.forEach(fn => fn(data)); },
};

/** Navigaci doplní app.js (vyhne se tak cyklickým importům). */
export const nav = { go() {}, openLive() {}, closeLive() {}, current: 'overview' };

// ---------- kroky ----------
export const steps = new StepCounter(n => {
  const a = W.getActive();
  const inWorkout = a && !a.paused;
  if (!getState().settings.stepCounting && !inWorkout) return;
  quietUpdate(() => { day(dateKey()).steps += n; });
  W.addSteps(n);
  bus.emit('steps', n);
});

export async function enableStepCounting() {
  const ok = await steps.start();
  if (!ok) { toast('Senzor pohybu není dostupný nebo k němu byl zamítnut přístup.'); return false; }
  if (!getState().settings.stepCounting) update(s => { s.settings.stepCounting = true; });
  setTimeout(() => {
    if (steps.running && !steps.alive()) toast('Senzor pohybu neposílá data. Kroky fungují jen na telefonu.');
  }, 3500);
  return true;
}
export function disableStepCounting() {
  update(s => { s.settings.stepCounting = false; });
  if (!W.getActive()) steps.stop();
}

// ---------- tepový pás ----------
export const hr = new HeartRate(
  bpm => { W.addHr(bpm); bus.emit('hr', bpm); },
  connected => { bus.emit('hrstate', connected); if (!connected) W.addHr(0); },
);
export async function connectHr() {
  if (!HeartRate.supported()) { toast('Bluetooth tento prohlížeč nepodporuje. Použij Chrome na Androidu nebo počítači.'); return false; }
  try { await hr.connect(); toast(`Připojeno: ${hr.name}`); return true; }
  catch (e) { if (e && e.name !== 'NotFoundError') toast('Tepový pás se nepodařilo připojit.'); return false; }
}
