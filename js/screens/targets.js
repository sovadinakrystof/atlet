// Denní cíle: kalorie, bílkoviny, sacharidy, tuky, kroky a voda.
import { getState, update } from '../store.js';
import { buildTargets, macroKcal, stampTargets, autoKcal, dietGoal, fmtInt } from '../calc.js';
import { icon, openSheet, toast, num } from '../ui.js';

const MACROS = [['protein', 'Bílkoviny', 'blue', 4], ['carbs', 'Sacharidy', 'orange', 4], ['fat', 'Tuky', 'violet', 9]];

export function openTargets() {
  const s = getState().settings;
  const read = sh => {
    const v = id => { const x = sh.el.querySelector(id).value.trim(); return x === '' ? null : num(x, NaN); };
    const macros = {};
    for (const [k] of MACROS) { const x = v('#t-' + k); if (x !== null) macros[k] = Math.round(x); }
    const kcal = v('#t-kcal');
    return { kcal: kcal === null ? null : Math.round(kcal), macros };
  };
  // průběžný součet: kolik kalorií dají zadané živiny a co se dopočítá
  const refresh = sh => {
    const { kcal, macros } = read(sh), t = buildTargets(kcal > 0 ? kcal : null, macros), sum = macroKcal(t);
    sh.el.querySelector('#t-kcal').placeholder = `${fmtInt(t.kcal)} (automaticky)`;
    for (const [k, , , e] of MACROS) {
      const inp = sh.el.querySelector('#t-' + k);
      inp.placeholder = isFinite(t[k]) ? `${t[k]}` : '';
      sh.el.querySelector(`#s-${k}`).textContent = isFinite(t[k]) && sum ? `${Math.round(t[k] * e / sum * 100)} %` : '';
    }
    const diff = sum - t.kcal, box = sh.el.querySelector('#t-sum'), fix = sh.el.querySelector('[data-act="fit"]');
    const off = isFinite(diff) && Math.abs(diff) > Math.max(30, t.kcal * 0.03);
    box.textContent = !isFinite(diff) ? 'Zadej platná čísla.' : off
      ? `Živiny dají dohromady ${fmtInt(sum)} kcal, to je o ${fmtInt(Math.abs(diff))} ${diff > 0 ? 'víc' : 'míň'} než cíl.`
      : `Živiny dají dohromady ${fmtInt(sum)} kcal, to sedí s cílem.`;
    box.classList.toggle('c-orange', off); fix.hidden = !off;
  };

  openSheet({
    title: 'Denní cíle', eyebrow: 'Prázdné pole se dopočítá samo',
    render: () => `
      <div class="card" style="gap:14px;background:var(--surface-2)">
        <label class="field"><span>Kalorie (kcal)</span><input class="input num big" id="t-kcal" type="number" inputmode="numeric" value="${s.kcalGoal || ''}"></label>
        <div class="fields">
          ${MACROS.map(([k, l, c]) => `<label class="field"><span class="row between"><span class="c-${c}" style="font-weight:700">${l}</span><span id="s-${k}"></span></span><input class="input num" id="t-${k}" type="number" inputmode="numeric" value="${s.macros?.[k] ?? ''}" aria-label="${l} v gramech"></label>`).join('')}
        </div>
        <span class="b-s muted" id="t-sum" role="status"></span>
        <button class="btn secondary sm full" data-act="fit" type="button" hidden>Upravit kalorie podle živin</button>
        <button class="link" data-act="auto" type="button" style="align-self:flex-start">Vrátit automatické hodnoty</button>
      </div>
      <div class="fields">
        <label class="field"><span>Kroky</span><input class="input num" id="t-steps" type="number" inputmode="numeric" value="${s.stepGoal}"></label>
        <label class="field"><span>Voda (ml)</span><input class="input num" id="t-water" type="number" inputmode="numeric" step="250" value="${s.waterGoal}"></label>
      </div>
      <p class="b-s muted" style="margin:0">Živiny se zadávají v gramech. Automatický cíl ${fmtInt(autoKcal())} kcal vychází z tvého cíle jídelníčku${s.diet ? ` (${dietGoal(s.diet.goal).label})` : ''}, váhy, výšky, věku a pohybu. Nové cíle platí ode dneška, minulé dny se nezmění.</p>
      <button class="btn primary full" data-act="save" type="button">${icon('check', 's18')}Uložit</button>`,
    onMount: sh => {
      ['#t-kcal', ...MACROS.map(m => '#t-' + m[0])].forEach(id => sh.el.querySelector(id).addEventListener('input', () => refresh(sh)));
      refresh(sh);
    },
    actions: {
      fit(_, sh) { const { kcal, macros } = read(sh); sh.el.querySelector('#t-kcal').value = macroKcal(buildTargets(kcal, macros)); refresh(sh); },
      auto(_, sh) { ['#t-kcal', ...MACROS.map(m => '#t-' + m[0])].forEach(id => { sh.el.querySelector(id).value = ''; }); refresh(sh); },
      save(_, sh) {
        const { kcal, macros } = read(sh), v = id => num(sh.el.querySelector(id).value, 0);
        if (kcal !== null && !(kcal >= 800 && kcal <= 10000)) return toast('Kalorie zadej mezi 800 a 10 000 kcal.');
        if (Object.values(macros).some(x => !(x >= 0 && x <= 1500))) return toast('Zkontroluj gramy živin.');
        if (kcal === null && Object.keys(macros).length === 3 && macroKcal(macros) < 800) return toast('Živiny dají dohromady méně než 800 kcal.');
        update(st => {
          st.settings.kcalGoal = kcal; st.settings.macros = macros;
          if (v('#t-steps') >= 500) st.settings.stepGoal = Math.round(v('#t-steps'));
          if (v('#t-water') >= 500) st.settings.waterGoal = Math.round(v('#t-water'));
          stampTargets();
        });
        sh.close(); toast('Denní cíle uloženy');
      },
    },
  });
}
