// Hlavní cíl: závod, tělesná váha, síla nebo cokoliv vlastního. Výpočet postupu, karta, editor a detail.
//   race   { name, date, target }                       – postup podle času do závodu
//   weight { name, start, goal, date? }                 – postup podle zapsané tělesné váhy
//   lift   { name, unit:'kg', start, goal, log, date? } – postup podle zapsaných výkonů
//   custom { name, unit?, start?, goal?, log, date? }   – vlastní číslo, nebo jen dlouhodobý cíl
import { getState, update, dateKey, parseKey } from './store.js';
import { profile, lastWeight, setWeight, stampTargets, fmtDec, fmtDateShort } from './calc.js';
import { esc, icon, progress, openSheet, confirmSheet, toast, num } from './ui.js';

const DAY = 86400000;
export const GOAL_TYPES = [
  { key: 'race', label: 'Závod', icon: 'flag' },
  { key: 'weight', label: 'Váha', icon: 'scale' },
  { key: 'lift', label: 'Síla', icon: 'dumbbell' },
  { key: 'custom', label: 'Vlastní', icon: 'target' },
];
const LIFTS = ['Bench press', 'Dřep', 'Mrtvý tah', 'Tlak nad hlavu', 'Přítah'];

export const typeKey = g => g?.type || 'race'; // starší cíle typ neměly
const n1 = v => fmtDec(v, Number.isInteger(+(+v).toFixed(1)) ? 0 : 1);
const hasNumbers = g => typeKey(g) !== 'race' && isFinite(g.start) && isFinite(g.goal) && g.start !== null && g.goal !== null;

/** Aktuální hodnota číselného cíle. */
export function currentValue(g) {
  if (typeKey(g) === 'weight') return lastWeight()?.kg ?? profile().weight;
  const log = g.log || [];
  if (!log.length) return g.start;
  // u síly platí nejlepší výkon, u vlastního cíle poslední záznam
  return typeKey(g) === 'lift' ? Math.max(g.start, ...log.map(x => x.v)) : log[log.length - 1].v;
}

/** Všechno, co je potřeba k zobrazení cíle. */
export function goalInfo(g) {
  const type = typeKey(g), now = Date.now(), unit = type === 'weight' ? 'kg' : g.unit || '';
  const end = g.date ? parseKey(g.date).getTime() : null;
  const daysLeft = end ? Math.ceil((end - now) / DAY) : null;
  const when = daysLeft === null ? 'Dlouhodobý' : daysLeft > 0 ? `za ${daysLeft} ${daysLeft === 1 ? 'den' : daysLeft < 5 ? 'dny' : 'dní'}` : daysLeft === 0 ? 'Dnes!' : 'Termín uplynul';
  if (hasNumbers(g)) {
    const cur = currentValue(g), span = g.goal - g.start;
    const pct = span ? Math.min(1, Math.max(0, (cur - g.start) / span)) : 1;
    const done = span < 0 ? cur <= g.goal : cur >= g.goal;
    const left = Math.abs(g.goal - cur);
    return { type, when, pct, done, unit, cur,
      sub: `${n1(g.start)} → ${n1(g.goal)} ${unit}`, left: `Teď ${n1(cur)} ${unit}`, right: done ? 'Splněno!' : `Zbývá ${n1(left)} ${unit}` };
  }
  if (!end) return { type, when, pct: null, done: false, unit, sub: '', left: '', right: '' };
  const total = Math.max(1, end - g.created), pct = Math.min(1, Math.max(0, (now - g.created) / total));
  const totalW = Math.max(1, Math.round(total / (7 * DAY))), doneW = Math.min(totalW, Math.max(0, Math.floor((now - g.created) / (7 * DAY))));
  return { type, when, pct, done: false, unit, sub: g.target ? `Cílový čas ${g.target}` : '',
    left: `${Math.round(pct * 100)} % ${type === 'race' ? 'přípravy' : 'času'}`, right: `Týden ${doneW} z ${totalW}` };
}

/** Karta cíle v profilu. */
export function goalCard() {
  const g = getState().goal;
  if (!g) return `<button class="card tap cta-card" data-act="goal" type="button"><div class="row gap-12"><span class="chip-ico bg-accent">${icon('target', 's20')}</span>
      <div class="col gap-2 grow"><span class="lbl accent">Hlavní cíl</span><span class="t-s">Závod, váha, síla nebo vlastní cíl</span></div>${icon('chevron', 's20 muted')}</div></button>`;
  const i = goalInfo(g), T = GOAL_TYPES.find(t => t.key === i.type);
  return `<button class="card tap goal-card" data-act="goal" type="button">
      <div class="row between"><span class="row gap-6 lbl accent">${icon(T.icon, 's14')}Hlavní cíl</span><span class="pill soft">${icon(i.done ? 'check' : 'calendar', 's14')}${i.done ? 'Splněno' : i.when}</span></div>
      <span class="t-m" style="font-size:20px">${esc(g.name)}</span>
      ${i.sub ? `<span class="b-s muted">${esc(i.sub)}</span>` : ''}
      ${i.pct !== null ? progress(i.pct, 'accent', 'h8') : ''}
      ${i.left ? `<div class="row between"><span class="b-s" style="font-weight:700">${esc(i.left)}</span><span class="b-s muted">${esc(i.right)}</span></div>` : ''}
    </button>`;
}

