// 05 — Profil a pokrok: profil, hlavní cíl, objem tréninku, osobní rekordy, nastavení.
import { getState, update, dateKey, parseKey, replaceState, resetState } from '../store.js';
import { profile, initials, monthStats, weeklyVolume, records, level, kcalGoal, SPORTS, fmtInt, fmtDec, fmtRace, fmtMonthYear, cap } from '../calc.js';
import { esc, icon, progress, openSheet, confirmSheet, toast, num, avatar, squareImage } from '../ui.js';
import { hr, connectHr, steps, enableStepCounting, disableStepCounting, nav } from '../services.js';
import { loadDemo } from '../demo.js';
import { openHealthSheet } from './watch.js';

export function render() {
  const s = getState(), p = profile();
  const ms = monthStats(), vol = weeklyVolume(8), recs = records();
  const avg = vol.reduce((a, b) => a + b, 0) / vol.length;
  const vmax = Math.max(1, ...vol);
  const g = s.goal;
  const monthName = cap(new Date().toLocaleDateString('cs-CZ', { month: 'long' }));
  let goalHtml = '';
  if (g) {
    const end = parseKey(g.date).getTime(), now = Date.now();
    const daysLeft = Math.max(0, Math.ceil((end - now) / 86400000));
    const totalW = Math.max(1, Math.round((end - g.created) / 6.048e8)), doneW = Math.min(totalW, Math.max(0, Math.floor((now - g.created) / 6.048e8)));
    const pct = Math.min(1, Math.max(0, (now - g.created) / (end - g.created)));
    goalHtml = `
    <button class="card tap" data-act="goal" type="button" style="gap:10px;border-color:var(--accent);background:linear-gradient(135deg, rgba(200,241,53,.12), var(--surface) 70%)">
      <div class="row between"><span class="lbl accent">Hlavní cíl</span><span class="pill soft">${icon('calendar', 's14')}${daysLeft ? `za ${daysLeft} dní` : 'Dnes!'}</span></div>
      <span class="t-m" style="font-size:20px">${esc(g.name)}</span>
      ${g.target ? `<span class="b-s muted">Cílový čas ${esc(g.target)}</span>` : ''}
      ${progress(pct, 'accent', 'h8')}
      <div class="row between"><span class="b-s" style="font-weight:700">${Math.round(pct * 100)} % přípravy</span><span class="b-s muted">Týden ${doneW} z ${totalW}</span></div>
    </button>`;
  } else {
    goalHtml = `<button class="card tap cta-card" data-act="goal" type="button"><div class="row gap-12"><span class="chip-ico bg-accent">${icon('flag', 's20')}</span>
      <div class="col gap-2 grow"><span class="lbl accent">Hlavní cíl</span><span class="t-s">Nastav si závod nebo cíl</span></div>${icon('chevron', 's20 muted')}</div></button>`;
  }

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
        <div class="row gap-6" style="padding-top:4px">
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

  ${goalHtml}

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
  const st = { sex: p.sex, sport: p.sport, photo: p.photo || null };
  openSheet({
    title: onboarding ? 'Vítej v ATLET' : 'Upravit profil',
    eyebrow: onboarding ? 'Pár údajů pro přesné výpočty' : '',
    full: onboarding, closable: !onboarding,
    render: () => `
      ${onboarding ? `<div class="row gap-12"><span class="chip-ico" style="background:var(--accent);color:var(--on-accent);width:52px;height:52px;border-radius:16px">${icon('bolt', 's28')}</span>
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
      sport(el, sh) { keep(sh); st.sport = el.dataset.k; sh.rerender(); },
      save(_, sh) {
        const v = id => sh.el.querySelector(id).value.trim();
        const name = v('#p-name');
        const age = num(v('#p-age')), height = num(v('#p-height')), weight = num(v('#p-weight'));
        if (!name) return toast('Vyplň jméno.');
        if (!(age >= 10 && age <= 100 && height >= 120 && height <= 230 && weight >= 30 && weight <= 250)) return toast('Zkontroluj věk, výšku a váhu.');
        update(s => { s.profile = { ...(s.profile || {}), name, sex: st.sex, age, height, weight, sport: st.sport, city: v('#p-city'), photo: st.photo, since: s.profile?.since || Date.now() }; });
        sh.close();
        if (onboarding) toast(`Vítej, ${name.split(' ')[0]}!`);
      },
      demo(_, sh) { loadDemo(); sh.close(); toast('Načtena ukázková data'); },
    },
  });
  function keep(sh) { // zachová rozepsané hodnoty při překreslení
    const v = id => sh.el.querySelector(id)?.value;
    Object.assign(p, { name: v('#p-name'), age: v('#p-age'), height: v('#p-height'), weight: v('#p-weight'), city: v('#p-city') });
  }
}

