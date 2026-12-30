// Ukázková data – aby šla aplikace hned vyzkoušet (8 týdnů tréninků, jídla, check-iny).
import { replaceState, dateKey, addDays, emptyDay, uid } from './store.js';
import { FOODS } from './foods.js';

const MENU = ['Jablko', 'Vejce vařené', 'Losos pečený', 'Těstoviny vařené', 'Brambory vařené', 'Batáty pečené', 'Chléb žitný', 'Tvaroh polotučný', 'Skyr bílý', 'Krůtí prsa pečená', 'Avokádo', 'Arašídové máslo', 'Čočka vařená', 'Pizza sýrová', 'Mléko polotučné (2 %)', 'Müsli tyčinka', 'Čokoláda hořká 70–85 %'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

function loopRoute(lat, lon, km) {
  // jednoduchý okruh s mírným vlněním
  const n = 120, r = km * 1000 / (2 * Math.PI), pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI, rr = r * (1 + 0.15 * Math.sin(a * 5));
    pts.push([+(lat + (rr * Math.cos(a) - r) / 111320).toFixed(6), +(lon + (rr * Math.sin(a)) / (111320 * Math.cos(lat * Math.PI / 180))).toFixed(6)]);
  }
  return pts;
}

export function loadDemo() {
  const now = new Date();
  const profile = { name: 'Jakub Novák', sex: 'm', age: 29, height: 181, weight: 74, sport: 'Běh', city: 'Praha', since: addDays(now, -280).getTime() };
  const workouts = [], days = {}, checkins = {}, weights = {};

  for (let i = 55; i >= 0; i--) {
    const d = addDays(now, -i), key = dateKey(d), dow = (d.getDay() + 6) % 7;
    const dd = emptyDay();
    dd.steps = i === 0 ? Math.round(rnd(5200, 8600)) : Math.round(rnd(6000, 14500));
    dd.water = i === 0 ? 1875 : Math.round(rnd(1800, 3200) / 375) * 375;
    if (i <= 30) {
      const eat = name => { const f = FOODS.find(x => x.name === name), k = f.servingG / 100, v = f.per100;
        return { id: uid(), t: d.getTime(), name: f.name, amount: `${f.servingG} g`, kcal: Math.round(v.kcal * k), protein: +(v.protein * k).toFixed(1), carbs: +(v.carbs * k).toFixed(1), fat: +(v.fat * k).toFixed(1) }; };
      const items = n => Array.from({ length: n }, () => eat(pick(MENU)));
      dd.meals.breakfast = ['Ovesná kaše s vodou', 'Banán', 'Syrovátkový protein (prášek)'].map(eat);
      dd.meals.lunch = i === 0 ? ['Kuřecí prsa pečená', 'Rýže bílá vařená', 'Brokolice vařená'].map(eat) : items(3);
      dd.meals.snack = i === 0 ? ['Jogurt řecký plnotučný', 'Mandle'].map(eat) : items(1);
      if (i > 0) dd.meals.dinner = items(2);
    }
    days[key] = dd;
    if (i % 3 === 0) weights[key] = +(74 + i * 0.04 + rnd(-0.3, 0.3)).toFixed(1);

    if (i <= 20) {
      const sleepMin = Math.round(rnd(380, 500));
      const wakeMin = Math.round(rnd(380, 420));
      const bedMin = (wakeMin - sleepMin + 1440) % 1440;
      const hm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
      checkins[key] = { bed: hm(bedMin), wake: hm(wakeMin), sleepMin, quality: Math.round(rnd(3, 5)), soreness: Math.round(rnd(1, 3)), energy: Math.round(rnd(3, 5)), rhr: Math.round(rnd(49, 56)), hrv: Math.round(rnd(58, 74)) };
      if (i === 0) Object.assign(checkins[key], { bed: '22:48', wake: '6:30', sleepMin: 462, quality: 5, soreness: 2, energy: 4, rhr: 52, hrv: 68 });
    }

    // běh Út, Čt, So + kolo Ne, posilování Po (dnes nic)
    const plan = { 1: 'run', 3: 'run', 5: 'run', 6: 'bike', 0: 'strength' }[dow];
    if (plan && i > 0 && Math.random() > 0.12) {
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.round(rnd(6, 18)), Math.round(rnd(0, 59))).getTime();
      let distance = 0, duration, kcal;
      if (plan === 'run') { distance = Math.round(rnd(dow === 5 ? 12000 : 5500, dow === 5 ? 18000 : 10000)); duration = distance / 1000 * rnd(272, 318) * 1000; kcal = Math.round(74 * distance / 1000); }
      else if (plan === 'bike') { distance = Math.round(rnd(30000, 55000)); duration = distance / 1000 / rnd(24, 29) * 3.6e6; kcal = Math.round(10 * 74 * duration / 3.6e6); }
      else { duration = rnd(45, 65) * 60000; kcal = Math.round(5 * 74 * duration / 3.6e6); }
      workouts.push({
        id: uid(), type: plan, start, end: start + duration, duration: Math.round(duration), distance, elev: Math.round(distance / 1000 * rnd(4, 12)),
        steps: plan === 'run' ? Math.round(distance / 1.1) : 0, kcal, avgHr: Math.round(rnd(138, 158)), maxHr: Math.round(rnd(166, 182)), hr: [],
        rpe: Math.round(rnd(4, 8)), note: '', laps: [], route: distance && i < 14 ? loopRoute(50.0755 + rnd(-0.01, 0.01), 14.4378 + rnd(-0.02, 0.02), distance / 1000) : [],
      });
    }
  }
  workouts.sort((a, b) => b.start - a.start);
  replaceState({
    profile: { ...profile, weight: weights[dateKey(now)] }, days, checkins, weights, workouts, customFoods: [],
    settings: { stepGoal: 10000, stepCounting: false, waterGoal: 3000, kcalGoal: null, diet: { goal: 'maintain', activity: 1.55 } },
    goal: { type: 'race', name: 'Pražský maraton 2027', date: dateKey(addDays(now, 126)), target: '3:15:00', created: addDays(now, -98).getTime() },
  });
}
