# ATLET – aplikace pro sportovce

Mobilní webová aplikace (PWA) podle návrhu ATLET z Figmy. Sleduje trénink s GPS trasou, kroky, stravu, pitný režim a regeneraci. Data se ukládají jen v telefonu (localStorage). Osobní data se nikam neposílají. K naskenovanému produktu se z Open Food Facts stahuje jen fotka obalu, a to podle čárového kódu.

## Co umí

| Obrazovka | Funkce |
|---|---|
| **Přehled** | Připravenost k tréninku, kroky, spálené kalorie, doporučený trénink na dnešek, souhrn výživy |
| **Trénink** | Běh / chůze / kolo s GPS trasou na mapě, posilování; živé měření času, vzdálenosti, tempa, kalorií, převýšení a tepové zóny; úseky, pauza, zámek obrazovky; historie s detailem trasy |
| **Strava** | Kalorie a makroživiny, 4 jídla denně, vestavěná databáze (466 základních potravin, 25 tisíc českých a slovenských produktů offline, 3,3 milionu čárových kódů z celého světa), vlastní potraviny, skenování čárových kódů kamerou nebo z fotky (funguje i na iPhonu) s kartou produktu ke kontrole (Open Food Facts), pitný režim |
| **Regenerace** | Ranní check-in (spánek, únava, energie, tep v klidu, HRV) → skóre připravenosti, graf spánku, tréninková zátěž, doporučení |
| **Profil** | Profilová fotka, hlavní cíl (závod), objem tréninku za 8 týdnů, osobní rekordy, nastavení, export a import dat |
| **Apple Watch** | Import z aplikace Zdraví (export.zip): kroky, spánek, klidový tep, HRV a tréninky včetně GPS trasy |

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
- Živý tep se měří jen z **Bluetooth hrudního pásu** (Chrome na Androidu a počítači). Safari na iPhonu Web Bluetooth nepodporuje – data z Apple Watch se proto načítají exportem z aplikace Zdraví (Profil → Nastavení → Apple Watch a Zdraví), případně živě přes prohlížeč Bluefy a aplikaci v hodinkách, která vysílá tep přes Bluetooth.
- Webová aplikace nemá přímý přístup k Apple Zdraví (HealthKit). Automatickou synchronizaci by umožnila jen nativní aplikace pro iOS.
- Kalorie a rekordy jsou orientační odhady.

## Struktura

```
index.html            kostra aplikace + ikony
css/app.css           vzhled (barvy a písma z Figmy)
js/app.js             navigace a spuštění
js/store.js           ukládání dat
js/calc.js            výpočty (kalorie, připravenost, zátěž, rekordy)
js/sensors.js         kroky, GPS, tepový pás
js/workout.js         záznam probíhajícího tréninku
js/screens/*.js       jednotlivé obrazovky
js/foods.js           hledání potravin a čárových kódů
js/basic.js           základní potraviny
db/                   databáze produktů (zdroj, licence a obnovení viz db/README.md)
tools/                skripty, které databázi sestavují
sw.js                 offline režim
```
