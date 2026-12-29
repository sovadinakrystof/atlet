// Pravidla pro databázi potravin: evropské země, řetězce a jejich vlastní značky.
import { norm } from '../js/norm.js';

// země z Open Food Facts → zkratka; EU + okolí, kam se běžně jezdí nakupovat
export const COUNTRY = {
  'czech-republic': 'cz', czechia: 'cz', slovakia: 'sk', germany: 'de', austria: 'at', poland: 'pl', hungary: 'hu',
  france: 'fr', italy: 'it', spain: 'es', portugal: 'pt', belgium: 'be', netherlands: 'nl', luxembourg: 'lu', ireland: 'ie',
  denmark: 'dk', sweden: 'se', finland: 'fi', estonia: 'ee', latvia: 'lv', lithuania: 'lt', slovenia: 'si', croatia: 'hr',
  romania: 'ro', bulgaria: 'bg', greece: 'gr', cyprus: 'cy', malta: 'mt', 'european-union': 'eu',
};

// kód řetězce: vlastní značky (normalizovaně) a slovo, které se hledá v poli „obchody“
// CZ_ONLY = značka stejného jména patří v zahraničí někomu jinému, bere se jen u produktů z Česka a Slovenska
export const CHAINS = {
  l: { name: 'Lidl', store: 'lidl', brands: ['lidl', 'milbona', 'pilos', 'pikok', 'kania', 'combino', 'crownfield', 'freeway', 'solevita', 'saskia', 'belbake', 'alesto', 'sondey', 'italiamo', 'vemondo', 'fairglobe', 'snack day', 'mcennedy', 'j d gross', 'bellarom', 'perlenbacher', 'favorina', 'harvest basket', 'freshona', 'chef select', 'dulano', 'nautica', 'baresa', 'el tequito', 'vitasia', 'gelatelli', 'bon gelati', 'golden sun', 'maribel', 'mister choc', 'fin carre', 'tastino', 'grafschafter', 'metzgerfrisch', 'landjunker', 'primadonna', 'kong strong', 'eridanous', 'sol mar', 'culinea', 'ocean sea', 'lovilio', 'argus', 'my best veggie', 'next level meat', 'birchwood', 'trattoria alfredo', 'biotrend', 'merivio', 'bio organic', 'newgate', 'way to go'] },
  k: { name: 'Kaufland', store: 'kaufland', brands: ['kaufland', 'k classic', 'k bio', 'kbio', 'k take it veggie', 'k take it', 'k favourites', 'k purland', 'purland', 'k free', 'k to go', 'k mare', 'k stay well', 'k value'] },
  a: { name: 'Albert', store: 'albert', brands: ['albert', 'albert quality', 'albert bio', 'albert excellent', 'albert basic', 'nature s promise', 'natures promise', 'nature s promise bio'] },
  b: { name: 'Billa', store: 'billa', brands: ['billa', 'billa bio', 'billa premium', 'billa easy', 'clever', 'vocilka', 'ja naturlich', 'billa corso', 'billa regionalne', 'simply good'] },
  p: { name: 'Penny', store: 'penny', brands: ['penny', 'penny markt', 'penny ready', 'penny to go', 'boni', 'karlova koruna', 'dobre maso', 'san fabio', 'food for future', 'naturgut', 'crip crop'] },
  t: { name: 'Tesco', store: 'tesco', brands: ['tesco', 'tesco finest', 'tesco value', 'tesco organic', 'tesco plant chef', 'tesco free from', 'plant chef', 'stockwell', 'stockwell co', 'creamfields', 'hearty food co', 'ms molly s', 'eastmans', 'willow farms', 'grower s harvest', 'growers harvest'] },
  g: { name: 'Globus', store: 'globus', brands: ['globus', 'globus gold', 'korrekt'] },
  d: { name: 'dm', store: 'dm', brands: ['dmbio', 'dm bio', 'dm', 'sportness', 'das gesunde plus'] },
  r: { name: 'Rossmann', store: 'rossmann', brands: ['rossmann', 'enerbio', 'ener bio', 'genuss plus'] },
};
const CZ_ONLY = new Set([...CHAINS.a.brands, 'boni', 'globus', 'korrekt', 'clever']);
const BRAND = new Map();
for (const [c, x] of Object.entries(CHAINS)) for (const b of x.brands) BRAND.set(b, c);