/** Klepnutí na kartu: nový cíl → editor, existující → detail. */
export function openGoal() { if (getState().goal) openGoalDetail(); else openGoalEditor(); }

function openGoalDetail() {
  openSheet({
    title: 'Hlavní cíl',
    render: () => {
      const g = getState().goal; if (!g) return '';
      const i = goalInfo(g), log = [...(g.log || [])].reverse();
      return `
      <div class="col gap-4"><span class="t-m" style="font-size:20px">${esc(g.name)}</span>
        <span class="b-s muted">${esc([i.sub, g.date ? `do ${parseKey(g.date).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' })}` : 'bez termínu'].filter(Boolean).join(' · '))}</span></div>
      ${i.pct !== null ? `<div class="col gap-8">${progress(i.pct, 'accent', 'h8')}<div class="row between"><span class="b-s" style="font-weight:700">${esc(i.left)}</span><span class="b-s muted">${esc(i.right)}</span></div></div>` : ''}
      ${hasNumbers(g) ? `
      <div class="fields" style="align-items:flex-end">
        <label class="field"><span>${i.type === 'weight' ? 'Dnešní váha' : i.type === 'lift' ? 'Nový výkon' : 'Aktuální hodnota'}${i.unit ? ` (${esc(i.unit)})` : ''}</span><input class="input num" id="g-val" type="number" inputmode="decimal" step="any" placeholder="${n1(i.cur)}"></label>
        <button class="btn primary" data-act="log" type="button" style="height:48px;flex:none">Zapsat</button>
      </div>` : ''}
      ${log.length ? `<div class="card" style="gap:0;padding:4px 14px">${log.slice(0, 12).map(x => `<div class="setting-row"><span class="b-m muted grow">${fmtDateShort(parseKey(x.d))}</span><span class="t-s num">${n1(x.v)} ${esc(i.unit)}</span></div>`).join('')}</div>` : ''}
      <button class="btn secondary full" data-act="edit" type="button">${icon('sliders', 's18')}Upravit cíl</button>
      <button class="btn danger full" data-act="del" type="button">Odebrat cíl</button>`;
    },
    actions: {
      log(_, sh) {
        const g = getState().goal, v = num(sh.el.querySelector('#g-val').value, NaN);
        if (!(v >= 0)) return toast('Zadej číslo.');
        if (typeKey(g) === 'weight' && !(v >= 30 && v <= 250)) return toast('Zkontroluj váhu.');
        update(s => {
          if (typeKey(s.goal) === 'weight') { setWeight(s, dateKey(), v); stampTargets(); }
          else (s.goal.log ||= []).push({ d: dateKey(), v });
        });
        sh.rerender();
        toast(goalInfo(getState().goal).done ? 'Gratuluju, cíl je splněný!' : 'Zapsáno');
      },
      edit(_, sh) { sh.close(); openGoalEditor(); },
      async del(_, sh) {
        if (await confirmSheet({ title: 'Odebrat cíl?', text: 'Cíl i zapsané výkony se odstraní. Tělesná váha a tréninky zůstanou.', ok: 'Odebrat', danger: true })) { update(s => { s.goal = null; }); sh.close(); }
      },
    },
  });
}

export function openGoalEditor() {
  const old = getState().goal, cw = lastWeight()?.kg ?? profile().weight;
  const st = { type: typeKey(old), name: '', date: '', target: '', unit: '', start: '', goal: '', ...(old || {}) };
  if (!old) st.type = 'race';
  const keep = sh => { for (const k of ['name', 'date', 'target', 'unit', 'start', 'goal']) { const el = sh.el.querySelector('#g-' + k); if (el) st[k] = el.value.trim(); } };
  const val = v => esc(v ?? '');
  const field = (k, label, attrs) => `<label class="field"><span>${label}</span><input class="input" id="g-${k}" value="${val(st[k])}" ${attrs}></label>`;
  const number = (k, label, ph = '') => field(k, label, `type="number" inputmode="decimal" step="any" placeholder="${ph}"`);
  const date = req => field('date', req ? 'Datum závodu' : 'Termín (volitelné)', `type="date" min="${dateKey()}"`);

  openSheet({
    title: old ? 'Upravit cíl' : 'Nový cíl',
    render: () => `
      <div class="tabs-seg">${GOAL_TYPES.map(t => `<button class="${t.key === st.type ? 'sel' : ''}" data-act="type" data-k="${t.key}" type="button">${t.label}</button>`).join('')}</div>
      ${st.type === 'race' ? `
        ${field('name', 'Název závodu', 'maxlength="60" placeholder="Např. Pražský maraton"')}
        <div class="fields">${date(true)}${field('target', 'Cílový čas (volitelné)', 'maxlength="12" placeholder="3:15:00"')}</div>` : ''}
      ${st.type === 'weight' ? `
        <div class="fields">${number('start', 'Začínám na (kg)', cw)}${number('goal', 'Chci vážit (kg)', '')}</div>
        ${date(false)}
        <p class="b-s muted" id="g-hint" style="margin:0"></p>` : ''}
      ${st.type === 'lift' ? `
        ${field('name', 'Cvik', 'maxlength="60" placeholder="Např. Bench press"')}
        <div class="chips-row">${LIFTS.map(x => `<button class="${x === st.name ? 'sel' : ''}" data-act="lift" data-k="${x}" type="button">${x}</button>`).join('')}</div>
        <div class="fields">${number('start', 'Teď zvednu (kg)', '80')}${number('goal', 'Chci zvednout (kg)', '100')}</div>
        ${date(false)}` : ''}
      ${st.type === 'custom' ? `
        ${field('name', 'Čeho chceš dosáhnout?', 'maxlength="60" placeholder="Např. 20 shybů v kuse"')}
        <div class="fields">${number('start', 'Teď', '8')}${number('goal', 'Cíl', '20')}${field('unit', 'Jednotka', 'maxlength="12" placeholder="shybů"')}</div>
        ${date(false)}
        <p class="b-s muted" style="margin:0">Čísla jsou volitelná. Když je vyplníš, uvidíš postup.</p>` : ''}
      <button class="btn primary full" data-act="save" type="button">Uložit cíl</button>`,
    onMount: sh => {
      if (st.type !== 'weight') return;
      const hint = () => { keep(sh); sh.el.querySelector('#g-hint').textContent = weightHint(num(st.start, cw), num(st.goal, NaN), st.date); };
      ['#g-start', '#g-goal', '#g-date'].forEach(id => sh.el.querySelector(id).addEventListener('input', hint)); hint();
    },
    actions: {
      type(el, sh) { keep(sh); if (el.dataset.k !== st.type) Object.assign(st, { type: el.dataset.k, name: '', start: '', goal: '', unit: '', target: '', date: '' }); sh.rerender(); },
      lift(el, sh) { keep(sh); st.name = el.dataset.k; sh.rerender(); },
      save(_, sh) {
        keep(sh);
        const t = st.type, start = num(st.start, NaN), goal = num(st.goal, NaN);
        if (st.date && st.date <= dateKey()) return toast('Datum musí být v budoucnu.');
        const g = { type: t, date: st.date || null, created: old && typeKey(old) === t ? old.created : Date.now() };
        if (t === 'race') {
          if (!st.name || !st.date) return toast('Vyplň název a datum závodu.');
          Object.assign(g, { name: st.name, target: st.target });
        } else if (t === 'weight') {
          const from = isFinite(start) ? start : cw;
          if (!(goal >= 30 && goal <= 250 && from >= 30 && from <= 250)) return toast('Zkontroluj váhu.');
          if (goal === from) return toast('Cílová váha je stejná jako výchozí.');
          Object.assign(g, { start: from, goal, name: `${goal < from ? 'Zhubnout' : 'Přibrat'} ${n1(Math.abs(goal - from))} kg` });
        } else {
          if (!st.name) return toast(t === 'lift' ? 'Vyplň cvik.' : 'Vyplň, čeho chceš dosáhnout.');
          const any = isFinite(start) || isFinite(goal);
          if (t === 'lift' && !(start >= 0 && goal > start)) return toast('Vyplň současný výkon a vyšší cíl.');
          if (t === 'custom' && any && (!isFinite(start) || !isFinite(goal) || start === goal)) return toast('Vyplň obě čísla, nebo je nech prázdná.');
          const same = old && typeKey(old) === t && old.name === st.name;
          Object.assign(g, { name: st.name, unit: t === 'lift' ? 'kg' : st.unit, start: any ? start : null, goal: any ? goal : null, log: same ? old.log || [] : [] });
        }
        update(s => { s.goal = g; });
        sh.close(); toast('Cíl uložen');
      },
    },
  });
}

/** Tempo změny váhy a upozornění na nezdravý cíl. */
function weightHint(from, to, date) {
  if (!isFinite(to) || !to || to === from) return 'Postup se počítá z váhy, kterou zapíšeš v ranním check-inu.';
  const out = [], bmi = to / (profile().height / 100) ** 2;
  if (date) {
    const weeks = (parseKey(date) - Date.now()) / (7 * DAY), pace = Math.abs(to - from) / Math.max(weeks, 0.5);
    out.push(`Tempo ${fmtDec(pace, 1)} kg týdně.`);
    if (pace > 1) out.push('To je rychlé, udržitelné bývá zhruba 0,5 až 1 kg týdně.');
  }
  if (to < from && bmi < 18.5) out.push('Cílová váha je pod zdravým rozmezím (BMI pod 18,5). Prober ji nejdřív s lékařem.');
  return out.join(' ') || 'Postup se počítá z váhy, kterou zapíšeš v ranním check-inu.';
}
