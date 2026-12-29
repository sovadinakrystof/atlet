// 03 — Strava: kalorie, makra, jídla, pitný režim, přidávání potravin a čtečka čárových kódů.
import { getState, update, day, dateKey, parseKey, addDays, peekDay, uid } from '../store.js';
import { MEALS, dayTotals, targetsFor, stampTargets, fmtInt, fmtDec, fmtDateLong, fmtDateShort, fmtMonthYear, fmtDurShort, weekStart, dayShort, cap } from '../calc.js';
import { esc, icon, ring, progress, openSheet, toast, num } from '../ui.js';
import { searchFoods, searchWorld, lookupBarcode, productMore, photoCredit, foodOf, loadLocal, variantsOf, stateOf, CHAINS, DB_INFO } from '../foods.js';
import { unitsFor, defaultAmount, parseAmount, unitWord, unitTab, unitKey } from '../units.js';
import { startLiveScan, scanImageFile } from '../scanner.js';
import { nav } from '../services.js';
import { openTargets } from './targets.js';
import { rowHtml as workoutRow, openWorkoutDetail } from './train.js';

let selKey = null;
const GLASSES = 8;

export function render() {
  const today = dateKey();
  if (!selKey || selKey > today) selKey = today;
  const s = getState(), sel = parseKey(selKey);
  const isToday = selKey === today;
  const t = dayTotals(selKey), mg = targetsFor(selKey), kg = mg.kcal;
  const remaining = kg - t.kcal;
  const ws = weekStart(sel);
  const d = peekDay(selKey);
  const glass = s.settings.waterGoal / GLASSES;

  return `
  <header class="page-head">
    <div class="col gap-2"><span class="b-s muted">${fmtDateLong(sel)}</span><span class="t-l">Strava</span></div>
    <div class="row gap-10">
      <button class="icon-btn" data-act="scan" type="button" aria-label="Skenovat čárový kód">${icon('scan', 's20')}</button>
      <button class="icon-btn lime" data-act="add" type="button" aria-label="Přidat jídlo">${icon('plus', 's22')}</button>
    </div>
  </header>

  <div class="col gap-10">
    <div class="week-nav">
      <button class="icon-btn sm" data-act="week" data-n="-7" type="button" aria-label="Předchozí týden">${icon('back', 's18')}</button>
      <button class="week-label" data-act="calendar" type="button">${icon('calendar', 's16')}<span>${isToday ? 'Tento týden' : `${ws.getDate()}. ${ws.getMonth() + 1}. – ${addDays(ws, 6).getDate()}. ${addDays(ws, 6).getMonth() + 1}.`}</span></button>
      <button class="icon-btn sm" data-act="week" data-n="7" type="button" aria-label="Další týden" ${dateKey(addDays(ws, 7)) > today ? 'disabled' : ''}>${icon('chevron', 's18')}</button>
    </div>
    <div class="days">
      ${Array.from({ length: 7 }, (_, i) => { const x = addDays(ws, i), k = dateKey(x), e = k > today ? 0 : dayTotals(k).kcal;
        return `<button class="day ${k === selKey ? 'sel' : ''}" data-act="day" data-key="${k}" type="button" ${k > today ? 'disabled' : ''}>
          <span class="b-s muted" style="font-size:11px">${dayShort(x)}</span>
          <span class="t-s num">${x.getDate()}</span><i class="dot ${e ? 'on' : ''}"></i></button>`; }).join('')}
    </div>
  </div>

  <div class="card kcal-card">
    ${ring(140, 10, t.kcal / kg, remaining >= 0 ? 'accent' : 'red', `<span class="kcal-num num">${fmtInt(Math.abs(remaining))}</span><span class="b-s muted" style="font-size:11px">${remaining >= 0 ? (isToday ? 'zbývá kcal' : 'kcal do cíle') : 'kcal nad cílem'}</span>`)}
    <div class="col gap-16 grow">
      ${[['Přijato', t.kcal, 'food', 'orange'], ['Spáleno', t.burned, 'flame', 'red'], ['Denní cíl', kg, 'target', 'accent']].map(([l, v, ic, c]) => `
      <div class="row gap-10"><span class="chip-ico sm bg-${c}">${icon(ic, 's16')}</span>
        <div class="col"><span class="b-s muted" style="font-size:11px">${l}</span><span class="t-s num" style="white-space:nowrap">${fmtInt(v)} kcal</span></div></div>`).join('')}
    </div>
  </div>

  <div class="card macro-card">
    <div class="row">
    ${[['Bílkoviny', t.protein, mg.protein, 'blue'], ['Sacharidy', t.carbs, mg.carbs, 'orange'], ['Tuky', t.fat, mg.fat, 'violet']].map(([l, v, g, c]) => `
    <div class="macro-col">
      ${ring(64, 7, g ? v / g : 0, c, `<span class="t-s num" style="font-size:13px">${g ? Math.round(v / g * 100) + ' %' : '–'}</span>`)}
      <span class="b-s muted">${l}</span>
      <span class="t-s num" style="font-size:13px">${fmtInt(v)} / ${fmtInt(g)} g</span>
    </div>`).join('')}
    </div>
    <button class="btn secondary sm full" data-act="targets" type="button">${icon('sliders', 's16')}Nastavit kalorie a živiny</button>
  </div>

  <div class="section-head"><span class="t-m">Jídla</span><span class="b-s muted">${fmtInt(t.kcal)} kcal</span></div>
  <div class="list">
    ${MEALS.map(m => { const items = d.meals[m.key] || []; const kcal = items.reduce((a, x) => a + x.kcal, 0);
      return `<div class="list-row" data-act="meal" data-meal="${m.key}" role="button" tabindex="0">
        <span class="chip-ico lg bg-${m.color}">${icon(m.icon, 's22')}</span>
        <div class="col gap-2 grow" style="min-width:0"><span class="t-s">${m.label}</span>
          <span class="b-s muted ellipsis">${items.length ? esc(items.map(x => x.name).join(', ')) : `Doporučeno ~ ${fmtInt(Math.round(kg * m.share / 10) * 10)} kcal`}</span></div>
        <span class="t-s num">${items.length ? fmtInt(kcal) + ' kcal' : '—'}</span>
        <button class="add" data-act="add" data-meal="${m.key}" type="button" aria-label="Přidat do: ${m.label}">${icon('plus', 's18')}</button>
      </div>`; }).join('')}
  </div>

  <div class="section-head"><span class="t-m">Aktivita</span><span class="b-s muted">${isToday ? 'Dnes' : fmtDateShort(sel)}</span></div>
  <div class="card">
    <div class="n100" style="grid-template-columns:repeat(3,1fr)">
      ${[[fmtInt(t.steps), 'kroků'], [fmtInt(t.burned), 'kcal spáleno'], [t.activeMs ? fmtDurShort(t.activeMs) : '–', 'trénink']].map(([v, l]) => `<div><span class="t-s num" style="white-space:nowrap">${v}</span><span class="b-s muted" style="font-size:11px">${l}</span></div>`).join('')}
    </div>
    ${s.weights?.[selKey] ? `<div class="row between"><span class="row gap-10 b-m muted">${icon('scale', 's18')}Váha</span><span class="t-s num">${fmtDec(s.weights[selKey], 1)} kg</span></div>` : ''}
  </div>
  ${t.workouts.length ? `<div class="list" style="margin-top:-8px">${t.workouts.map(workoutRow).join('')}</div>` : ''}

  <div class="card">
    <div class="row between">
      <div class="row gap-10"><span class="chip-ico bg-teal">${icon('drop', 's18')}</span><span class="t-s">Pitný režim</span></div>
      <span class="row baseline gap-4"><span class="d-s num">${fmtDec(d.water / 1000, 1)}</span><span class="b-s muted">/ ${fmtDec(s.settings.waterGoal / 1000, 1)} l</span></span>
    </div>
    <div class="glasses">${Array.from({ length: GLASSES }, (_, i) => `<button class="glass ${d.water >= (i + 1) * glass - 1 ? 'on' : ''}" data-act="glass" data-i="${i}" type="button" aria-label="${i + 1}. sklenice"></button>`).join('')}</div>
  </div>`;
}