/** Vrátí { own, sold }: řetězec podle vlastní značky a řetězce, kde se produkt prodává. */
export function chainsOf(brands, stores, cc, code = '') {
  const cz = cc.includes('cz') || cc.includes('sk') || (/^85[89]/.test(code) && code.length === 13);
  let own = '';
  for (const b of String(brands || '').split(',')) {
    const c = BRAND.get(norm(b));
    if (c && (cz || !CZ_ONLY.has(norm(b)) || (norm(b) === 'clever' && cc.includes('at')))) { own = c; break; }
  }
  const sold = new Set(own ? [own] : []);
  if (cz) { const words = new Set(norm(String(stores || '')).split(' ')); for (const [c, x] of Object.entries(CHAINS)) if (words.has(x.store)) sold.add(c); }
  return { own, sold: [...sold].join('') };
}

// ---------- stav potraviny: s = syrové, d = suché, '' = neurčeno (raději nic než špatný štítek) ----------
const RAW_WORD = /(^|[^\p{L}])(syrov(ý|á|é)|surov(ý|á|é)|raw|roh(e|es|er)?|surow(y|a|e)|nyers|chlazen(ý|á|é))($|[^\p{L}])/iu;
const PROCESSED = /smoked|cured|ham|sausage|salami|canned|prepared|cooked|breaded|nugget|jerky|bacon|frankfurter|meal|soup|sandwich|pate|pâté|spread|roast|grilled|marinated|surimi|dried m|dry-cured|deli|sliced|vegetarian|analog|substitute|plant-based/i;
// slova bez diakritiky: cokoli z toho znamená, že maso není syrové (nebo je ochucené)
const DONE = /tikka|asijsk|stremel|matjes|raucher|gerauch|gravad|graved|graavi|carpaccio|sushi|uzen|udene|udeny|udena|sunk|slanin|parky|parek|parok|klobas|salam|pecen(y|a|e|eho)\b|grilov|smazen|varen|konzerv|marin|obalov|nuget|nugget|strips|burger|kebab|gyros|trhan|jerky|susen|cooked|gebraten|gegart|gekocht|paniert|wedz|pieczon|smoked|roast|smoke|pulled|sous|olej|vlastni stav|vlastnej stav|protein|tycink|chips|sekan|pastik|zavit|mozzarel|syrem|syrom|plnen|nastroj|kapsick|granul|krmivo|dog|\bcat\b|karbanat|cevap|kofta|meatball|gulas(?! )/;
const DONE_WORD = { test: name => DONE.test(norm(name)) };
// české a slovenské balené maso většinou nemá v databázi kategorii, pozná se podle názvu výseku
const ANIMAL = /\b(kurec|kure\b|kurac|kruti|kruta|morac|morci|hovez|hovad|vepr|bravc|telec|telac|jehnec|jahnac|kachn|kralik|krali|losos|treska|pstruh|kapr\b)/;
const CUT = /rizk|rizek|rezn|rezen|stehn|prsa\b|prsia|prsni|prsne|kridl|kridel|ctvrt|stvrt|mlet|melnen|polotovar|kyta|kytk|stehno|plec|krkovi|\bbok|bocik|zebr|rebr|panenk|svickov|sviecko|rosten|kare\b|kotlet|kostk|nudlic|rezanc|steak|file|pupek|kliz|glejovk|jatra|pecen\b|srdc|zaludk|cele\b|surov|syrov(y|a|e)\b|chlazen|tatar/;

export function stateOfProduct(name, cats, kcal, p, c, f) {
  if (/dry pastas|(^|,)pastas|(^|,)rices|noodles/i.test(cats)) return kcal >= 325 && kcal <= 385 && c >= 60 && !/instant|meal|soup|cup|cakes|crackers|snack/i.test(cats) && !/instant|polévk|omáčk/i.test(name) ? 'd' : '';
  if (/(^|,)(lentils|chickpeas|dried legumes|dry legumes|beans|pulses|legume seeds)/i.test(cats)) return kcal >= 290 && kcal <= 390 && c >= 35 && !/flour|snack|chips|roasted/i.test(cats) ? 'd' : '';
  const n = norm(name);
  if (ANIMAL.test(n) && CUT.test(n) && !DONE.test(n) && !/smoked|cured|ham|sausage|salami|canned|jerky|bacon|dried|analog|alternative|meal|cooked/i.test(cats)) return p >= 13 && p <= 25 && c <= 1 ? 's' : '';
  const meat = /(^|,)(meats|poultries|chickens|turkeys|beef|pork|fresh meats|fishes|seafood)/i.test(cats);
  if (!meat || PROCESSED.test(cats) || DONE_WORD.test(name) || c > 1) return '';
  const fresh = /fresh|raw|chicken breasts|turkey breasts|cuts|ground|minced|fillet/i.test(cats);
  return p >= 13 && p <= 25 && (RAW_WORD.test(name) || fresh) ? 's' : '';
}