function openGoalEditor() {
  const g = getState().goal || { name: '', date: '', target: '' };
  openSheet({
    title: 'Hlavní cíl',
    render: () => `
      <label class="field"><span>Název</span><input class="input" id="g-name" maxlength="60" value="${esc(g.name)}" placeholder="Např. Pražský maraton"></label>
      <div class="fields">
        <label class="field"><span>Datum</span><input class="input num" id="g-date" type="date" min="${dateKey()}" value="${esc(g.date)}"></label>
        <label class="field"><span>Cílový čas</span><input class="input num" id="g-target" maxlength="12" value="${esc(g.target)}" placeholder="3:15:00"></label>
      </div>
      <button class="btn primary full" data-act="save" type="button">Uložit cíl</button>
      ${getState().goal ? '<button class="btn danger full" data-act="del" type="button">Odebrat cíl</button>' : ''}`,
    actions: {
      save(_, sh) {
        const name = sh.el.querySelector('#g-name').value.trim(), date = sh.el.querySelector('#g-date').value;
        if (!name || !date) return toast('Vyplň název a datum.');
        if (date <= dateKey()) return toast('Datum musí být v budoucnu.');
        update(s => { s.goal = { name, date, target: sh.el.querySelector('#g-target').value.trim(), created: s.goal?.created || Date.now() }; });
        sh.close();
      },
      del(_, sh) { update(s => { s.goal = null; }); sh.close(); },
    },
  });
}

function openTargets() {
  const s = getState().settings;
  openSheet({
    title: 'Denní cíle',
    render: () => `
      <label class="field"><span>Kroky</span><input class="input num" id="t-steps" type="number" inputmode="numeric" value="${s.stepGoal}"></label>
      <label class="field"><span>Kalorie (prázdné = automaticky ${fmtInt(Math.round(kcalGoalAuto() / 50) * 50)} kcal)</span><input class="input num" id="t-kcal" type="number" inputmode="numeric" value="${s.kcalGoal || ''}"></label>
      <label class="field"><span>Voda (ml)</span><input class="input num" id="t-water" type="number" inputmode="numeric" step="250" value="${s.waterGoal}"></label>
      <button class="btn primary full" data-act="save" type="button">Uložit</button>`,
    actions: {
      save(_, sh) {
        const v = id => num(sh.el.querySelector(id).value, 0);
        update(st => {
          if (v('#t-steps') >= 500) st.settings.stepGoal = Math.round(v('#t-steps'));
          st.settings.kcalGoal = v('#t-kcal') >= 800 ? Math.round(v('#t-kcal')) : null;
          if (v('#t-water') >= 500) st.settings.waterGoal = Math.round(v('#t-water'));
        });
        sh.close();
      },
    },
  });
}
function kcalGoalAuto() { const s = getState().settings, k = s.kcalGoal; s.kcalGoal = null; const v = kcalGoal(); s.kcalGoal = k; return v; }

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
        ${row('targets', 'bolt', 'orange', 'Denní cíle', `${fmtInt(s.settings.stepGoal)} kroků · ${fmtInt(kcalGoal())} kcal · ${fmtDec(s.settings.waterGoal / 1000, 1)} l`)}
        <label class="setting-row" style="cursor:pointer"><span class="chip-ico bg-blue">${icon('steps', 's18')}</span>
          <span class="col gap-2 grow"><span class="t-s">Počítat kroky</span><span class="b-s muted">Když je aplikace otevřená</span></span>
          <input type="checkbox" class="switch" data-act="steps" ${s.settings.stepCounting ? 'checked' : ''}></label>
        ${row('watch', 'watch', 'teal', 'Apple Watch a Zdraví', s.health?.lastImport ? `Naposledy načteno ${new Date(s.health.lastImport).toLocaleDateString('cs-CZ')}` : 'Načíst kroky, spánek a tréninky')}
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
      <p class="b-s muted" style="text-align:center;margin:0">ATLET 1.1 · data pouze v tomto zařízení</p>`;
    },
    actions: {
      edit(_, sh) { sh.close(); openProfileEditor(); },
      watch(_, sh) { sh.close(); openHealthSheet(); },
      goal(_, sh) { sh.close(); openGoalEditor(); },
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
  goal: () => openGoalEditor(),
};