const mealLabel = k => MEALS.find(m => m.key === k)?.label || '';
function defaultMeal() { const h = new Date().getHours(); return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner'; }

function addItem(meal, item) {
  const k = selKey || dateKey();
  update(() => { day(k).meals[meal].push({ id: uid(), t: Date.now(), ...item }); stampTargets(); });
  toast(`Přidáno${k === dateKey() ? '' : ` k ${fmtDateShort(parseKey(k))}`}: ${item.name} (${fmtInt(item.kcal)} kcal)`);
}

/** Štítek stavu: zelený lístek = syrové nebo suché, oranžová pánev = tepelně upravené. */
export const stateBadge = (code, small = false) => { const s = stateOf(code); return s ? `<span class="state ${s.raw ? 'raw' : 'done'}" title="${s.label}">${icon(s.raw ? 'leaf' : 'pan', 's14')}${small ? `<span class="sr">${s.label}</span>` : s.label}</span>` : ''; };
const chainBadge = p => (p.chain ? `<span class="chain">${CHAINS[p.chain]}</span>` : '');

// fotka leží přes ikonu: když chybí nebo se nenačte, zůstane ikona
const thumb = (f, cls = '') => `<span class="fthumb ${cls}">${icon('food', cls ? 's28' : 's20')}${f?.image ? `<img class="${f.src === 'off' ? 'pack' : ''}" src="${esc(cls ? f.image : f.image.replace(/\.200\.jpg$/, '.100.jpg'))}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`;
document.addEventListener('error', e => { if (e.target.closest?.('.fthumb')) e.target.remove(); }, true);

/** Měsíční kalendář: kolik se který den snědlo oproti cíli; klepnutí otevře den. */
function openCalendar() {
  const today = dateKey(), sel = parseKey(selKey);
  let y = sel.getFullYear(), m = sel.getMonth();
  openSheet({
    title: 'Kalendář', eyebrow: 'Klepni na den a uvidíš jídlo i aktivitu',
    render: () => {
      const first = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(), pad = (first.getDay() + 6) % 7;
      const days = Array.from({ length: n }, (_, i) => { const k = dateKey(new Date(y, m, i + 1)); return { k, d: i + 1, t: k > today ? null : dayTotals(k), goal: targetsFor(k).kcal }; });
      const eaten = days.filter(x => x.t?.kcal), avg = f => (eaten.length ? eaten.reduce((a, x) => a + f(x), 0) / eaten.length : 0);
      const wk = days.reduce((a, x) => a + (x.t?.workouts.length || 0), 0);
      const cell = x => { const e = x.t?.kcal || 0, over = e > x.goal * 1.05;
        return `<button class="cal-day ${x.k === selKey ? 'sel' : ''} ${x.k === today ? 'today' : ''}" data-act="pickday" data-key="${x.k}" type="button" ${x.t ? '' : 'disabled'} aria-label="${x.d}. ${m + 1}.${e ? `, ${fmtInt(e)} kcal` : ''}">
          <span class="t-s num">${x.d}</span><span class="k num">${e ? fmtInt(e) : ''}</span>
          <i class="bar"><b style="width:${Math.min(100, e / x.goal * 100)}%;${over ? 'background:var(--red)' : ''}"></b></i>
          ${x.t?.workouts.length ? '<i class="tr"></i>' : ''}</button>`; };
      return `
      <div class="week-nav">
        <button class="icon-btn sm" data-act="mon" data-n="-1" type="button" aria-label="Předchozí měsíc">${icon('back', 's18')}</button>
        <span class="t-s">${cap(fmtMonthYear(first))}</span>
        <button class="icon-btn sm" data-act="mon" data-n="1" type="button" aria-label="Další měsíc" ${dateKey(new Date(y, m + 1, 1)) > today ? 'disabled' : ''}>${icon('chevron', 's18')}</button>
      </div>
      <div class="cal">${['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].map(d => `<span class="b-s muted" style="text-align:center">${d}</span>`).join('')}${'<span></span>'.repeat(pad)}${days.map(cell).join('')}</div>
      <div class="n100" style="grid-template-columns:repeat(3,1fr)">
        ${[[eaten.length ? fmtInt(avg(x => x.t.kcal)) : '–', 'ø přijato kcal'], [eaten.length ? fmtInt(avg(x => x.t.burned)) : '–', 'ø spáleno kcal'], [wk, 'tréninků']].map(([v, l]) => `<div><span class="t-s num">${v}</span><span class="b-s muted" style="font-size:11px">${l}</span></div>`).join('')}
      </div>
      <p class="b-s muted" style="margin:0">Průměry počítají jen dny se zapsaným jídlem. Proužek ukazuje, kolik z denního cíle jsi snědl. Modrá tečka znamená trénink.</p>
      ${selKey !== today ? '<button class="btn secondary full" data-act="pickday" data-key="' + today + '" type="button">Zpět na dnešek</button>' : ''}`;
    },
    actions: {
      mon(el, sh) { m += +el.dataset.n; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } sh.rerender(); },
      pickday(el, sh) { selKey = el.dataset.key; sh.close(); nav.refresh(); document.getElementById('view-food').scrollTop = 0; },
    },
  });
}

