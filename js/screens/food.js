// 03 — Strava: kalorie, makra, jídla, pitný režim, přidávání potravin a čtečka čárových kódů.
import { getState, update, day, dateKey, parseKey, addDays, peekDay, uid } from '../store.js';
import { MEALS, dayTotals, kcalGoal, macroGoals, fmtInt, fmtDec, fmtDateLong, weekStart, dayShort } from '../calc.js';
import { esc, icon, ring, openSheet, toast, num } from '../ui.js';
import { FOODS, searchFoods, lookupBarcode } from '../foods.js';
import { nav } from '../services.js';

let selKey = null;
const GLASSES = 8;

export function render() {
  const today = dateKey();
  if (!selKey || selKey > today) selKey = today;
  const s = getState(), sel = parseKey(selKey);
  const t = dayTotals(selKey), kg = kcalGoal(), mg = macroGoals();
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

  <div class="days">
    ${Array.from({ length: 7 }, (_, i) => { const x = addDays(ws, i), k = dateKey(x);
      return `<button class="day ${k === selKey ? 'sel' : ''}" data-act="day" data-key="${k}" type="button" ${k > today ? 'disabled' : ''}>
        <span class="b-s muted" style="font-size:11px">${dayShort(x)}</span>
        <span class="t-s num">${x.getDate()}</span></button>`; }).join('')}
  </div>

  <div class="card row gap-18" style="flex-direction:row;align-items:center">
    ${ring(128, 12, t.kcal / kg, remaining >= 0 ? 'accent' : 'red', `<span class="d-l num">${fmtInt(Math.abs(remaining))}</span><span class="b-s muted" style="font-size:11px">${remaining >= 0 ? 'zbývá kcal' : 'kcal nad cílem'}</span>`)}
    <div class="col gap-14 grow">
      ${[['Přijato', t.kcal, 'food', 'orange'], ['Spáleno', t.burned, 'flame', 'red'], ['Denní cíl', kg, 'bolt', 'accent']].map(([l, v, ic, c]) => `
      <div class="row gap-10"><span class="chip-ico bg-${c}">${icon(ic, 's18')}</span>
        <div class="col"><span class="b-s muted" style="font-size:11px">${l}</span><span class="t-s num">${fmtInt(v)} kcal</span></div></div>`).join('')}
    </div>
  </div>

  <div class="card row" style="flex-direction:row">
    ${[['Bílkoviny', t.protein, mg.protein, 'blue'], ['Sacharidy', t.carbs, mg.carbs, 'orange'], ['Tuky', t.fat, mg.fat, 'violet']].map(([l, v, g, c]) => `
    <div class="macro-col">
      ${ring(64, 7, v / g, c, `<span class="t-s num" style="font-size:13px">${Math.round(v / g * 100)} %</span>`)}
      <span class="b-s muted">${l}</span>
      <span class="t-s num" style="font-size:13px">${fmtInt(v)} / ${fmtInt(g)} g</span>
    </div>`).join('')}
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
  update(s => { day(selKey || dateKey()).meals[meal].push({ id: uid(), t: Date.now(), ...item }); });
  toast(`Přidáno: ${item.name} (${fmtInt(item.kcal)} kcal)`);
}

