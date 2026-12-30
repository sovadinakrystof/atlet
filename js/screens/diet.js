// Cíl jídelníčku: zhubnout, udržet váhu nebo nabrat svaly. Kalorie a živiny se spočítají z těla a aktivity.
import { getState, update, dateKey } from '../store.js';
import { DIET_GOALS, ACTIVITY, dietPlan, dietGoal, hasManualTargets, currentTargets, profile, setWeight, stampTargets, fmtInt, fmtDec } from '../calc.js';
import { icon, macroRing, progress, openSheet, toast, num } from '../ui.js';

const sign = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtInt(Math.abs(n));
/** Krátký popis plánu, např. „−500 kcal denně · asi −0,5 kg týdně“. */
export function planText(p) {
  if (!p.diff) return 'Kalorie na udržení váhy';
  return `${sign(p.diff)} kcal denně · asi ${p.diff > 0 ? '+' : '−'}${fmtDec(Math.abs(p.weekly), Math.abs(p.weekly) < 0.1 ? 2 : 1)} kg týdně`;
}

/** Řádek s cílem na obrazovce Strava. */
export function dietRow() {
  const d = getState().settings.diet, g = d && dietGoal(d.goal);
  const sub = !d ? 'Zhubnout, udržet váhu nebo nabrat' : hasManualTargets() ? 'Máš ručně upravené hodnoty' : planText(dietPlan(d));
  return `<button class="diet-row" data-act="diet" type="button"><span class="chip-ico bg-accent">${icon(g ? g.icon : 'target', 's18')}</span>
    <span class="col gap-2 grow"><span class="t-s">${g ? g.label : 'Nastavit cíl jídelníčku'}</span><span class="b-s muted">${sub}</span></span>${icon('chevron', 's18 muted')}</button>`;
}

