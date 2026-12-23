// Apple Watch / Apple Zdraví – import dat z exportu aplikace Zdraví.
import { getState } from '../store.js';
import { maxHr, fmtInt, fmtDateShort, fmtClock } from '../calc.js';
import { icon, openSheet, toast } from '../ui.js';
import { readHealthExport, applyHealthData } from '../health.js';

export function openHealthSheet() {
  const st = { days: 60, busy: false, pct: 0, msg: '', result: null };
  const last = () => getState().health?.lastImport;

  openSheet({
    title: 'Apple Watch a Zdraví', eyebrow: 'Kroky, spánek, tep a tréninky',
    render: () => `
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
        <div class="card" style="gap:12px">
          ${['Otevři aplikaci <b>Zdraví</b> a vpravo nahoře klepni na svou profilovou fotku.',
             'Úplně dole zvol <b>Exportovat všechna data zdraví</b> → Exportovat. Chvíli to trvá.',
             'V nabídce sdílení vyber <b>Uložit do Souborů</b>.',
             'Tady klepni na <b>Vybrat export.zip</b> a soubor najdi ve Složkách.'].map((t, i) =>
            `<div class="row gap-12" style="align-items:flex-start"><span class="chip-ico bg-surface2 num" style="width:28px;height:28px;font-size:13px;font-weight:800">${i + 1}</span><span class="b-m" style="padding-top:4px">${t}</span></div>`).join('')}
        </div>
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
      <p class="b-s muted" style="margin:0">Tréninky se uloží i s trasou z GPS. Kroky se berou z hodinek nebo iPhonu podle toho, kde jich je víc; spánek a klidový tep doplní ranní check-in.</p>`,
    onMount: sh => {
      const inp = sh.el.querySelector('#hk-file');
      if (inp) inp.addEventListener('change', () => { const f = inp.files[0]; if (f) run(f, sh); });
    },
    actions: {
      days(el, sh) { st.days = +el.dataset.d; sh.rerender(); },
    },
  });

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
