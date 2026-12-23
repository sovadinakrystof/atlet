# Databáze potravin

- **Produkty a čárové kódy:** [Open Food Facts](https://world.openfoodfacts.org), export z 23. 12. 2026. Databáze je pod licencí [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), její obsah pod [DbCL 1.0](https://opendatacommons.org/licenses/dbcl/1-0/). Tento upravený výběr je šířen pod stejnou licencí ODbL.
- **Základní potraviny** (`js/basic.js`): USDA FoodData Central, SR Legacy (volné dílo). Typicky česká jídla jsou medián hodnot českých výrobků z Open Food Facts.

| Soubor | Obsah |
|---|---|
| `local.gz` | 25 101 produktů z Česka a Slovenska, telefon si je stáhne celé (0,7 MB) |
| `codes-*.bin`, `codes.idx.gz` | 3 328 529 čárových kódů z celého světa, stahuje se vždy jen blok kolem 10 kB |
| `search-*.bin`, `search.idx.gz` | hledání podle názvu v 281 328 zahraničních produktech |

Vynechané jsou produkty bez platného kódu, názvu, kalorií nebo živin a produkty, kde kalorie zjevně neodpovídají živinám.

## Obnovení

Stáhni `https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz` (1,6 GB) mimo projekt a spusť:

```
node tools/foods-extract.mjs en.openfoodfacts.org.products.csv.gz produkty.tsv
node tools/foods-build.mjs produkty.tsv db local 2026-12-23
node tools/foods-build.mjs produkty.tsv db codes 2026-12-23
node tools/foods-build.mjs produkty.tsv db search 2026-12-23
```

Nakonec změň datum `DB_VERSION` v `js/foods.js`, aby si telefony stáhly novou verzi.