function openMeal(meal) {
  openSheet({
    title: mealLabel(meal), eyebrow: fmtDateLong(parseKey(selKey)),
    render: () => {
      const items = peekDay(selKey).meals[meal] || [];
      return `${items.length ? `<div class="card" style="gap:0;padding:6px 14px">${items.map(x => `
        <div class="food-item"><div class="col gap-2 grow"><span class="t-s">${esc(x.name)}</span>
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

/** Panel přidání potraviny: hledání, vlastní položka, čárový kód. */
export function openAdd(meal = defaultMeal(), tab = 'search') {
  const st = { meal, tab, q: '', picked: null, factor: 1, grams: 100, stream: null, scanning: false };
  const stopCam = () => { st.scanning = false; st.stream?.getTracks().forEach(t => t.stop()); st.stream = null; };

  const pickedHtml = () => {
    const p = st.picked;
    const v = p.per100 ? scale(p.per100, st.grams / 100) : scale(p, st.factor);
    return `<div class="card" style="gap:14px">
      <div class="row between gap-10"><div class="col gap-2 grow"><span class="t-s">${esc(p.name)}</span><span class="b-s muted">${p.per100 ? 'Hodnoty na 100 g' : esc(p.portion)}</span></div>
        <button class="link" data-act="unpick" type="button">Změnit</button></div>
      ${p.per100 ? `<label class="field"><span>Množství (g)</span><input class="input num" id="grams" type="number" inputmode="decimal" value="${st.grams}"></label>`
        : `<div class="row between"><span class="b-m muted">Počet porcí</span><div class="row gap-12">
          <button class="icon-btn" data-act="fminus" type="button" aria-label="Méně">${icon('minus', 's18')}</button>
          <span class="d-s num" style="min-width:44px;text-align:center">${fmtDec(st.factor, st.factor % 1 ? 1 : 0)}×</span>
          <button class="icon-btn" data-act="fplus" type="button" aria-label="Více">${icon('plus', 's18')}</button></div></div>`}
      <div class="row between" id="picked-vals"><span class="d-m num">${fmtInt(v.kcal)} <span class="b-s muted">kcal</span></span>
        <span class="b-s muted">B ${fmtInt(v.protein)} · S ${fmtInt(v.carbs)} · T ${fmtInt(v.fat)} g</span></div>
      <button class="btn primary full" data-act="confirm" type="button">Přidat do: ${mealLabel(st.meal)}</button></div>`;
  };
  const listHtml = () => {
    const res = searchFoods(st.q, getState().customFoods);
    return res.length ? res.map((f, i) => `<button class="food-item" data-act="pick" data-i="${i}" type="button">
      <div class="col gap-2 grow"><span class="t-s">${esc(f.name)}</span><span class="b-s muted">${esc(f.portion)}</span></div>
      <span class="t-s num">${fmtInt(f.kcal)} <span class="b-s muted">kcal</span></span></button>`).join('')
      : '<div class="empty b-m">Nic nenalezeno. Zkus záložku „Vlastní“.</div>';
  };

  const sheet = openSheet({
    title: 'Přidat jídlo',
    render: () => `
      <div class="tabs-seg">${MEALS.map(m => `<button class="${m.key === st.meal ? 'sel' : ''}" data-act="meal" data-k="${m.key}" type="button">${m.label}</button>`).join('')}</div>
      ${st.picked ? pickedHtml() : `
      <div class="tabs-seg">${[['search', 'Hledat'], ['custom', 'Vlastní'], ['scan', 'Čárový kód']].map(([k, l]) => `<button class="${k === st.tab ? 'sel' : ''}" data-act="tab" data-k="${k}" type="button">${l}</button>`).join('')}</div>
      ${st.tab === 'search' ? `
        <label class="field"><input class="input" id="food-q" type="search" placeholder="Hledat potravinu…" value="${esc(st.q)}" autocomplete="off"></label>
        <div class="card" id="food-list" style="gap:0;padding:2px 14px">${listHtml()}</div>
        <p class="b-s muted" style="margin:0">Hodnoty jsou orientační.</p>` : ''}
      ${st.tab === 'custom' ? `
        <label class="field"><span>Název</span><input class="input" id="c-name" maxlength="60" placeholder="Např. Domácí guláš"></label>
        <label class="field"><span>Porce</span><input class="input" id="c-portion" maxlength="40" placeholder="1 talíř"></label>
        <div class="fields"><label class="field"><span>Kalorie (kcal)</span><input class="input num" id="c-kcal" type="number" inputmode="decimal"></label>
          <label class="field"><span>Bílkoviny (g)</span><input class="input num" id="c-p" type="number" inputmode="decimal"></label></div>
        <div class="fields"><label class="field"><span>Sacharidy (g)</span><input class="input num" id="c-c" type="number" inputmode="decimal"></label>
          <label class="field"><span>Tuky (g)</span><input class="input num" id="c-f" type="number" inputmode="decimal"></label></div>
        <button class="btn primary full" data-act="custom" type="button">Přidat a uložit potravinu</button>` : ''}
      ${st.tab === 'scan' ? `
        ${'BarcodeDetector' in window ? `<div class="scanner"><video id="scan-video" playsinline muted></video></div>
          <button class="btn secondary full" data-act="cam" type="button">${icon('scan', 's18')}${st.scanning ? 'Skenuji…' : 'Spustit kameru'}</button>`
          : '<div class="card b-s muted">Tento prohlížeč neumí číst kódy kamerou. Zadej číslo pod čárovým kódem ručně.</div>'}
        <div class="fields"><input class="input num" id="code" inputmode="numeric" placeholder="Číslo kódu (EAN)" autocomplete="off">
          <button class="btn primary" data-act="lookup" type="button" style="height:48px;border-radius:14px">${icon('search', 's18')}</button></div>
        <p class="b-s muted" style="margin:0">Data o produktu poskytuje otevřená databáze Open Food Facts.</p>` : ''}`}`,
    onMount: sh => {
      const q = sh.el.querySelector('#food-q');
      if (q) q.addEventListener('input', () => { st.q = q.value; sh.el.querySelector('#food-list').innerHTML = listHtml(); });
      const g = sh.el.querySelector('#grams');
      if (g) g.addEventListener('input', () => { st.grams = num(g.value, 0); const v = scale(st.picked.per100, st.grams / 100);
        sh.el.querySelector('#picked-vals').innerHTML = `<span class="d-m num">${fmtInt(v.kcal)} <span class="b-s muted">kcal</span></span><span class="b-s muted">B ${fmtInt(v.protein)} · S ${fmtInt(v.carbs)} · T ${fmtInt(v.fat)} g</span>`; });
      const v = sh.el.querySelector('#scan-video');
      if (v && st.stream) { v.srcObject = st.stream; v.play().catch(() => {}); }
    },
    onClose: stopCam,
    actions: {
      meal(el, sh) { st.meal = el.dataset.k; sh.rerender(); },
      tab(el, sh) { if (st.tab === 'scan') stopCam(); st.tab = el.dataset.k; sh.rerender(); },
      pick(el, sh) { st.picked = searchFoods(st.q, getState().customFoods)[+el.dataset.i]; st.factor = 1; sh.rerender(); },
      unpick(_, sh) { st.picked = null; sh.rerender(); },
      fminus(_, sh) { st.factor = Math.max(0.5, st.factor - 0.5); sh.rerender(); },
      fplus(_, sh) { st.factor = Math.min(10, st.factor + 0.5); sh.rerender(); },
      confirm(_, sh) {
        const p = st.picked;
        const v = p.per100 ? scale(p.per100, st.grams / 100) : scale(p, st.factor);
        if (!(v.kcal >= 0) || (p.per100 && st.grams <= 0)) return toast('Zadej platné množství.');
        addItem(st.meal, { name: p.name, amount: p.per100 ? `${fmtInt(st.grams)} g` : `${st.factor !== 1 ? fmtDec(st.factor, 1) + '× ' : ''}${p.portion}`, ...v });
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
      async cam(_, sh) {
        if (st.scanning) return;
        try {
          st.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        } catch { return toast('Kamera není dostupná nebo byl zamítnut přístup.'); }
        st.scanning = true; sh.rerender();
        const det = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        const video = sh.el.querySelector('#scan-video');
        const loop = async () => {
          if (!st.scanning) return;
          try { const codes = await det.detect(video); if (codes.length) { stopCam(); await doLookup(codes[0].rawValue, sh); return; } } catch { /* další snímek */ }
          setTimeout(loop, 250);
        };
        loop();
      },
      async lookup(_, sh) { const code = sh.el.querySelector('#code').value.replace(/\D/g, ''); if (code.length < 8) return toast('Zadej celé číslo kódu (8–13 číslic).'); await doLookup(code, sh); },
    },
  });

  async function doLookup(code, sh) {
    toast('Hledám produkt…');
    try {
      const p = await lookupBarcode(code);
      if (!p) { toast('Produkt nebyl nalezen. Zadej ho jako vlastní.'); st.tab = 'custom'; sh.rerender(); return; }
      st.picked = p; st.grams = 100; sh.rerender();
    } catch { toast('Nepodařilo se spojit s databází. Jsi online?'); }
  }
  return sheet;
}

function scale(f, k) { return { kcal: Math.round(f.kcal * k), protein: +(f.protein * k).toFixed(1), carbs: +(f.carbs * k).toFixed(1), fat: +(f.fat * k).toFixed(1) }; }

export const actions = {
  day(el) { selKey = el.dataset.key; nav.refresh(); },
  add(el, e) { e?.stopPropagation(); openAdd(el.dataset.meal || defaultMeal()); },
  scan() { openAdd(defaultMeal(), 'scan'); },
  meal(el) { openMeal(el.dataset.meal); },
  glass(el) {
    const i = +el.dataset.i, g = getState().settings.waterGoal / GLASSES;
    update(s => { const d = day(selKey); d.water = d.water >= (i + 1) * g - 1 ? Math.round(i * g) : Math.round((i + 1) * g); });
  },
};