function openMeal(meal) {
  const photos = new Map(); // fotky k zapsaným položkám se dohledají po otevření
  const sheet = openSheet({
    title: mealLabel(meal), eyebrow: fmtDateLong(parseKey(selKey)),
    render: () => {
      const items = peekDay(selKey).meals[meal] || [];
      return `${items.length ? `<div class="card" style="gap:0;padding:6px 14px">${items.map(x => `
        <div class="food-item"><button class="food-open" data-act="open" data-id="${x.id}" type="button" aria-label="Detail: ${esc(x.name)}"><span data-photo="${x.id}">${thumb(photos.get(x.id))}</span>
          <span class="col gap-2 grow" style="min-width:0"><span class="t-s">${esc(x.name)}${x.state ? ' ' + stateBadge(x.state, true) : ''}</span>
          <span class="b-s muted">${esc(x.amount || '')} · B ${fmtInt(x.protein)} g · S ${fmtInt(x.carbs)} g · T ${fmtInt(x.fat)} g</span></span>
          <span class="t-s num">${fmtInt(x.kcal)}</span></button>
          <button class="icon-btn" data-act="del" data-id="${x.id}" type="button" aria-label="Odebrat" style="width:36px;height:36px">${icon('trash', 's16')}</button></div>`).join('')}</div>`
        : '<div class="empty b-m">Zatím nic. Přidej první položku.</div>'}
        ${items.length ? '<span class="b-s muted" style="text-align:center">Klepnutím na jídlo zobrazíš hodnoty a upravíš množství.</span>' : ''}
        <button class="btn primary full" data-act="add" type="button">${icon('plus', 's20')}Přidat potravinu</button>`;
    },
    actions: {
      del(el, sh) { update(s => { const m = day(selKey).meals[meal]; const i = m.findIndex(x => x.id === el.dataset.id); if (i >= 0) m.splice(i, 1); }); sh.rerender(); },
      add(_, sh) { sh.close(); openAdd(meal); },
      async open(el, sh) {
        const item = (peekDay(selKey).meals[meal] || []).find(x => x.id === el.dataset.id); if (!item) return;
        const food = photos.get(item.id) || await foodOf(item);
        sh.close(); openAdd(meal, 'search', { item, food });
      },
    },
  });
  (peekDay(selKey).meals[meal] || []).forEach(async x => {
    const f = await foodOf(x); if (!f) return;
    photos.set(x.id, f);
    const t = sheet.el.querySelector(`[data-photo="${x.id}"]`); if (t) t.innerHTML = thumb(f);
  });
}

/**
 * Panel přidání potraviny: hledání, vlastní položka, čárový kód (kamera / fotka / ručně).
 * S `edit` = { item, food } ukáže detail už zapsané položky a uloží změnu na její místo.
 */
