# ATLET – aplikace pro sportovce

Mobilní webová aplikace (PWA) podle návrhu ATLET z Figmy. Sleduje trénink s GPS trasou, kroky, stravu, pitný režim a regeneraci. Data se ukládají jen v telefonu (localStorage). Osobní data se nikam neposílají. Fotky obalů se při hledání, skenování a v seznamu jídel stahují z Open Food Facts podle čárového kódu produktu. Fotky základních potravin jsou přímo v aplikaci.

## Co umí

| Obrazovka | Funkce |
|---|---|
| **Přehled** | Připravenost k tréninku, kroky, spálené kalorie, doporučený trénink na dnešek, souhrn výživy. Klepnutí na datum otevře kalendář, kde má každý den souhrn regenerace, spánku, pohybu, tréninků, váhy a stravy |
| **Trénink** | Běh / chůze / kolo s GPS trasou na mapě, posilování; živé měření času, vzdálenosti, tempa, kalorií, převýšení a tepové zóny; úseky, pauza, zámek obrazovky; historie s detailem trasy |
| **Strava** | Cíl jídelníčku (zhubnout, udržet váhu, nabrat svaly) s výpočtem kalorií a živin podle pohlaví, věku, výšky, váhy a pohybu, vlastní cíle, 4 jídla denně, kalendář předchozích dnů s příjmem, výdejem a aktivitou, databáze (590 základních potravin syrových i upravených, 44 tisíc produktů z obchodů v Česku a okolí offline s výběrem podle řetězce, 366 tisíc dalších evropských produktů, 3,3 milionu čárových kódů), fotky potravin, detail s nutričními hodnotami i u zapsaných jídel, zadávání na gramy i kusy, vlastní potraviny, skenování kódů kamerou nebo z fotky, pitný režim |
| **Regenerace** | Ranní check-in (spánek, váha, únava, energie, tep v klidu, HRV) → skóre připravenosti, graf spánku, vývoj váhy, tréninková zátěž, doporučení |
| **Profil** | Profilová fotka, hlavní cíl (závod, váha, síla nebo vlastní), objem tréninku za 8 týdnů, osobní rekordy, nastavení, export a import dat |
| **Hodinky** | Apple Watch: import z aplikace Zdraví (export.zip) – kroky, spálené kalorie, váha, spánek, klidový tep, HRV a tréninky s GPS trasou. Garmin: soubory FIT, TCX, GPX nebo ZIP z Garmin Connect |

## Spuštění na počítači

```powershell
node serve.js
```

Otevři http://localhost:5173. Pro vyzkoušení bez telefonu přidej `?sim=1`, tedy http://localhost:5173/?sim=1. Pak se GPS, kroky i tepový pás simulují.

## Použití na mobilu

Senzory (GPS, pohybový senzor pro kroky, kamera, Bluetooth) fungují **jen přes HTTPS**. Nejjednodušší je složku nahrát na bezplatný hosting:

- **Netlify Drop**: na https://app.netlify.com/drop přetáhni celou složku. Hned dostaneš HTTPS adresu.
- **GitHub Pages**: nahraj soubory do repozitáře a zapni Pages.

Pak adresu otevři v telefonu a nainstaluj:

- **iPhone**: Safari → Sdílet → *Přidat na plochu*
- **Android**: Chrome → ⋮ → *Instalovat aplikaci*

## Omezení webové aplikace

- Kroky a GPS se měří, **jen když je aplikace otevřená** (při tréninku zůstává obrazovka zapnutá). Na pozadí web měřit nesmí. Pro to by byla potřeba nativní aplikace (Swift/Kotlin, React Native).
- Živý tep se měří jen z **Bluetooth hrudního pásu** (Chrome na Androidu a počítači). Safari na iPhonu Web Bluetooth nepodporuje – data z Apple Watch se proto načítají exportem z aplikace Zdraví (Profil → Nastavení → Hodinky), případně živě přes prohlížeč Bluefy a aplikaci v hodinkách, která vysílá tep přes Bluetooth.
- Webová aplikace nemá přímý přístup k Apple Zdraví (HealthKit). Automatickou synchronizaci by umožnila jen nativní aplikace pro iOS.
- Kalorie a rekordy jsou orientační odhady.

## Struktura

```
index.html            kostra aplikace + ikony
css/app.css           vzhled (barvy a písma z Figmy)
icons/                logo a ikony na plochu (zdroj icon.svg)
js/app.js             navigace a spuštění
js/store.js           ukládání dat
js/calc.js            výpočty (kalorie, připravenost, zátěž, rekordy)
js/sensors.js         kroky, GPS, tepový pás
js/workout.js         záznam probíhajícího tréninku
js/screens/*.js       jednotlivé obrazovky
js/screens/history.js kalendář všech dnů a souhrn dne
js/screens/diet.js    cíl jídelníčku (zhubnout, udržet váhu, nabrat svaly)
js/goals.js           hlavní cíl (závod, váha, síla, vlastní)
js/garmin.js          čtení tréninků ze souborů FIT, TCX a GPX
js/health.js          import z Apple Zdraví
js/foods.js           hledání potravin a čárových kódů
js/units.js           množství v kusech, porcích a gramech
js/basic.js           základní potraviny
js/basic-extra.js     fotky a další živiny základních potravin
js/photo-credits.js   autoři a licence fotek (Wikimedia Commons)
img/food/             fotky základních potravin
db/                   databáze produktů (zdroj, licence a obnovení viz db/README.md)
tools/                skripty, které databázi sestavují
sw.js                 offline režim
```
