# Databáze potravin

- **Produkty a čárové kódy:** [Open Food Facts](https://world.openfoodfacts.org), export z 29. 12. 2026 (hledání a produkty v telefonu) a z 23. 12. 2026 (čárové kódy). Databáze je pod licencí [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), její obsah pod [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/). Tento upravený výběr je šířen pod stejnou licencí ODbL.
- **Základní potraviny** (`js/basic.js`): USDA FoodData Central, SR Legacy (volné dílo). Typicky česká jídla jsou medián hodnot českých výrobků z Open Food Facts.
- **Fotky produktů** se načítají přímo z Open Food Facts (CC BY-SA 3.0), v databázi je jen číslo verze fotky. Vedle základních živin jsou v ní i nasycené tuky, cukry, vláknina a sůl.
- **Fotky základních potravin** (`img/food/`) jsou z [Wikimedia Commons](https://commons.wikimedia.org), zmenšené. Autora a licenci každé z nich uvádí `js/photo-credits.js` a detail potraviny v aplikaci.

| Soubor | Obsah |
|---|---|
| `local.gz` | 44 394 produktů, telefon si je stáhne celé (1,6 MB): všech 25 197 z Česka a Slovenska a vlastní značky Lidlu, Kauflandu, Billy a Penny z Německa, Rakouska, Polska a Maďarska |
| `codes-*.bin`, `codes.idx.gz` | 3 328 529 čárových kódů z celého světa, stahuje se vždy jen blok kolem 10 kB |
| `search-*.bin`, `search.idx.gz` | hledání podle názvu v dalších 366 839 evropských produktech |

**Řetězce:** pozná je `tools/foods-chains.mjs` podle vlastní značky (Pilos → Lidl, K-Classic → Kaufland…) nebo podle pole „obchody“. Řetězce samy databázi svých výrobků nezveřejňují, takže výběr obsahuje jen to, co do Open Food Facts někdo zadal.

**Štítky Syrové a Suché:** u baleného masa a ryb se odhadují z názvu a živin, u těstovin, rýže a luštěnin z kategorie a kalorií. Když si pravidla nejsou jistá, produkt štítek nemá.

Vynechané jsou produkty bez platného kódu, názvu, kalorií nebo živin a produkty, kde kalorie zjevně neodpovídají živinám.

## Obnovení

Stáhni `https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz` (1,6 GB) mimo projekt a spusť:

```
node tools/foods-extract.mjs en.openfoodfacts.org.products.csv.gz produkty.tsv
node tools/foods-build.mjs produkty.tsv db local 2026-12-29
node tools/foods-build.mjs produkty.tsv db codes 2026-12-29
node tools/foods-build.mjs produkty.tsv db search 2026-12-29
```

Nakonec změň `V_SEARCH` (a po obnovení kódů i `V_CODES`) v `js/foods.js`, aby si telefony stáhly novou verzi.