export function openDiet() {
  const s = getState(), p = profile(), g = s.goal;
  // kdo má za hlavní cíl váhu, má rovnou předvybraný odpovídající jídelníček
  const guess = g?.type === 'weight' ? (g.goal < g.start ? 'lose' : 'gain') : 'maintain';
  const st = { goal: s.settings.diet?.goal || guess, activity: s.settings.diet?.activity || 1.55, sex: p.sex, age: p.age, height: p.height, weight: p.weight };
  const manual = hasManualTargets(), before = currentTargets();
  const keep = sh => { for (const k of ['age', 'height', 'weight']) st[k] = num(sh.el.querySelector('#d-' + k).value, NaN); };
  const valid = () => st.age >= 10 && st.age <= 100 && st.height >= 120 && st.height <= 230 && st.weight >= 30 && st.weight <= 250;

  const result = () => {
    if (!valid()) return '<span class="b-m muted" style="text-align:center">Zkontroluj věk, výšku a váhu.</span>';
    const r = dietPlan(st, st), e = [['Bílkoviny', r.protein, 'blue', 4], ['Sacharidy', r.carbs, 'orange', 4], ['Tuky', r.fat, 'violet', 9]];
    return `<div class="food-sum">${macroRing(fmtInt(r.kcal), 'kcal denně', e.map(x => [x[1] * x[3], x[2]]))}
      <div class="macro-rows">${e.map(([l, v, c, k]) => `<div class="macro-row"><span class="b-s">${l}</span><span class="t-s num">${fmtInt(v)} g</span>${progress(v * k / r.kcal, c)}</div>`).join('')}</div></div>
      <span class="b-s muted" style="text-align:center">${planText(r)}</span>`;
  };
  const detail = () => {
    if (!valid()) return '';
    const r = dietPlan(st, st);
    return `${r.note ? `<div class="diet-note">${icon('heart', 's18')}<span>${r.note}</span></div>` : ''}
      <p class="b-s muted" style="margin:0">Na udržení váhy potřebuješ asi ${fmtInt(r.tdee)} kcal denně, tréninky už jsou v tom započítané. ${r.why} Je to odhad pro zdravé dospělé. Sleduj váhu 2 až 3 týdny a podle ní hodnoty uprav.</p>
      ${manual ? `<p class="b-s c-orange" style="margin:0">Uložením nahradíš svoje ručně nastavené hodnoty (teď ${fmtInt(before.kcal)} kcal).</p>` : ''}`;
  };
  const refresh = sh => {
    keep(sh);
    sh.el.querySelector('#d-result').innerHTML = result();
    sh.el.querySelector('#d-detail').innerHTML = detail();
    sh.el.querySelector('[data-act="save"]').disabled = !valid();
  };
  const pick = (sh, act, el) => { sh.el.querySelectorAll(`[data-act="${act}"]`).forEach(b => { b.classList.toggle('sel', b === el); b.setAttribute('aria-pressed', b === el); }); refresh(sh); };

  openSheet({
    title: 'Cíl jídelníčku', eyebrow: 'Kalorie a živiny na míru',
    render: () => `
      <div class="diet-goals">${DIET_GOALS.map(x => `<button class="diet-goal ${x.key === st.goal ? 'sel' : ''}" data-act="goal" data-k="${x.key}" type="button" aria-pressed="${x.key === st.goal}"><span class="chip-ico">${icon(x.icon, 's18')}</span><span class="t-s">${x.label}</span></button>`).join('')}</div>
      <div class="tabs-seg">${[['m', 'Muž'], ['f', 'Žena']].map(([k, l]) => `<button class="${st.sex === k ? 'sel' : ''}" data-act="sex" data-k="${k}" type="button" aria-pressed="${st.sex === k}">${l}</button>`).join('')}</div>
      <div class="fields">
        <label class="field"><span>Věk</span><input class="input num" id="d-age" type="number" inputmode="numeric" value="${st.age}"></label>
        <label class="field"><span>Výška (cm)</span><input class="input num" id="d-height" type="number" inputmode="numeric" value="${st.height}"></label>
        <label class="field"><span>Váha (kg)</span><input class="input num" id="d-weight" type="number" inputmode="decimal" step="any" value="${st.weight}"></label>
      </div>
      <div class="col gap-8"><span class="b-s muted">Kolik máš pohybu?</span>
        <div class="diet-acts">${ACTIVITY.map(a => `<button class="${a.k === st.activity ? 'sel' : ''}" data-act="activity" data-k="${a.k}" type="button" aria-pressed="${a.k === st.activity}"><span class="t-s">${a.label}</span><span class="b-s muted">${a.sub}</span></button>`).join('')}</div></div>
      <div class="col gap-10" id="d-detail"></div>
      <div class="food-foot"><div class="col gap-10" id="d-result" aria-live="polite"></div>
        <button class="btn primary full" data-act="save" type="button">${icon('check', 's18')}Použít tyto hodnoty</button></div>`,
    onMount: sh => {
      ['age', 'height', 'weight'].forEach(k => sh.el.querySelector('#d-' + k).addEventListener('input', () => refresh(sh)));
      refresh(sh);
    },
    actions: {
      goal(el, sh) { st.goal = el.dataset.k; pick(sh, 'goal', el); },
      sex(el, sh) { st.sex = el.dataset.k; pick(sh, 'sex', el); },
      activity(el, sh) { st.activity = +el.dataset.k; pick(sh, 'activity', el); },
      save(_, sh) {
        keep(sh); if (!valid()) return toast('Zkontroluj věk, výšku a váhu.');
        update(x => {
          const old = x.profile?.weight;
          x.profile = { ...profile(), ...x.profile, sex: st.sex, age: st.age, height: st.height, weight: st.weight };
          if (st.weight !== old) setWeight(x, dateKey(), st.weight);
          Object.assign(x.settings, { diet: { goal: st.goal, activity: st.activity }, kcalGoal: null, macros: {} });
          stampTargets();
        });
        sh.close(); toast(`Nastaveno: ${dietGoal(st.goal).label}, ${fmtInt(currentTargets().kcal)} kcal denně`);
      },
    },
  });
}
