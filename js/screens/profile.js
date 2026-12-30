// 05 — Profil a pokrok: profil, hlavní cíl, objem tréninku, osobní rekordy, nastavení.
import { getState, update, dateKey, replaceState, resetState } from '../store.js';
import { profile, initials, monthStats, weeklyVolume, records, level, currentTargets, setWeight, stampTargets, SPORTS, DIET_GOALS, dietGoal, fmtInt, fmtDec, fmtRace, fmtMonthYear, cap } from '../calc.js';
import { esc, icon, openSheet, confirmSheet, toast, num, avatar, squareImage } from '../ui.js';
import { hr, connectHr, steps, enableStepCounting, disableStepCounting, nav } from '../services.js';
import { loadDemo } from '../demo.js';
import { openHealthSheet } from './watch.js';
import { openTargets } from './targets.js';
import { openDiet } from './diet.js';
import { goalCard, openGoal } from '../goals.js';

export function render() {
  const s = getState(), p = profile();
  const ms = monthStats(), vol = weeklyVolume(8), recs = records();
  const avg = vol.reduce((a, b) => a + b, 0) / vol.length;
  const vmax = Math.max(1, ...vol);
  const monthName = cap(new Date().toLocaleDateString('cs-CZ', { month: 'long' }));
  return `
  <header class="page-head">
    <div class="col gap-2"><span class="b-s muted">${p.since ? `Členem od ${fmtMonthYear(p.since)}` : 'Tvůj profil'}</span><span class="t-l">Profil</span></div>
    <button class="icon-btn" data-act="settings" type="button" aria-label="Nastavení">${icon('sliders', 's20')}</button>
  </header>

  <div class="card" style="gap:18px">
    <button class="row gap-16" data-act="edit" type="button" style="background:none;border:0;padding:0;text-align:left">
      ${avatar(p, 'xl')}
      <div class="col gap-4 grow">
        <span class="t-m" style="font-size:20px">${esc(p.name)}</span>
        <span class="b-s muted">${esc([p.sport, p.city].filter(Boolean).join(' · '))}</span>
        <div class="row gap-6" style="flex-wrap:wrap;padding-top:4px">
          <span class="pill soft" style="font-size:11px">${icon('bolt', 's14')}Úroveň ${level()}</span>
          <span class="pill" style="font-size:11px;background:var(--orange-soft);color:var(--orange)">${icon('trophy', 's14')}${s.workouts.length} tréninků</span>
        </div>
      </div>
    </button>
    <div class="divider-h"></div>
    <div class="row">
      ${[[fmtInt(ms.km), 'km', monthName], [ms.count, '', 'Tréninků'], [fmtInt(ms.hours), 'h', 'Aktivní čas']].map(([v, u, l]) => `
      <div class="col grow" style="align-items:center"><div class="row baseline gap-4"><span class="d-m num">${v}</span>${u ? `<span class="b-s muted">${u}</span>` : ''}</div><span class="b-s muted">${l}</span></div>`).join('')}
    </div>
  </div>

  ${goalCard()}

  <div class="card" style="gap:16px">
    <div class="row between">
      <div class="col"><span class="t-s">Objem tréninku</span><span class="b-s muted" style="font-size:11px">Posledních 8 týdnů</span></div>
      <div class="row baseline gap-4"><span class="d-m num">${fmtInt(avg)}</span><span class="b-s muted">km / týden</span></div>
    </div>
    <div class="bars">
      ${vol.map((v, i) => `<div class="b ${i === vol.length - 1 ? 'hi' : ''}"><span class="v">${v ? fmtInt(v) : ''}</span><i style="height:${Math.round(v / vmax * 80)}px"></i><span class="x">T${i + 1}</span></div>`).join('')}
    </div>
  </div>

  <div class="section-head"><span class="t-m">Osobní rekordy</span><span class="b-s muted">z tréninků</span></div>
  ${recs.length ? `<div class="card" style="gap:0;padding:6px">
    ${recs.map((r, i) => `<div class="row gap-12" style="padding:12px;${i ? 'border-top:1px solid var(--border)' : ''}">
      <span class="chip-ico bg-orange">${icon('trophy', 's18')}</span>
      <div class="col grow"><span class="t-s">${r.label}</span><span class="b-s muted" style="font-size:11px">${fmtMonthYear(r.date)}</span></div>
      <span class="d-s num">${fmtRace(r.time)}</span></div>`).join('')}
  </div>` : `<div class="card empty">${icon('trophy')}<span class="b-m">Rekordy se objeví po prvním běhu delším než 5 km.</span></div>`}`;
}

