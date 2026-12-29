// 03 — Strava: kalorie, makra, jídla, pitný režim, přidávání potravin a čtečka čárových kódů.
import { getState, update, day, dateKey, parseKey, addDays, peekDay, uid } from '../store.js';
import { MEALS, dayTotals, targetsFor, stampTargets, fmtInt, fmtDec, fmtDateLong, fmtDateShort, fmtMonthYear, fmtDurShort, weekStart, dayShort, cap } from '../calc.js';
import { esc, icon, ring, openSheet, toast, num } from '../ui.js';
import { searchFoods, searchWorld, lookupBarcode, productImage, loadLocal, variantsOf, stateOf, CHAINS, DB_INFO } from '../foods.js';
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
  openSheet({
    title: mealLabel(meal), eyebrow: fmtDateLong(parseKey(selKey)),
    render: () => {
      const items = peekDay(selKey).meals[meal] || [];
      return `${items.length ? `<div class="card" style="gap:0;padding:6px 14px">${items.map(x => `
        <div class="food-item"><div class="col gap-2 grow"><span class="t-s">${esc(x.name)}${x.state ? ' ' + stateBadge(x.state, true) : ''}</span>
          <span class="b-s muted">${esc(x.amount || '')} · B ${fmtInt(x.protein)} g · S ${fmtInt(x.carbs)} g · T ${fmtInt(x.fat)} g</span></div>
          <span class="t-s num">${fmtInt(x.kcal)}</span>
          <button class="icon-btn" data-act="del" data-id="${x.id}" type="button" aria-label="Odebrat" style="width:36px;height:36px">${icon('trash', 's16')}</button></div>`).join('')}</div>`
        : '<div class="empty b-m">Zatím nic. Přidej první položku.</div>'}
        <button class="btn primary full" data-act="add" type="button">${icon('plus', 's20')}Přidat potravinu</button>`;
    },
    actions: {
      del(el, sh) { update(s => { const m = day(selKey).meals[meal]; const i = m.findIndex(x => x.id === el.dataset.id); if (i >= 0) m.splice(i, 1); }); sh.rerender(); },
      add(_, sh) { sh.close(); openAdd(meal); },
    },
  });
}

