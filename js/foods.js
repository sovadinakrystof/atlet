// Orientační nutriční hodnoty běžných potravin (na uvedenou porci).
// [název, porce, kcal, bílkoviny g, sacharidy g, tuky g]
const RAW = [
  ['Ovesné vločky', '50 g', 190, 7, 32, 3.5],
  ['Ovesná kaše s mlékem', '1 miska (300 g)', 290, 12, 45, 7],
  ['Banán', '1 ks (120 g)', 107, 1.3, 27, 0.4],
  ['Jablko', '1 ks (150 g)', 78, 0.4, 21, 0.3],
  ['Borůvky', '100 g', 57, 0.7, 14, 0.3],
  ['Vejce', '1 ks (55 g)', 78, 6.3, 0.6, 5.3],
  ['Míchaná vajíčka', '3 vejce', 270, 19, 2, 20],
  ['Kuřecí prsa', '150 g', 248, 46, 0, 5.4],
  ['Krůtí maso', '150 g', 210, 44, 0, 3],
  ['Hovězí steak', '200 g', 380, 52, 0, 18],
  ['Losos', '150 g', 312, 30, 0, 20],
  ['Tuňák ve vlastní šťávě', '1 plechovka (120 g)', 130, 29, 0, 1],
  ['Rýže vařená', '200 g', 260, 5.4, 57, 0.6],
  ['Těstoviny vařené', '200 g', 316, 11.6, 62, 1.8],
  ['Brambory vařené', '250 g', 193, 5, 43, 0.3],
  ['Batáty pečené', '200 g', 180, 4, 41, 0.3],
  ['Žitný chléb', '2 plátky (80 g)', 200, 6.6, 38, 2.6],
  ['Celozrnná tortilla', '1 ks (60 g)', 180, 5, 30, 4.5],
  ['Tvaroh polotučný', '250 g', 300, 37, 9, 12],
  ['Řecký jogurt', '150 g', 150, 13, 6, 7.5],
  ['Skyr', '150 g', 95, 16, 6, 0.3],
  ['Mléko 1,5 %', '250 ml', 115, 8.5, 12, 3.8],
  ['Sýr eidam 30 %', '30 g', 79, 8, 0, 5],
  ['Šunka', '50 g', 55, 9.5, 1, 1.5],
  ['Syrovátkový protein', '1 odměrka (30 g)', 120, 24, 3, 1.5],
  ['Mandle', '30 g', 174, 6.4, 6.5, 15],
  ['Arašídové máslo', '20 g', 120, 5, 4, 10],
  ['Avokádo', '½ ks (100 g)', 160, 2, 9, 15],
  ['Brokolice', '200 g', 68, 5.6, 13, 0.8],
  ['Zeleninový salát', '1 miska', 60, 2, 10, 1],
  ['Olivový olej', '1 lžíce (10 g)', 88, 0, 0, 10],
  ['Med', '1 lžíce (20 g)', 61, 0, 16, 0],
  ['Energetická tyčinka', '1 ks (40 g)', 160, 5, 24, 5],
  ['Energetický gel', '1 ks', 100, 0, 25, 0],
  ['Iontový nápoj', '500 ml', 120, 0, 30, 0],
  ['Pizza', '½ pizzy (250 g)', 650, 28, 80, 24],
  ['Hranolky', '150 g', 470, 5, 62, 22],
  ['Káva s mlékem', '1 šálek', 40, 2, 3, 2],
  ['Hořká čokoláda', '20 g', 118, 1.6, 9, 8.5],
];

export const FOODS = RAW.map(([name, portion, kcal, protein, carbs, fat]) => ({ name, portion, kcal, protein, carbs, fat }));

const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function searchFoods(q, custom = []) {
  const all = [...custom, ...FOODS];
  if (!q.trim()) return all.slice(0, 40);
  const n = norm(q.trim());
  return all.filter(f => norm(f.name).includes(n)).slice(0, 40);
}

/** Vyhledá produkt podle čárového kódu v otevřené databázi Open Food Facts. */
export async function lookupBarcode(code) {
  const fields = 'product_name,product_name_cs,brands,nutriments,serving_size,serving_quantity,product_quantity,quantity,image_front_small_url,nutriscore_grade';
  const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('network');
  const data = await res.json();
  if (data.status !== 1 || !data.product) return null;
  const p = data.product, n = p.nutriments || {};
  const kcal100 = n['energy-kcal_100g'] ?? (n['energy_100g'] ? n['energy_100g'] / 4.184 : null);
  if (kcal100 == null) return null;
  const title = (p.product_name_cs || p.product_name || '').trim();
  const brand = (p.brands || '').split(',')[0].trim();
  const g = v => { const x = parseFloat(v); return x > 0 && x < 5000 ? x : null; };
  return {
    code, title: title || `Produkt ${code}`, brand,
    name: [title || `Produkt ${code}`, brand].filter(Boolean).join(' – '),
    per100: { kcal: kcal100, protein: n.proteins_100g || 0, carbs: n.carbohydrates_100g || 0, fat: n.fat_100g || 0 },
    serving: p.serving_size || '', servingG: g(p.serving_quantity), packageG: g(p.product_quantity), quantity: (p.quantity || '').replace(/\s*[e℮]$/, ''),
    image: /^https:\/\/[a-z.]*openfoodfacts\.org\//.test(p.image_front_small_url || '') ? p.image_front_small_url : '',
    nutri: /^[a-e]$/.test(p.nutriscore_grade || '') ? p.nutriscore_grade : '',
  };
}