// ---------- editory ----------
export function openProfileEditor({ onboarding = false } = {}) {
  const p = { ...(getState().profile || { name: '', sex: 'm', age: 30, height: 178, weight: 75, sport: 'Běh', city: '' }) };
  const st = { sex: p.sex, sport: p.sport, photo: p.photo || null, diet: 'maintain' };
  openSheet({
    title: onboarding ? 'Vítej v ATLET' : 'Upravit profil',
    eyebrow: onboarding ? 'Pár údajů pro přesné výpočty' : '',
    full: onboarding, closable: !onboarding,
    render: () => `
      ${onboarding ? `<div class="row gap-12"><span class="chip-ico" style="background:var(--accent);color:var(--on-accent);width:52px;height:52px;border-radius:16px">${icon('logo', 'logo s34')}</span>
        <span class="b-m muted">Trénink, pohyb, výživa a regenerace na jednom místě. Data zůstávají jen v tomto zařízení.</span></div>` : ''}
      <div class="row gap-16">
        <label class="photo-pick" aria-label="Vybrat profilovou fotku">${avatar({ name: p.name || '?', photo: st.photo }, 'xl')}<span class="cam">${icon('camera', 's16')}</span><input type="file" id="p-photo" accept="image/*" hidden></label>
        <div class="col gap-4 grow"><span class="t-s">Profilová fotka</span><span class="b-s muted">Vyfoť se nebo vyber fotku z galerie.</span>
          ${st.photo ? '<button class="link" data-act="nophoto" type="button" style="align-self:flex-start;padding:4px 0">Odebrat fotku</button>' : ''}</div>
      </div>
      <label class="field"><span>Jméno</span><input class="input" id="p-name" maxlength="40" value="${esc(p.name)}" placeholder="Jak ti máme říkat?" autocomplete="given-name"></label>
      <div class="tabs-seg">${[['m', 'Muž'], ['f', 'Žena']].map(([k, l]) => `<button class="${st.sex === k ? 'sel' : ''}" data-act="sex" data-k="${k}" type="button">${l}</button>`).join('')}</div>
      <div class="fields">
        <label class="field"><span>Věk</span><input class="input num" id="p-age" type="number" inputmode="numeric" value="${p.age}"></label>
        <label class="field"><span>Výška (cm)</span><input class="input num" id="p-height" type="number" inputmode="numeric" value="${p.height}"></label>
        <label class="field"><span>Váha (kg)</span><input class="input num" id="p-weight" type="number" inputmode="decimal" value="${p.weight}"></label>
      </div>
      ${onboarding ? `<div class="col gap-8"><span class="b-s muted">Cíl jídelníčku</span>
        <div class="tabs-seg">${DIET_GOALS.map(g => `<button class="${st.diet === g.key ? 'sel' : ''}" data-act="diet" data-k="${g.key}" type="button">${g.label}</button>`).join('')}</div></div>` : ''}
      <div class="col gap-8"><span class="b-s muted">Hlavní sport</span>
        <div class="row gap-6 wrap">${SPORTS.map(x => `<button class="pill" data-act="sport" data-k="${x}" type="button" style="border:1px solid ${st.sport === x ? 'var(--accent)' : 'var(--border)'};${st.sport === x ? 'background:var(--accent);color:var(--on-accent)' : ''};padding:9px 14px;font-size:13px">${x}</button>`).join('')}</div></div>
      <label class="field"><span>Město (volitelné)</span><input class="input" id="p-city" maxlength="40" value="${esc(p.city || '')}"></label>
      <button class="btn primary full" data-act="save" type="button">${onboarding ? 'Začít' : 'Uložit'}</button>
      ${onboarding ? '<button class="btn secondary full" data-act="demo" type="button">Vyzkoušet s ukázkovými daty</button>' : ''}`,
    onMount: sh => {
      sh.el.querySelector('#p-photo')?.addEventListener('change', async e => {
        const f = e.target.files[0]; if (!f) return;
        try { keep(sh); st.photo = await squareImage(f); sh.rerender(); } catch { toast('Fotku se nepodařilo načíst.'); }
      });
    },
    actions: {
      nophoto(_, sh) { keep(sh); st.photo = null; sh.rerender(); },
      sex(el, sh) { keep(sh); st.sex = el.dataset.k; sh.rerender(); },
      diet(el, sh) { keep(sh); st.diet = el.dataset.k; sh.rerender(); },
      sport(el, sh) { keep(sh); st.sport = el.dataset.k; sh.rerender(); },
      save(_, sh) {
        const v = id => sh.el.querySelector(id).value.trim();
        const name = v('#p-name');
        const age = num(v('#p-age')), height = num(v('#p-height')), weight = num(v('#p-weight'));
        const oldWeight = getState().profile?.weight;
        if (!name) return toast('Vyplň jméno.');
        if (!(age >= 10 && age <= 100 && height >= 120 && height <= 230 && weight >= 30 && weight <= 250)) return toast('Zkontroluj věk, výšku a váhu.');
        update(s => { s.profile = { ...(s.profile || {}), name, sex: st.sex, age, height, weight, sport: st.sport, city: v('#p-city'), photo: st.photo, since: s.profile?.since || Date.now() }; if (weight !== oldWeight) setWeight(s, dateKey(), weight); if (onboarding) s.settings.diet = { goal: st.diet, activity: 1.55 }; stampTargets(); });
        sh.close();
        if (onboarding) toast(`Vítej, ${name.split(' ')[0]}! Denní cíl: ${fmtInt(currentTargets().kcal)} kcal`);
      },
      demo(_, sh) { loadDemo(); sh.close(); toast('Načtena ukázková data'); },
    },
  });
  function keep(sh) { // zachová rozepsané hodnoty při překreslení
    const v = id => sh.el.querySelector(id)?.value;
    Object.assign(p, { name: v('#p-name'), age: v('#p-age'), height: v('#p-height'), weight: v('#p-weight'), city: v('#p-city') });
  }
}

