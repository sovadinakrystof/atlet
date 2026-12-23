// 03 — Strava: kalorie, makra, jídla, pitný režim, přidávání potravin a čtečka čárových kódů.
import { getState, update, day, dateKey, parseKey, addDays, peekDay, uid } from '../store.js';
import { MEALS, dayTotals, kcalGoal, macroGoals, fmtInt, fmtDec, fmtDateLong, weekStart, dayShort } from '../calc.js';
import { esc, icon, ring, openSheet, toast, num } from '../ui.js';
import { searchFoods, lookupBarcode } from '../foods.js';
import { startLiveScan, scanImageFile } from '../scanner.js';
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

/** Panel přidání potraviny: hledání, vlastní položka, čárový kód (kamera / fotka / ručně). */
export function openAdd(meal = defaultMeal(), tab = 'search') {
  const st = { meal, tab, q: '', picked: null, factor: 1, grams: 100, stop: null, scanning: false, loading: null };
  const stopCam = () => { st.scanning = false; if (st.stop) { st.stop(); st.stop = null; } };

  const valsHtml = v => `<span class="d-m num">${fmtInt(v.kcal)} <span class="b-s muted">kcal</span></span>
    <span class="b-s muted">B ${fmtInt(v.protein)} · S ${fmtInt(v.carbs)} · T ${fmtInt(v.fat)} g</span>`;

  // potvrzení naskenovaného produktu (hodnoty na 100 g)
  const productHtml = () => {
    const p = st.picked, v = scale(p.per100, st.grams / 100);
    const opts = [[100, '100 g']];
    if (p.servingG) opts.push([p.servingG, `1 porce · ${fmtInt(p.servingG)} g`]);
    if (p.packageG && p.packageG !== p.servingG) opts.push([p.packageG, `Celé balení · ${fmtInt(p.packageG)} g`]);
    return `<div class="card" style="gap:16px">
      <div class="product">
        <div class="thumb">${p.image ? `<img src="${esc(p.image)}" alt="" referrerpolicy="no-referrer">` : icon('food', 's28')}</div>
        <div class="col gap-4 grow" style="min-width:0">
          <span class="t-s">${esc(p.title)}</span>
          <span class="b-s muted">${esc([p.brand, p.quantity].filter(Boolean).join(' · ') || 'Neznámá značka')}</span>
          <span class="row gap-6 b-s muted">${p.nutri ? `<span class="nutri ${p.nutri}">${p.nutri.toUpperCase()}</span>Nutri-Score ·` : ''} EAN ${esc(p.code)}</span>
        </div>
      </div>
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
      <button class="btn secondary full" data-act="rescan" type="button">${icon('scan', 's18')}Naskenovat jiný produkt</button>
      <p class="b-s muted" style="margin:0">Zkontroluj, že údaje odpovídají obalu. Data poskytuje otevřená databáze Open Food Facts.</p>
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
    const res = searchFoods(st.q, getState().customFoods);
    return res.length ? res.map((f, i) => `<button class="food-item" data-act="pick" data-i="${i}" type="button">
      <div class="col gap-2 grow"><span class="t-s">${esc(f.name)}</span><span class="b-s muted">${esc(f.portion)}</span></div>
      <span class="t-s num">${fmtInt(f.kcal)} <span class="b-s muted">kcal</span></span></button>`).join('')
      : '<div class="empty b-m">Nic nenalezeno. Zkus záložku „Vlastní“ nebo „Čárový kód“.</div>';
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
      <p class="b-s muted" style="margin:0">Data o produktech poskytuje otevřená databáze Open Food Facts.</p>`;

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
      ${st.tab === 'scan' ? scanHtml() : ''}`}`,
    onMount: sh => {
      const q = sh.el.querySelector('#food-q');
      if (q) q.addEventListener('input', () => { st.q = q.value; sh.el.querySelector('#food-list').innerHTML = listHtml(); });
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
      pick(el, sh) { st.picked = searchFoods(st.q, getState().customFoods)[+el.dataset.i]; st.factor = 1; sh.rerender(); },
      unpick(_, sh) { st.picked = null; sh.rerender(); },
      fminus(_, sh) { st.factor = Math.max(0.5, st.factor - 0.5); sh.rerender(); },
      fplus(_, sh) { st.factor = Math.min(10, st.factor + 0.5); sh.rerender(); },
      grams(el, sh) { st.grams = +el.dataset.g; sh.rerender(); },
      rescan(_, sh) { st.picked = null; st.tab = 'scan'; sh.rerender(); startCam(sh); },
      confirm(_, sh) {
        const p = st.picked;
        const v = p.per100 ? scale(p.per100, st.grams / 100) : scale(p, st.factor);
        if (!(v.kcal >= 0) || (p.per100 && !(st.grams > 0))) return toast('Zadej platné množství.');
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
      cam(_, sh) { startCam(sh); },
      async lookup(_, sh) {
        const code = sh.el.querySelector('#code').value.replace(/\D/g, '');
        if (code.length < 8) return toast('Zadej celé číslo kódu (8–13 číslic).');
        stopCam(); await doLookup(code, sh);
      },
    },
  });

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
      st.picked = p; st.grams = p.servingG || 100; sh.rerender();
    } catch { st.loading = null; sh.rerender(); toast('Nepodařilo se spojit s databází. Jsi online?'); }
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