export function openAdd(meal = defaultMeal(), tab = 'search', edit = null) {
  const st = { meal, tab, q: '', picked: null, units: [], unit: 'g', count: 100, stop: null, scanning: false, loading: null, hits: [], world: null, db: 'load', chain: '' };
  let worldTimer = 0, worldRun = 0;
  const stopCam = () => { st.scanning = false; if (st.stop) { st.stop(); st.stop = null; } };

  // ---------- množství: gramy, kusy, plátky, porce… ----------
  const unit = () => st.units.find(u => u.k === st.unit);
  const factor = () => { const u = unit(); return st.picked.per100 ? st.count * (u.g || 0) / 100 : st.count / u.base; };
  const values = () => scale(st.picked, factor());
  const amountText = () => {
    const p = st.picked, u = unit(), n = fmtDec(st.count, st.count % 1 ? 1 : 0);
    if (u.free) return `${st.count !== 1 ? n + '× ' : ''}${p.portion}`;
    if (u.k === 'g') return `${n} g`;
    return `${n} ${unitWord(u.k, st.count)}${u.g ? ` · ${fmtInt(st.count * u.g)} g` : ''}`;
  };
  function setPicked(p) {
    const saved = getState().settings.pieces || {};
    st.picked = p; st.units = unitsFor(p, saved);
    const d = defaultAmount(p, st.units, saved); st.unit = d.k; st.count = d.n;
  }

  // zapsaná položka: potravina z databáze, jinak hodnoty dopočítané z toho, co je zapsané
  if (edit) {
    const { item } = edit, a = parseAmount(item.amount), g = a?.g;
    const per = k => +(item[k] / g * 100).toFixed(1);
    const p = edit.food || (g > 0 ? { name: item.name, title: item.name, src: 'own', code: item.code, state: item.state || '', per100: { kcal: per('kcal'), protein: per('protein'), carbs: per('carbs'), fat: per('fat') } }
      : { name: item.name, portion: item.amount || '1 porce', kcal: item.kcal, protein: item.protein, carbs: item.carbs, fat: item.fat });
    setPicked(p);
    if (p.per100 && g > 0) {
      let u = a.k && st.units.find(x => x.k === a.k);
      if (a.k && a.k !== 'g' && !u) st.units.push(u = { k: a.k, g: null });
      if (u && u.k !== 'g') { if (!u.g || Math.abs(u.g * a.n - g) > 1) u.g = +(g / a.n).toFixed(1); st.unit = u.k; st.count = a.n; }
      else { st.unit = 'g'; st.count = g; }
    }
  }

  /** Výsledek dole: kalorie s poměrem živin a kolik to je z denního cíle. */
  const resultHtml = () => {
    const v = values(), k = selKey || dateKey(), goal = targetsFor(k), left = goal.kcal - dayTotals(k).kcal - v.kcal + (edit?.item.kcal || 0);
    const e = [['Bílkoviny', v.protein, goal.protein, 'blue', 4], ['Sacharidy', v.carbs, goal.carbs, 'orange', 4], ['Tuky', v.fat, goal.fat, 'violet', 9]];
    const sum = e.reduce((a, x) => a + x[1] * x[4], 0), S = 104, T = 9, r = (S - T) / 2, c = 2 * Math.PI * r;
    const parts = e.filter(x => sum && x[1] * x[4] / sum > 0.005), gap = parts.length > 1 ? 4 : 0; let at = 0;
    const arcs = parts.map(x => { const len = x[1] * x[4] / sum * c, o = at; at += len;
      return `<circle cx="${S / 2}" cy="${S / 2}" r="${r}" fill="none" stroke="var(--${x[3]})" stroke-width="${T}" stroke-dasharray="${Math.max(1, len - gap)} ${c}" stroke-dashoffset="${-o}"/>`; }).join('');
    return `<div class="food-sum">
      <div class="ring" style="--s:${S}px"><svg viewBox="0 0 ${S} ${S}" aria-hidden="true"><circle class="track" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${T}"/>${arcs}</svg>
        <div class="ring-c"><span class="kcal-num num" style="font-size:${v.kcal > 9999 ? 26 : 34}px">${fmtInt(v.kcal)}</span><span class="b-s muted" style="font-size:11px">kcal</span></div></div>
      <div class="macro-rows">${e.map(([l, x, g, col]) => `<div class="macro-row">
        <span class="b-s">${l}</span><span class="t-s num">${fmtDec(x, x % 1 ? 1 : 0)} g</span>
        ${progress(g ? x / g : 0, col)}</div>`).join('')}</div>
    </div>
    <span class="b-s muted" style="text-align:center">${left >= 0 ? `${edit ? 'Do cíle zbývá' : 'Po přidání zbývá do cíle'} ${fmtInt(left)} kcal` : `${edit ? 'Jsi' : 'Po přidání budeš'} ${fmtInt(-left)} kcal nad cílem`}</span>`;
  };

  const amountHtml = () => {
    const u = unit(), quick = u.k === 'g' ? [50, 100, 150, 200, 300] : [0.5, 1, 2, 3, 4, 5], w = unitWord(u.k, 1);
    return `<div class="card amount-card">
      ${st.units.length > 1 ? `<div class="tabs-seg">${st.units.map(x => `<button class="${x.k === u.k ? 'sel' : ''}" data-act="unit" data-k="${x.k}" type="button">${unitTab(x.k)}</button>`).join('')}</div>` : ''}
      <div class="stepper">
        <button class="icon-btn" data-act="step" data-n="-1" type="button" aria-label="Méně">${icon('minus', 's20')}</button>
        <label><input class="num" id="count" type="text" inputmode="decimal" maxlength="6" autocomplete="off" aria-label="Množství" value="${fmtCount(st.count)}"><span class="b-s muted"><span id="count-unit"></span><span id="amount-g"></span></span></label>
        <button class="icon-btn" data-act="step" data-n="1" type="button" aria-label="Více">${icon('plus', 's20')}</button>
      </div>
      <div class="quick">${quick.map(q => `<button data-act="quick" data-n="${q}" type="button">${q === 0.5 ? '½' : q}</button>`).join('')}</div>
      ${st.picked.per100 && u.k !== 'g' ? `<label class="piece ${u.g ? '' : 'need'}" id="piece"><span class="b-s">${u.g ? `1 ${esc(w)} váží` : `Kolik váží 1 ${esc(w)}?`}</span>
        <span class="row gap-6"><input class="input num" id="piece-g" type="text" inputmode="decimal" maxlength="6" autocomplete="off" placeholder="?" value="${u.g ? fmtCount(u.g) : ''}"><span class="b-s muted">g</span></span></label>` : ''}
    </div>`;
  };

  /** Přepočítá výsledek bez překreslení polí, aby při psaní nezmizela klávesnice. */
  function paint(sh) {
    const $ = q => sh.el.querySelector(q), u = unit();
    if (!$('#food-result')) return;
    $('#food-result').innerHTML = resultHtml();
    paintTable(sh);
    $('#count-unit').textContent = u.free ? '× porce' : unitWord(u.k, st.count);
    $('#amount-g').textContent = u.k !== 'g' && u.g ? ` · ${fmtInt(st.count * u.g)} g` : u.free ? ` · ${st.picked.portion}` : '';
    sh.el.querySelectorAll('[data-act="quick"]').forEach(b => b.classList.toggle('sel', +b.dataset.n === st.count));
    $('[data-act="confirm"]').disabled = !(factor() > 0);
  }
  const setCount = (n, sh) => { st.count = n; const i = sh.el.querySelector('#count'); if (i) i.value = fmtCount(n); paint(sh); };

  /** Tabulka jako na obalu: na 100 g a na zadané množství. */
  const tableHtml = () => {
    const p = st.picked, x = p.per100; if (!x) return '';
    const m = p.more || {}, k = factor(), u = unit(), g = st.count * (u.g || 0);
    const rows = [['Energie', x.kcal, 0, 'kcal'], ['', x.kcal * 4.184, 0, 'kJ'], ['Tuky', x.fat], ['z toho nasycené', m.sat, 1, 'g', 1], ['Sacharidy', x.carbs], ['z toho cukry', m.sugars, 1, 'g', 1], ['Vláknina', m.fiber], ['Bílkoviny', x.protein], ['Sůl', m.salt, 2]];
    const f = (v, d = 1, un = 'g') => (v == null ? '–' : `${fmtDec(v, d)} ${un}`);
    return `<table class="nutrition"><thead><tr><th>Nutriční hodnoty</th><th>100 g</th><th>${g ? `${fmtInt(g)} g` : 'Porce'}</th></tr></thead><tbody>${rows.map(([l, v, d, un, sub]) =>
      `<tr class="${sub ? 'sub' : ''} ${l ? '' : 'cont'}"><td>${l}</td><td class="num">${f(v, d, un)}</td><td class="num">${k > 0 ? f(v == null ? null : v * k, d, un) : '–'}</td></tr>`).join('')}</tbody></table>`;
  };
  const paintTable = sh => { const t = sh.el.querySelector('#nutrition'); if (t) t.innerHTML = tableHtml(); };

  // syrové × upravené: vysvětlení, kdy vážit, a přepnutí na druhý stav stejné potraviny
  const stateHtml = p => {
    const vs = variantsOf(p);
    if (!stateOf(p.state) || vs.length < 2) return '';
    return `<div class="chips-row scroll" id="variants" role="group" aria-label="V jakém stavu to vážíš?">${vs.map((v, i) => { const x = stateOf(v.state);
      const dup = vs.filter(o => o.state === v.state).length > 1;
      return `<button class="${v === p ? 'sel' : ''}" data-act="variant" data-i="${i}" type="button"><span class="row gap-6">${icon(x.raw ? 'leaf' : 'pan', 's14')}${esc(dup ? v.title : x.label)}</span></button>`; }).join('')}</div>`;
  };
  const stateTip = p => { const s = stateOf(p.state);
    return !s ? '' : p.state === 'd' ? 'Hodnoty platí pro suchý stav, važ před uvařením. ' : s.raw ? 'Hodnoty platí za syrova, važ před tepelnou úpravou. ' : 'Hodnoty platí po úpravě, važ hotové jídlo. '; };

  const mealTabs = () => `<div class="tabs-seg">${MEALS.map(m => `<button class="${m.key === st.meal ? 'sel' : ''}" data-act="meal" data-k="${m.key}" type="button">${m.label}</button>`).join('')}</div>`;

  // vybraná potravina: co to je, kolik jsi snědl a dole výsledek
  const pickedHtml = () => {
    const p = st.picked, x = p.per100;
    const sub = x ? [p.brand, p.quantity || (p.packageG ? `${fmtInt(p.packageG)} g` : '')].filter(Boolean).join(' · ') || ({ basic: 'Základní potravina', own: 'Zapsaná položka' }[p.src] || 'Neznámá značka') : `Moje potravina · ${p.portion}`;
    return `
      ${edit ? '' : `<button class="link back" data-act="${st.tab === 'scan' ? 'rescan' : 'unpick'}" type="button">${icon('back', 's16')}${st.tab === 'scan' ? 'Naskenovat jiný produkt' : 'Zpět na hledání'}</button>`}
      <div class="product">
        <span id="thumb">${thumb(p, 'big')}</span>
        <div class="col gap-4 grow" style="min-width:0">
          <span class="t-m" style="font-size:18px">${esc(p.title || p.name)}</span>
          <span class="b-s muted">${esc(sub)}</span>
          ${p.state || p.chain || p.nutri ? `<span class="row gap-6 wrap">${stateBadge(p.state)}${chainBadge(p)}${p.nutri ? `<span class="row gap-6 b-s muted"><span class="nutri ${p.nutri}">${p.nutri.toUpperCase()}</span>Nutri-Score</span>` : ''}</span>` : ''}
        </div>
      </div>
      ${x ? stateHtml(p) : ''}
      ${amountHtml()}
      ${x ? `<div class="card" id="nutrition" style="padding:6px 16px"></div>
      <p class="b-s muted" style="margin:0">${stateTip(p)}${p.src === 'basic' ? 'Průměrné hodnoty (USDA a Open Food Facts).' : p.src === 'own' ? 'Hodnoty dopočítané ze zapsané položky.' : `${p.code ? `EAN ${esc(p.code)}. ` : ''}Zkontroluj, že údaje odpovídají obalu. Data a fotka: Open Food Facts (ODbL, CC BY-SA).`}<span id="credit"></span></p>` : ''}
      <div class="col gap-8"><span class="lbl muted">Kam to zapsat</span>${mealTabs()}</div>
      <div class="food-foot"><div id="food-result" class="col gap-10"></div>
        <button class="btn primary full" data-act="confirm" type="button">${icon('check', 's18')}${edit ? 'Uložit' : 'Přidat do'}: ${mealLabel(st.meal)}</button></div>`;
  };
  const listHtml = () => {
    const r = searchFoods(st.q, getState().customFoods, st.chain);
    const have = new Set(r.products.map(p => p.code));
    const world = (st.world?.list || []).filter(p => !have.has(p.code) && (!st.chain || p.chains.includes(st.chain)));
    st.hits = [];
    const row = f => {
      const i = st.hits.push(f) - 1, v = f.per100 || f, sub = f.per100 ? f.brand : f.portion;
      return `<button class="food-item" data-act="pick" data-i="${i}" type="button">
      ${thumb(f)}
      <span class="col gap-2 grow" style="min-width:0"><span class="t-s">${esc(f.title || f.name)}</span>
        ${f.state || f.chain || sub ? `<span class="row gap-6 wrap b-s muted">${stateBadge(f.state)}${chainBadge(f)}${sub ? `<span>${esc(sub)}</span>` : ''}</span>` : ''}
        <span class="b-s muted num">B ${fmtDec(v.protein, v.protein % 1 ? 1 : 0)} · S ${fmtDec(v.carbs, v.carbs % 1 ? 1 : 0)} · T ${fmtDec(v.fat, v.fat % 1 ? 1 : 0)} g</span></span>
      <span class="col" style="align-items:flex-end;white-space:nowrap"><span class="t-s num">${fmtInt(v.kcal)} kcal</span><span class="b-s muted" style="font-size:11px">${f.per100 ? 'na 100 g' : 'porce'}</span></span></button>`;
    };
    const group = (label, items) => (items.length ? `<span class="lbl muted food-group">${label}</span>${items.map(row).join('')}` : '');
    const html = group('Moje potraviny', r.own) + group('Základní potraviny', r.basic) + group(st.chain ? `Produkty ${CHAINS[st.chain]}` : 'Obchody v Česku a okolí', r.products) + group('Další produkty z Evropy', world);
    const busy = st.db === 'load' ? 'Načítám databázi…' : st.world?.busy ? 'Hledám v dalších evropských produktech…'
      : st.db === 'fail' ? 'Databázi produktů se nepodařilo načíst. Zkontroluj připojení.' : '';
    return html + (busy ? `<div class="b-s muted food-note">${busy}</div>` : '')
      || '<div class="empty b-m">Nic nenalezeno. Zkus jiný název, záložku „Čárový kód“ nebo „Vlastní“.</div>';
  };
  const scanHtml = () => st.loading ? `
      <div class="card" style="align-items:center;text-align:center;gap:10px;padding:28px 18px">
        <span class="chip-ico bg-accent">${icon('search', 's20')}</span>
        <span class="t-s">Hledám produkt…</span><span class="b-s muted">EAN ${esc(st.loading)}</span>
      </div>` : `
      <div class="scanner" id="scanner">
        <video id="scan-video" playsinline muted></video>
        <div class="placeholder"><div class="col gap-8" style="align-items:center">${icon('scan', 's28')}<span class="b-s">Namiř fotoaparát na čárový kód</span></div></div>
        <span class="scan-hint" hidden>Drž kód v rámečku, než se načte</span>
      </div>
      <div class="fields">
        <button class="btn primary" data-act="cam" type="button" style="height:48px">${icon('camera', 's18')}Skenovat</button>
        <label class="btn secondary" style="height:48px;cursor:pointer">${icon('image', 's18')}Z fotky<input type="file" id="scan-file" accept="image/*" capture="environment" hidden></label>
      </div>
      <div class="fields"><input class="input num" id="code" inputmode="numeric" placeholder="Nebo zadej číslo kódu" autocomplete="off">
        <button class="btn secondary" data-act="lookup" type="button" style="height:48px;border-radius:14px;flex:0 0 56px" aria-label="Vyhledat kód">${icon('search', 's18')}</button></div>
      <p class="b-s muted" style="margin:0">V databázi je ${fmtDec(DB_INFO.codes / 1e6, 1)} milionu produktů z celého světa. Data: Open Food Facts (ODbL).</p>`;

  const sheet = openSheet({
    title: edit ? 'Detail jídla' : 'Přidat jídlo',
    eyebrow: edit ? `${mealLabel(meal)} · ${fmtDateShort(parseKey(selKey))}` : '',
    render: () => (st.picked ? pickedHtml() : `
      ${mealTabs()}
      <div class="tabs-seg">${[['search', 'Hledat'], ['custom', 'Vlastní'], ['scan', 'Čárový kód']].map(([k, l]) => `<button class="${k === st.tab ? 'sel' : ''}" data-act="tab" data-k="${k}" type="button">${l}</button>`).join('')}</div>
      ${st.tab === 'search' ? `
        <label class="field"><input class="input" id="food-q" type="search" placeholder="Hledat potravinu…" value="${esc(st.q)}" autocomplete="off"></label>
        <div class="chips-row scroll" role="group" aria-label="Obchod">${[['', 'Vše'], ...Object.entries(CHAINS)].map(([k, l]) => `<button class="${k === st.chain ? 'sel' : ''}" data-act="chain" data-k="${k}" type="button">${l}</button>`).join('')}</div>
        <div class="card" id="food-list" style="gap:0;padding:2px 14px">${listHtml()}</div>
        <p class="b-s muted" style="margin:0">Data: Open Food Facts (ODbL) a USDA. Hodnoty jsou orientační.</p>` : ''}
      ${st.tab === 'custom' ? `
        <label class="field"><span>Název</span><input class="input" id="c-name" maxlength="60" placeholder="Např. Domácí guláš"></label>
        <label class="field"><span>Porce</span><input class="input" id="c-portion" maxlength="40" placeholder="Např. 1 ks, 100 g nebo 1 talíř"></label>
        <div class="fields"><label class="field"><span>Kalorie (kcal)</span><input class="input num" id="c-kcal" type="number" inputmode="decimal"></label>
          <label class="field"><span>Bílkoviny (g)</span><input class="input num" id="c-p" type="number" inputmode="decimal"></label></div>
        <div class="fields"><label class="field"><span>Sacharidy (g)</span><input class="input num" id="c-c" type="number" inputmode="decimal"></label>
          <label class="field"><span>Tuky (g)</span><input class="input num" id="c-f" type="number" inputmode="decimal"></label></div>
        <button class="btn primary full" data-act="custom" type="button">Přidat a uložit potravinu</button>` : ''}
      ${st.tab === 'scan' ? scanHtml() : ''}`),
    onMount: sh => {
      const q = sh.el.querySelector('#food-q');
      if (q) q.addEventListener('input', () => { st.q = q.value; queueWorld(sh); showList(sh); });
      const c = sh.el.querySelector('#count'), w = sh.el.querySelector('#piece-g');
      if (c) {
        c.addEventListener('focus', () => c.select());
        c.addEventListener('input', () => { st.count = Math.max(0, num(c.value, 0)); paint(sh); });
        paint(sh);
        const v = sh.el.querySelector('#variants .sel'); if (v) v.parentElement.scrollLeft = v.offsetLeft - 40;
      }
      if (w) w.addEventListener('input', () => {
        const u = unit(), g = num(w.value, 0);
        u.g = g > 0 && g <= 5000 ? g : null; u.own = !!u.g;
        sh.el.querySelector('#piece').classList.toggle('need', !u.g);
        paint(sh);
      });
      const f = sh.el.querySelector('#scan-file');
      if (f) f.addEventListener('change', async () => {
        const file = f.files[0]; if (!file) return;
        stopCam(); toast('Čtu kód z fotky…');
        try {
          const code = await scanImageFile(file);
          if (code) await doLookup(code, sh);
          else toast('Na fotce jsem kód nenašel. Vyfoť ho zblízka a ostře, nebo zadej číslo.', 4000);
        } catch { toast('Čtečku kódů se nepodařilo načíst. Jsi online?'); }
      });
    },
    onClose: stopCam,
    actions: {
      meal(el, sh) { if (st.scanning) { st.meal = el.dataset.k; sh.el.querySelectorAll('[data-act="meal"]').forEach(b => b.classList.toggle('sel', b === el)); return; } st.meal = el.dataset.k; sh.rerender(); },
      tab(el, sh) { stopCam(); st.tab = el.dataset.k; sh.rerender(); },
      pick(el, sh) { const f = st.hits[+el.dataset.i]; if (f) showProduct(f, sh); },
      chain(el, sh) {
        st.chain = el.dataset.k;
        sh.el.querySelectorAll('[data-act="chain"]').forEach(b => b.classList.toggle('sel', b === el));
        showList(sh);
      },
      variant(el, sh) { const v = variantsOf(st.picked)[+el.dataset.i]; if (!v) return;
        const k = st.unit, n = st.count, own = unit().own && unit().g; // množství zůstane, vlastní váha kusu taky
        setPicked(v);
        const u = st.units.find(x => x.k === k);
        if (u) { st.unit = k; st.count = n; if (own) { u.g = own; u.own = true; } }
        sh.rerender(); loadMore(sh);
      },
      unpick(_, sh) { st.picked = null; sh.rerender(); },
      unit(el, sh) {
        const grams = st.count * (unit().g || 0); st.unit = el.dataset.k; const u = unit();
        st.count = u.k === 'g' ? Math.round(grams) || 100 : u.k === 'baleni' || !u.g || !grams ? 1 : Math.min(99, Math.max(0.5, Math.round(grams / u.g * 2) / 2));
        sh.rerender();
      },
      step(el, sh) {
        const d = +el.dataset.n, n = st.count;
        if (st.unit === 'g') return setCount(Math.min(5000, Math.max(5, d > 0 ? Math.floor(n / 10) * 10 + 10 : Math.ceil(n / 10) * 10 - 10)), sh);
        setCount(d > 0 ? (n < 1 ? (n < 0.5 ? 0.5 : 1) : Math.min(99, n + 1)) : n <= 1 ? 0.5 : Math.max(1, n - 1), sh);
      },
      quick(el, sh) { setCount(+el.dataset.n, sh); },
      rescan(_, sh) { st.picked = null; st.tab = 'scan'; sh.rerender(); startCam(sh); },
      confirm(_, sh) {
        const p = st.picked;
        const u = unit(), v = values();
        if (!(factor() > 0) || !(v.kcal >= 0)) return toast('Zadej platné množství.');
        if (u.own) update(s => { (s.settings.pieces ||= {})[unitKey(p, u.k)] = u.g; }); // příště se váha kusu předvyplní
        const item = { name: p.name, ...(p.code ? { code: p.code } : {}), ...(p.state ? { state: p.state } : {}), amount: amountText(), ...v };
        if (edit) {
          update(() => {
            const meals = day(selKey).meals, i = meals[meal].findIndex(x => x.id === edit.item.id); if (i < 0) return;
            const next = { id: edit.item.id, t: edit.item.t, ...item };
            if (st.meal === meal) meals[meal][i] = next; else { meals[meal].splice(i, 1); meals[st.meal].push(next); }
          });
          toast(`Uloženo: ${item.name} (${fmtInt(item.kcal)} kcal)`);
        } else addItem(st.meal, item);
        sh.close();
      },
      custom(_, sh) {
        const g = id => sh.el.querySelector(id).value.trim();
        const name = g('#c-name'), kcal = num(g('#c-kcal'), NaN);
        if (!name || !(kcal >= 0)) return toast('Vyplň název a kalorie.');
        const f = { name, portion: g('#c-portion') || '1 porce', kcal, protein: num(g('#c-p')), carbs: num(g('#c-c')), fat: num(g('#c-f')) };
        update(s => { s.customFoods = [f, ...s.customFoods.filter(x => x.name !== name)].slice(0, 100); });
        addItem(st.meal, { name: f.name, amount: f.portion, kcal: f.kcal, protein: f.protein, carbs: f.carbs, fat: f.fat });
        sh.close();
      },
      cam(_, sh) { startCam(sh); },
      async lookup(_, sh) {
        const code = sh.el.querySelector('#code').value.replace(/\D/g, '');
        if (code.length < 8) return toast('Zadej celé číslo kódu (8–13 číslic).');
        stopCam(); await doLookup(code, sh);
      },
    },
  });

  function showList(sh) { const el = sh.el.querySelector('#food-list'); if (el) el.innerHTML = listHtml(); }

  // zahraniční produkty se dohledají až po krátké pauze v psaní
  function queueWorld(sh) {
    clearTimeout(worldTimer); const run = ++worldRun, q = st.q;
    if (q.trim().length < 3) { st.world = null; return; }
    st.world = { list: st.world?.list || [], busy: true };
    worldTimer = setTimeout(async () => {
      let list = []; try { list = await searchWorld(q); } catch { /* offline: stačí výsledky z telefonu */ }
      if (run === worldRun) { st.world = { list, busy: false }; showList(sh); }
    }, 350);
  }

  function showProduct(p, sh) {
    setPicked(p); sh.rerender(); sh.el.scrollTop = 0; loadMore(sh);
  }

  /** Doplní, co se stahuje zvlášť: chybějící fotku a živiny produktu, u základních potravin autora fotky. */
  async function loadMore(sh) {
    const p = st.picked, here = () => st.picked === p && sh.el.querySelector('#credit');
    if (p.photo) {
      const c = await photoCredit(p.photo).catch(() => null), el = here();
      if (c && el) el.innerHTML = ` Foto: <a class="link" href="https://commons.wikimedia.org/wiki/${encodeURIComponent(c[0])}" target="_blank" rel="noopener">${esc(c[1] || 'Wikimedia Commons')}</a>, ${esc(c[2])}, oříznuto.`;
    }
    if (p.src === 'off' && p.code && (!p.image || Object.values(p.more).some(v => v == null)) && await productMore(p) && here()) {
      paintTable(sh);
      if (p.image && !sh.el.querySelector('#thumb img')) sh.el.querySelector('#thumb').innerHTML = thumb(p, 'big');
    }
  }

  async function startCam(sh) {
    if (st.scanning) return;
    if (!navigator.mediaDevices?.getUserMedia) return toast('Kamera tu není dostupná – použij „Z fotky“.');
    const box = sh.el.querySelector('#scanner'), video = sh.el.querySelector('#scan-video');
    if (!box) return;
    st.scanning = true;
    box.classList.add('live'); box.querySelector('.placeholder').hidden = true; box.querySelector('.scan-hint').hidden = false;
    try {
      st.stop = await startLiveScan(video, code => { st.stop = null; st.scanning = false; navigator.vibrate?.(60); doLookup(code, sh); });
      if (!st.scanning && st.stop) stopCam(); // panel se mezitím zavřel
    } catch (e) {
      st.scanning = false;
      box.classList.remove('live'); box.querySelector('.placeholder').hidden = false; box.querySelector('.scan-hint').hidden = true;
      toast(e?.name === 'NotAllowedError' ? 'Přístup ke kameře je zamítnutý. Povol ho v nastavení prohlížeče, nebo použij „Z fotky“.'
        : 'Kameru se nepodařilo spustit. Zkus „Z fotky“.', 4500);
    }
  }

  async function doLookup(code, sh) {
    st.loading = code; st.tab = 'scan'; st.picked = null; sh.rerender();
    try {
      const p = await lookupBarcode(code);
      st.loading = null;
      if (!p) { toast(`Produkt ${code} v databázi není. Zadej ho jako vlastní.`, 3500); st.tab = 'custom'; sh.rerender(); return; }
      showProduct(p, sh);
    } catch { st.loading = null; sh.rerender(); toast('Nepodařilo se spojit s databází. Jsi online?'); }
  }
  if (edit) loadMore(sheet);
  loadLocal().then(() => { st.db = 'ok'; }, () => { st.db = 'fail'; }).then(() => showList(sheet));
  return sheet;
}

const fmtCount = n => String(+n.toFixed(1)).replace('.', ',');
function scale(x, k) { const f = x.per100 || x; return { kcal: Math.round(f.kcal * k), protein: +(f.protein * k).toFixed(1), carbs: +(f.carbs * k).toFixed(1), fat: +(f.fat * k).toFixed(1) }; }

export const actions = {
  day(el) { selKey = el.dataset.key; nav.refresh(); },
  week(el) { const k = dateKey(addDays(parseKey(selKey), +el.dataset.n)), t = dateKey(); selKey = k > t ? t : k; nav.refresh(); },
  calendar: () => openCalendar(),
  targets: () => openTargets(),
  workout: el => openWorkoutDetail(el.dataset.id),
  add(el, e) { e?.stopPropagation(); openAdd(el.dataset.meal || defaultMeal()); },
  scan() { openAdd(defaultMeal(), 'scan'); },
  meal(el) { openMeal(el.dataset.meal); },
  glass(el) {
    const i = +el.dataset.i, g = getState().settings.waterGoal / GLASSES;
    update(s => { const d = day(selKey); d.water = d.water >= (i + 1) * g - 1 ? Math.round(i * g) : Math.round((i + 1) * g); });
  },
};