function exportData() {
  const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `atlet-data-${dateKey()}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function importData() {
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'application/json,.json';
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.version !== 1 || !Array.isArray(data.workouts)) throw new Error('format');
      if (await confirmSheet({ title: 'Nahradit data?', text: 'Současná data v zařízení se nahradí obsahem souboru.', ok: 'Importovat' })) { replaceState(data); toast('Data importována'); }
    } catch { toast('Soubor nemá správný formát.'); }
  };
  inp.click();
}

const targetsText = () => { const t = currentTargets(); return `${fmtInt(t.kcal)} kcal · B ${t.protein} · S ${t.carbs} · T ${t.fat} g`; };

function openSettings() {
  openSheet({
    title: 'Nastavení',
    render: () => {
      const s = getState();
      const row = (act, ic, color, title, sub, right = icon('chevron', 's18 muted')) =>
        `<button class="setting-row" data-act="${act}" type="button"><span class="chip-ico bg-${color}">${icon(ic, 's18')}</span>
          <span class="col gap-2 grow"><span class="t-s">${title}</span>${sub ? `<span class="b-s muted">${sub}</span>` : ''}</span>${right}</button>`;
      return `<div class="card" style="gap:0;padding:4px 14px">
        ${row('edit', 'user', 'accent', 'Profil', 'Jméno, váha, výška, sport')}
        ${row('goal', 'flag', 'accent', 'Hlavní cíl', s.goal ? esc(s.goal.name) : 'Nenastaven')}
        ${row('diet', 'food', 'orange', 'Cíl jídelníčku', s.settings.diet ? dietGoal(s.settings.diet.goal).label : 'Zhubnout, udržet váhu nebo nabrat')}
        ${row('targets', 'bolt', 'orange', 'Denní cíle', targetsText())}
        <label class="setting-row" style="cursor:pointer"><span class="chip-ico bg-blue">${icon('steps', 's18')}</span>
          <span class="col gap-2 grow"><span class="t-s">Počítat kroky</span><span class="b-s muted">Když je aplikace otevřená</span></span>
          <input type="checkbox" class="switch" data-act="steps" ${s.settings.stepCounting ? 'checked' : ''}></label>
        ${row('watch', 'watch', 'teal', 'Hodinky', s.health?.lastImport ? `Naposledy načteno ${new Date(s.health.lastImport).toLocaleDateString('cs-CZ')}` : 'Apple Watch a Garmin')}
        ${row('hr', 'heart', 'red', 'Tepový pás', hr.connected ? `Připojeno: ${esc(hr.name)}` : 'Připojit přes Bluetooth', `<span class="b-s ${hr.connected ? 'accent' : 'muted'}">${hr.connected ? 'Odpojit' : 'Připojit'}</span>`)}
      </div>
      <div class="card" style="gap:0;padding:4px 14px">
        ${row('export', 'download', 'teal', 'Exportovat data', 'Záloha do souboru JSON')}
        ${row('import', 'upload', 'teal', 'Importovat data', 'Obnovit ze zálohy')}
        ${row('demo', 'bolt', 'violet', 'Ukázková data', 'Nahradí data ukázkovými')}
        ${row('wipe', 'trash', 'red', 'Smazat všechna data', 'Nevratné')}
      </div>
      <div class="card b-s muted" style="gap:6px"><span class="t-s" style="color:var(--text)">Instalace do telefonu</span>
        <span>iPhone: Safari → Sdílet → Přidat na plochu.<br>Android: Chrome → ⋮ → Instalovat aplikaci.</span>
        <span>Kroky a GPS se měří, jen když je aplikace otevřená. Senzory vyžadují zabezpečené připojení (HTTPS).</span></div>
      <div class="brand">${icon('logo', 'logo s28')}<b>ATLET</b></div>
      <p class="b-s muted" style="text-align:center;margin:0">ATLET 1.6 · data pouze v tomto zařízení</p>`;
    },
    actions: {
      edit(_, sh) { sh.close(); openProfileEditor(); },
      watch(_, sh) { sh.close(); openHealthSheet(); },
      goal(_, sh) { sh.close(); openGoal(); },
      diet(_, sh) { sh.close(); openDiet(); },
      targets(_, sh) { sh.close(); openTargets(); },
      async steps(el) { if (el.checked) { if (!(await enableStepCounting())) el.checked = false; } else disableStepCounting(); },
      async hr(_, sh) { if (hr.connected) hr.disconnect(); else await connectHr(); sh.rerender(); },
      export: () => exportData(),
      import: () => importData(),
      async demo(_, sh) { if (await confirmSheet({ title: 'Načíst ukázková data?', text: 'Současná data se nahradí ukázkovými (8 týdnů tréninků, jídla, check-iny).', ok: 'Načíst' })) { loadDemo(); sh.close(); toast('Načtena ukázková data'); } },
      async wipe(_, sh) {
        if (await confirmSheet({ title: 'Smazat všechna data?', text: 'Profil, tréninky, jídla i check-iny budou trvale odstraněny z tohoto zařízení. Tuto akci nelze vrátit.', ok: 'Smazat vše', danger: true })) {
          sh.close(); resetState(); steps.stop(); openProfileEditor({ onboarding: true });
        }
      },
    },
  });
}

export const actions = {
  settings: () => openSettings(),
  edit: () => openProfileEditor(),
  goal: () => openGoal(),
};

