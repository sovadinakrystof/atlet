// Hodinky: import z Apple Zdraví (Apple Watch) a ze souborů Garmin.
import { getState, update } from '../store.js';
import { maxHr, fmtInt, fmtDateShort, fmtClock } from '../calc.js';
import { icon, openSheet, toast } from '../ui.js';
import { readHealthExport, applyHealthData, addWorkouts } from '../health.js';
import { readActivityFiles } from '../garmin.js';

const stepsList = list => `<div class="card" style="gap:12px">${list.map((t, i) =>
  `<div class="row gap-12" style="align-items:flex-start"><span class="chip-ico bg-surface2 num" style="width:28px;height:28px;font-size:13px;font-weight:800">${i + 1}</span><span class="b-m grow" style="padding-top:4px">${t}</span></div>`).join('')}</div>`;

export function openHealthSheet() {
  const st = { tab: 'apple', garmin: null, days: 60, busy: false, pct: 0, msg: '', result: null };
  const last = () => getState().health?.lastImport;

  openSheet({
    title: 'Hodinky', eyebrow: 'Tréninky, kalorie, tep a spánek',
    render: () => `
      ${st.busy ? '' : `<div class="tabs-seg">${[['apple', 'Apple Watch'], ['garmin', 'Garmin']].map(([k, l]) => `<button class="${k === st.tab ? 'sel' : ''}" data-act="tab" data-k="${k}" type="button">${l}</button>`).join('')}</div>`}
      ${st.tab === 'garmin' ? garminHtml() : appleHtml()}`,
    onMount: sh => {
      const inp = sh.el.querySelector('#hk-file');
      if (inp) inp.addEventListener('change', () => { const f = inp.files[0]; if (f) run(f, sh); });
      const g = sh.el.querySelector('#gm-file');
      if (g) g.addEventListener('change', () => { if (g.files.length) runGarmin([...g.files], sh); });
    },
    actions: {
      tab(el, sh) { st.tab = el.dataset.k; sh.rerender(); },
      days(el, sh) { st.days = +el.dataset.d; sh.rerender(); },
    },
  });

  function garminHtml() {
    const r = st.garmin;
    return `
      ${r ? `<div class="card" style="gap:8px;border-color:var(--accent)">
        <div class="row gap-10"><span class="chip-ico bg-accent">${icon('check', 's18')}</span><span class="t-s">${r.workouts ? `Přidáno tréninků: ${r.workouts}` : 'Žádný nový trénink'}</span></div>
        ${r.skipped ? `<span class="b-s muted">Už v aplikaci: ${r.skipped}</span>` : ''}${r.bad ? `<span class="b-s c-orange">Nepodařilo se přečíst souborů: ${r.bad}</span>` : ''}</div>` : ''}
      <div class="col gap-10"><span class="lbl muted">Jednotlivý trénink ze souboru</span>
        ${stepsList(['V prohlížeči otevři <b>connect.garmin.com</b> a přihlas se.', 'Otevři trénink a v nabídce s ozubeným kolem zvol <b>Exportovat originál</b>.', 'Stažený soubor vyber tady. Můžeš jich vybrat víc najednou.'])}
      </div>
      <label class="btn primary full" style="cursor:pointer">${icon('upload', 's18')}Vybrat soubory
        <input type="file" id="gm-file" multiple accept=".fit,.tcx,.gpx,.zip,application/zip,application/octet-stream" hidden></label>
      <p class="b-s muted" style="margin:-6px 0 0;text-align:center">FIT, TCX, GPX nebo ZIP. Načte se vzdálenost, čas, kalorie, tep i trasa.</p>
      <div class="card" style="gap:8px">
        <div class="row gap-10"><span class="chip-ico bg-teal">${icon('heart', 's18')}</span><span class="t-s">Všechno najednou přes iPhone</span></div>
        <span class="b-s muted">V aplikaci Garmin Connect zapni propojení s Apple Zdraví. Garmin tam pak posílá kroky, kalorie, spánek a tréninky a ty je načteš na záložce <b style="color:var(--text)">Apple Watch</b>. GPS trasa se tudy nemusí přenést, na tu použij soubor.</span>
      </div>`;
  }

  function appleHtml() {
    return `
      <div class="card" style="gap:10px">
        <div class="row gap-12"><span class="chip-ico bg-teal">${icon('watch', 's20')}</span>
          <span class="b-s muted grow">Safari nemá k Apple Watch přímý přístup. Data z hodinek si ale přeneseš exportem z aplikace <b style="color:var(--text)">Zdraví</b> na iPhonu – nic se přitom neposílá na internet.</span></div>
      </div>

      ${st.result ? `
      <div class="card" style="gap:12px;border-color:var(--accent)">
        <div class="row gap-10"><span class="chip-ico bg-accent">${icon('check', 's18')}</span><span class="t-s">Import hotový</span></div>
        <div class="n100" style="grid-template-columns:repeat(3,1fr)">
          <div><span class="d-s num">${st.result.days}</span><span class="b-s muted" style="font-size:11px">dní s kroky</span></div>
          <div><span class="d-s num">${st.result.nights}</span><span class="b-s muted" style="font-size:11px">nocí spánku</span></div>
          <div><span class="d-s num">${st.result.workouts}</span><span class="b-s muted" style="font-size:11px">nových tréninků</span></div>
        </div>
        ${st.result.skipped ? `<span class="b-s muted">${st.result.skipped} tréninků už v aplikaci bylo, přeskočil jsem je.</span>` : ''}
      </div>` : ''}

      ${st.busy ? `
      <div class="card" style="gap:10px">
        <div class="row between"><span class="t-s" id="hk-msg">${st.msg}</span><span class="b-s muted num" id="hk-pct">${Math.round(st.pct * 100)} %</span></div>
        <div class="progress-line"><i id="hk-bar" style="width:${st.pct * 100}%"></i></div>
        <span class="b-s muted">Velký export může trvat i minutu. Nech aplikaci otevřenou.</span>
      </div>` : `
      <div class="col gap-10">
        <span class="lbl muted">Jak na to</span>
        ${stepsList(['Otevři aplikaci <b>Zdraví</b> a vpravo nahoře klepni na svou profilovou fotku.',
             'Úplně dole zvol <b>Exportovat všechna data zdraví</b> → Exportovat. Chvíli to trvá.',
             'V nabídce sdílení vyber <b>Uložit do Souborů</b>.',
             'Tady klepni na <b>Vybrat export.zip</b> a najdi soubor v Souborech.'])}
      </div>
      <div class="col gap-8"><span class="lbl muted">Načíst posledních</span>
        <div class="chips-row">${[30, 60, 90].map(d => `<button class="${st.days === d ? 'sel' : ''}" data-act="days" data-d="${d}" type="button">${d} dní</button>`).join('')}</div>
      </div>
      <label class="btn primary full" style="cursor:pointer">${icon('upload', 's18')}Vybrat export.zip
        <input type="file" id="hk-file" accept=".zip,.xml,application/zip,application/xml,text/xml" hidden></label>
      ${last() ? `<p class="b-s muted" style="margin:-4px 0 0;text-align:center">Naposledy načteno ${fmtDateShort(last())}, ${fmtClock(last())}</p>` : ''}`}

      <div class="card" style="gap:8px">
        <div class="row gap-10"><span class="chip-ico bg-red">${icon('heart', 's18')}</span><span class="t-s">Živý tep během tréninku</span></div>
        <span class="b-s muted">Načítá se jen přes Bluetooth, které Safari nepodporuje. Na iPhonu to jde takto: do hodinek nainstaluj aplikaci, která vysílá tep přes Bluetooth (např. HeartCast), a ATLET otevři v prohlížeči s podporou Bluetooth (např. Bluefy). Pak v Tréninku klepni na <b style="color:var(--text)">Připojit</b>.</span>
      </div>
      <p class="b-s muted" style="margin:0">Tréninky se uloží i s trasou z GPS. Kroky se berou z hodinek nebo iPhonu podle toho, kde jich je víc. Spálené kalorie a váha se doplní ke dnům, spánek a klidový tep k rannímu check-inu.</p>`;
  }

  async function runGarmin(files, sh) {
    toast(files.length > 1 ? `Čtu ${files.length} souborů…` : 'Čtu soubor…');
    const { workouts, bad } = await readActivityFiles(files);
    let sum = { workouts: 0, skipped: 0 };
    if (workouts.length) update(s => { sum = addWorkouts(s, workouts, maxHr(), 'garmin'); });
    st.garmin = { ...sum, bad }; sh.rerender();
    if (!workouts.length) toast('V souboru jsem nenašel žádný trénink.', 4000);
  }

  async function run(file, sh) {
    if (!('DecompressionStream' in window) && /\.zip$/i.test(file.name)) return toast('Tento prohlížeč neumí rozbalit ZIP. Aktualizuj iOS, nebo vyber přímo export.xml.', 4500);
    st.busy = true; st.result = null; st.pct = 0; st.msg = 'Otevírám export…'; sh.rerender();
    let lastPaint = 0;
    try {
      const data = await readHealthExport(file, {
        days: st.days,
        onProgress: (p, msg) => {
          st.pct = p; st.msg = msg;
          const now = performance.now(); if (now - lastPaint < 120) return; lastPaint = now;
          const bar = sh.el.querySelector('#hk-bar'); if (bar) bar.style.width = `${p * 100}%`;
          const pc = sh.el.querySelector('#hk-pct'); if (pc) pc.textContent = `${Math.round(p * 100)} %`;
          const m = sh.el.querySelector('#hk-msg'); if (m) m.textContent = msg;
        },
      });
      st.result = applyHealthData(data, maxHr());
      if (!st.result.days && !st.result.nights && !st.result.workouts && !st.result.skipped) toast(`V exportu nejsou žádná data za posledních ${st.days} dní.`, 4000);
      else toast(st.result.workouts ? `Načteno ${fmtInt(st.result.workouts)} tréninků z Apple Watch` : 'Data ze Zdraví jsou aktualizovaná');
    } catch (e) {
      console.warn(e);
      toast(e?.message === 'noexport' ? 'V archivu chybí soubor export.xml. Vyber export.zip z aplikace Zdraví.'
        : e?.message === 'zip' ? 'Soubor není platný ZIP archiv.' : 'Export se nepodařilo přečíst.', 4500);
    }
    st.busy = false; sh.rerender();
  }
}