/** Panel přidání potraviny: hledání, vlastní položka, čárový kód (kamera / fotka / ručně). */
export function openAdd(meal = defaultMeal(), tab = 'search') {
  const st = { meal, tab, q: '', picked: null, factor: 1, grams: 100, stop: null, scanning: false, loading: null, hits: [], world: null, db: 'load', chain: '' };
  let worldTimer = 0, worldRun = 0;
  const stopCam = () => { st.scanning = false; if (st.stop) { st.stop(); st.stop = null; } };

  const valsHtml = v => `<span class="d-m num">${fmtInt(v.kcal)} <span class="b-s muted">kcal</span></span>
    <span class="b-s muted">B ${fmtInt(v.protein)} · S ${fmtInt(v.carbs)} · T ${fmtInt(v.fat)} g</span>`;

  // syrové × upravené: vysvětlení, kdy vážit, a přepnutí na druhý stav stejné potraviny
  const stateHtml = p => {
    const s = stateOf(p.state); if (!s) return '';
    const vs = variantsOf(p);
    const tip = p.state === 'd' ? 'Hodnoty platí pro suchý stav. Važ před uvařením.' : s.raw ? 'Hodnoty platí za syrova. Važ před tepelnou úpravou.' : 'Hodnoty platí po úpravě. Važ hotové jídlo.';
    return `<div class="col gap-8">
      ${vs.length > 1 ? `<span class="lbl muted">V jakém stavu to vážíš?</span><div class="chips-row">${vs.map((v, i) => { const x = stateOf(v.state);
        const dup = vs.filter(o => o.state === v.state).length > 1;
        return `<button class="${v === p ? 'sel' : ''}" data-act="variant" data-i="${i}" type="button"><span class="row gap-6">${icon(x.raw ? 'leaf' : 'pan', 's14')}${esc(dup ? v.title : x.label)}</span></button>`; }).join('')}</div>` : ''}
      <span class="b-s muted">${tip}</span></div>`;
  };

  // potvrzení naskenovaného produktu (hodnoty na 100 g)
  const productHtml = () => {
    const p = st.picked, v = scale(p.per100, st.grams / 100);
    const opts = [[100, '100 g']];
    if (p.servingG && p.servingG !== 100) opts.push([p.servingG, `${esc(p.servingLabel || '1 porce')} · ${fmtInt(p.servingG)} g`]);
    if (p.packageG && p.packageG !== p.servingG && p.packageG !== 100) opts.push([p.packageG, `Celé balení · ${fmtInt(p.packageG)} g`]);
    return `<div class="card" style="gap:16px">
      <div class="product">
        <div class="thumb" id="thumb">${p.image ? `<img src="${esc(p.image)}" alt="" referrerpolicy="no-referrer">` : icon('food', 's28')}</div>
        <div class="col gap-4 grow" style="min-width:0">
          <span class="t-s">${esc(p.title)}</span>
          <span class="b-s muted">${esc([p.brand, p.quantity || (p.packageG ? `${fmtInt(p.packageG)} g` : '')].filter(Boolean).join(' · ') || (p.src === 'basic' ? 'Základní potravina' : 'Neznámá značka'))}</span>
          ${p.state || p.chain ? `<span class="row gap-6 wrap">${stateBadge(p.state)}${chainBadge(p)}</span>` : ''}
          ${p.code ? `<span class="row gap-6 b-s muted">${p.nutri ? `<span class="nutri ${p.nutri}">${p.nutri.toUpperCase()}</span>Nutri-Score ·` : ''} EAN ${esc(p.code)}</span>` : ''}
        </div>
      </div>
      ${stateHtml(p)}
      <div class="col gap-8"><span class="lbl muted">Na 100 g</span>
        <div class="n100">
          ${[['kcal', p.per100.kcal], ['Bílkoviny', p.per100.protein], ['Sacharidy', p.per100.carbs], ['Tuky', p.per100.fat]].map(([l, x], i) =>
            `<div><span class="t-s num">${i ? fmtDec(x, 1) : fmtInt(x)}${i ? ' g' : ''}</span><span class="b-s muted" style="font-size:11px">${l}</span></div>`).join('')}
        </div></div>
      <div class="col gap-8"><span class="lbl muted">Kolik jsi snědl?</span>
        <div class="chips-row">${opts.map(([g, l]) => `<button class="${Math.abs(st.grams - g) < 0.01 ? 'sel' : ''}" data-act="grams" data-g="${g}" type="button">${l}</button>`).join('')}</div>
        <label class="field"><span>Vlastní množství (g)</span><input class="input num" id="grams" type="number" inputmode="decimal" value="${+st.grams.toFixed(1)}"></label>
      </div>
      <div class="row between" id="picked-vals">${valsHtml(v)}</div>
      <button class="btn primary full" data-act="confirm" type="button">${icon('check', 's18')}Přidat do: ${mealLabel(st.meal)}</button>
      ${st.tab === 'scan' ? `<button class="btn secondary full" data-act="rescan" type="button">${icon('scan', 's18')}Naskenovat jiný produkt</button>`
        : `<button class="btn secondary full" data-act="unpick" type="button">${icon('search', 's18')}Zpět na hledání</button>`}
      <p class="b-s muted" style="margin:0">${p.src === 'basic' ? 'Průměrné hodnoty na 100 g (USDA a Open Food Facts).' : 'Zkontroluj, že údaje odpovídají obalu. Data: Open Food Facts, licence ODbL.'}</p>
    </div>`;
  };

  const pickedHtml = () => {
    const p = st.picked;
    if (p.per100) return productHtml();
    const v = scale(p, st.factor);
    return `<div class="card" style="gap:14px">
      <div class="row between gap-10"><div class="col gap-2 grow"><span class="t-s">${esc(p.name)}</span><span class="b-s muted">${esc(p.portion)}</span></div>
        <button class="link" data-act="unpick" type="button">Změnit</button></div>
      <div class="row between"><span class="b-m muted">Počet porcí</span><div class="row gap-12">
          <button class="icon-btn" data-act="fminus" type="button" aria-label="Méně">${icon('minus', 's18')}</button>
          <span class="d-s num" style="min-width:44px;text-align:center">${fmtDec(st.factor, st.factor % 1 ? 1 : 0)}×</span>
          <button class="icon-btn" data-act="fplus" type="button" aria-label="Více">${icon('plus', 's18')}</button></div></div>
      <div class="row between" id="picked-vals">${valsHtml(v)}</div>
      <button class="btn primary full" data-act="confirm" type="button">Přidat do: ${mealLabel(st.meal)}</button></div>`;
  };
  const listHtml = () => {
    const r = searchFoods(st.q, getState().customFoods, st.chain);
    const have = new Set(r.products.map(p => p.code));
    const world = (st.world?.list || []).filter(p => !have.has(p.code) && (!st.chain || p.chains.includes(st.chain)));
    st.hits = [];
    const row = f => {
      const i = st.hits.push(f) - 1, sub = f.per100 ? [f.brand, 'na 100 g'].filter(Boolean).join(' · ') : f.portion;
      return `<button class="food-item" data-act="pick" data-i="${i}" type="button">
      <div class="col gap-2 grow" style="min-width:0"><span class="t-s">${esc(f.title || f.name)}</span><span class="row gap-6 wrap b-s muted">${stateBadge(f.state)}${chainBadge(f)}<span>${esc(sub)}</span></span></div>
      <span class="t-s num" style="white-space:nowrap">${fmtInt((f.per100 || f).kcal)} <span class="b-s muted">kcal</span></span></button>`;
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
    title: 'Přidat jídlo',
    render: () => `
      <div class="tabs-seg">${MEALS.map(m => `<button class="${m.key === st.meal ? 'sel' : ''}" data-act="meal" data-k="${m.key}" type="button">${m.label}</button>`).join('')}</div>
      ${st.picked ? pickedHtml() : `
      <div class="tabs-seg">${[['search', 'Hledat'], ['custom', 'Vlastní'], ['scan', 'Čárový kód']].map(([k, l]) => `<button class="${k === st.tab ? 'sel' : ''}" data-act="tab" data-k="${k}" type="button">${l}</button>`).join('')}</div>
      ${st.tab === 'search' ? `
        <label class="field"><input class="input" id="food-q" type="search" placeholder="Hledat potravinu…" value="${esc(st.q)}" autocomplete="off"></label>
        <div class="chips-row scroll" role="group" aria-label="Obchod">${[['', 'Vše'], ...Object.entries(CHAINS)].map(([k, l]) => `<button class="${k === st.chain ? 'sel' : ''}" data-act="chain" data-k="${k}" type="button">${l}</button>`).join('')}</div>
        <div class="card" id="food-list" style="gap:0;padding:2px 14px">${listHtml()}</div>
        <p class="b-s muted" style="margin:0">Data: Open Food Facts (ODbL) a USDA. Hodnoty jsou orientační.</p>` : ''}
      ${st.tab === 'custom' ? `
        <label class="field"><span>Název</span><input class="input" id="c-name" maxlength="60" placeholder="Např. Domácí guláš"></label>
        <label class="field"><span>Porce</span><input class="input" id="c-portion" maxlength="40" placeholder="1 talíř"></label>
        <div class="fields"><label class="field"><span>Kalorie (kcal)</span><input class="input num" id="c-kcal" type="number" inputmode="decimal"></label>
          <label class="field"><span>Bílkoviny (g)</span><input class="input num" id="c-p" type="number" inputmode="decimal"></label></div>
        <div class="fields"><label class="field"><span>Sacharidy (g)</span><input class="input num" id="c-c" type="number" inputmode="decimal"></label>
          <label class="field"><span>Tuky (g)</span><input class="input num" id="c-f" type="number" inputmode="decimal"></label></div>
        <button class="btn primary full" data-act="custom" type="button">Přidat a uložit potravinu</button>` : ''}
      ${st.tab === 'scan' ? scanHtml() : ''}`}`,
    onMount: sh => {
      const q = sh.el.querySelector('#food-q');
      if (q) q.addEventListener('input', () => { st.q = q.value; queueWorld(sh); showList(sh); });
      const g = sh.el.querySelector('#grams');
      if (g) g.addEventListener('input', () => {
        st.grams = num(g.value, 0);
        sh.el.querySelector('#picked-vals').innerHTML = valsHtml(scale(st.picked.per100, st.grams / 100));
        sh.el.querySelectorAll('[data-act="grams"]').forEach(b => b.classList.toggle('sel', Math.abs(+b.dataset.g - st.grams) < 0.01));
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
      pick(el, sh) { const f = st.hits[+el.dataset.i]; if (!f) return; st.factor = 1; showProduct(f, sh); },
      chain(el, sh) {
        st.chain = el.dataset.k;
        sh.el.querySelectorAll('[data-act="chain"]').forEach(b => b.classList.toggle('sel', b === el));
        showList(sh);
      },
      variant(el, sh) { const v = variantsOf(st.picked)[+el.dataset.i]; if (v) { st.picked = v; sh.rerender(); } },
      unpick(_, sh) { st.picked = null; sh.rerender(); },
      fminus(_, sh) { st.factor = Math.max(0.5, st.factor - 0.5); sh.rerender(); },
      fplus(_, sh) { st.factor = Math.min(10, st.factor + 0.5); sh.rerender(); },
      grams(el, sh) { st.grams = +el.dataset.g; sh.rerender(); },
      rescan(_, sh) { st.picked = null; st.tab = 'scan'; sh.rerender(); startCam(sh); },
      confirm(_, sh) {
        const p = st.picked;
        const v = p.per100 ? scale(p.per100, st.grams / 100) : scale(p, st.factor);
        if (!(v.kcal >= 0) || (p.per100 && !(st.grams > 0))) return toast('Zadej platné množství.');
        addItem(st.meal, { name: p.name, ...(p.state ? { state: p.state } : {}), amount: p.per100 ? `${fmtInt(st.grams)} g` : `${st.factor !== 1 ? fmtDec(st.factor, 1) + '× ' : ''}${p.portion}`, ...v });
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
    st.picked = p; st.grams = p.servingG || 100; sh.rerender();
    if (p.code && !p.image) productImage(p.code).then(url => {
      if (!url) return;
      p.image = url;
      const t = st.picked === p && sh.el.querySelector('#thumb');
      if (t) t.innerHTML = `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">`;
    });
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
  loadLocal().then(() => { st.db = 'ok'; }, () => { st.db = 'fail'; }).then(() => showList(sheet));
  return sheet;
}

function scale(f, k) { return { kcal: Math.round(f.kcal * k), protein: +(f.protein * k).toFixed(1), carbs: +(f.carbs * k).toFixed(1), fat: +(f.fat * k).toFixed(1) }; }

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

