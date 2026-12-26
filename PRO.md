# TenderRadar PRO pro pilotní týmy

Záložka **PRO** nebo adresa `/?pro=1` propojuje hledání, obchodní případy, kalkulaci a doklady. Původní přehled zakázek zůstává osobní. Do týmového prostoru se příležitost přenese až uložením. Podání nabídky provádí člověk.

## Rychlá kontrola

1. S Node.js 24 spusť `npm ci`, `npm run typecheck`, `npm test` a `npm run build`. Pro místní ukázku bez klíčů použij `npm run dev` a otevři `http://localhost:3000/?pro=1`. Bez centrálního úložiště zůstávají případy v daném prohlížeči.
2. V **Obnovách** zvol všechna období a zkus `ESET` nebo `1lf UK`. Číslo v kartě je historická částka uvedená ve zdroji, případně odhad bez DPH. U českých záznamů může být zveřejňující subjekt na jiné straně obchodu. Zkontroluj role stran, objednávku, verze, výpověď, dodatky i případný nový nákup.
3. Přes **Prověřit obnovu** založ případ, zvol obchodníka, další krok a termín. Ulož důkaz. Ověření zapni po kontrole dokumentu. Rok bez konkrétního dne je v samostatném filtru. U záznamu s více produkty se automaticky navrhuje jedna shoda, další plnění vyžaduje samostatný případ.
4. V **CyberQuote** stáhni šablonu XLSX. Lze použít i CSV se středníkem a záhlavím `SKU;pocet;cena`. Cena je nákup za jednotku bez DPH. Do SKU zahrň období licence. Porovnej stejné období, obsah i měnu u každého dodavatele. Vyplň platnost ceníku, při EUR také kurz a jeho datum. Výstup je v Kč. Práce a podpora jsou v Kč.
5. Při nákladu 220 000 Kč a marži 20 % vychází 275 000 Kč bez DPH. Po uložení a schválení je dostupný Word, Excel a tisk do PDF. Hromadný výběr do deseti případů umožňuje kopii kalkulace a společný export schválených nabídek. Zkontroluj počet schválených případů před exportem. Úprava ceny vyžaduje nové schválení.
6. V **TrustDesku** ulož otázku, odpověď, dokument s verzí, zdroj, stranu a případné datum platnosti. Po schválení vyplň dotazník z textu po řádcích nebo prvního sloupce XLSX bez záhlaví. Doplní se pouze jedna platná shoda na přesnou otázku po úpravě mezer a velikosti písmen. U konkrétní soutěže zkontroluj povinné požadavky k termínu podání. Nejasné důkazy prověří člověk.

## Hledání a vyhodnocení pilotu

Ve firemním zadání popiš portfolio, kapacitu, partnery a kvalifikaci. Při změně zadání nebo cenových hranic se mění klíč AI skóre. Při prvním spuštění po aktualizaci mohou vzniknout náklady na nové hodnocení. Strop AI vázaný na účet vyžaduje Redis. Kontrola před voláním nezaručuje přesné zastavení uprostřed dávky.

- Nad výsledky zkus `"ochrana koncových stanic" -hardware`. Filtr cen vyřazuje pouze známé částky v Kč. Slovník rozšiřuje vstupní dotaz, krátké zkratky ve výsledcích se hledají jako celá slova.
- Podobné zakázky se řadí podle textu, skupin příbuzných pojmů a CPV. Volitelná úprava pořadí podle uložených rozhodnutí nemění AI skóre ani e-mailový práh. Přehled PRO ukáže nejvýše deset otevřených a deset připravovaných z posledního hledání a označených zakázek. Skóre na stupnici 1–10 je zaokrouhlená vhodnost, pravděpodobnost výhry z něj nelze určit.
- Pro pilot zkontroluj relevanci prvních deseti položek každého profilu, dohledatelnost na nezávislé stovce známých zakázek, správnost termínů proti přílohám a čas od objevení po rozhodnutí. Sleduj zvlášť výpadky zdrojů, vyřazení filtrem a chyby modelu.

## Databáze, účty a role

Zachovej přihlášení `OWNER_*` a `USER_*` podle README. Účty a identifikátory organizací nesdílej mezi firmami. V produkci používej TLS, neveřejnou databázi, oddělené přístupy a ověřené zálohy. Proměnné nastav na serveru. Příkazy v terminálu potřebují exportované proměnné prostředí.

```sh
# Po nastavení PRO_DATABASE_URL na samostatnou PostgreSQL databázi
node_modules/.bin/tsx scripts/feeds.ts init
```

```json
{"firma":{"plan":"Business","members":{"eva":"admin","jan":"sales","iva":"review","petr":"read"}}}
```

Tento JSON patří do `PRO_TEAMS`. Jména odpovídají účtům malými písmeny. Jeden účet může mít jeden tým. Bez přiřazení vzniká osobní prostor. Tým bez centrální databáze nelze otevřít. PostgreSQL má přednost, alternativou pro případy je stávající Upstash Redis. Přepnutí úložiště neprovádí přenos dat.

| Role | Oprávnění |
|---|---|
| read | Číst týmové případy, interní ceny a doklady, stáhnout soubory a exporty |
| sales | Navíc upravovat případy a kalkulace, ověřit termín a předat případ do CRM |
| review | Navíc schválit kalkulaci a odpověď |
| admin | Navíc odstranit týmový soubor a spravovat nastavené předplatné |

Týmový prostor uchovává až 500 případů, 300 odpovědí a posledních 60 záznamů změn. Při kolizi verzí načti změny týmu a zopakuj úpravu. Soukromá knihovna do 3 MB na soubor vyžaduje PostgreSQL a přiřazený tým. Lokální čtečka TrustDesku soubory sama do knihovny neukládá. Všichni členové firmy vidí náklady. Před sdílením s externisty odděl citlivé podklady. Pro placený provoz stanov pravidla uchovávání a výmazu, ochrany souborů a předávání podkladů poskytovatelům AI.

## Zdroje a plánování

`npm run sync:sk` stáhne výběr z posledních deseti položek katalogu pro Vestník a při prvním spuštění sedm dní změn CRZ. Další spuštění doplní až 30 dní CRZ. V aplikaci zapni Slovensko pro vyhledávání ve Vestníku. Registr v Obnovách má vlastní filtr země.

- [ÚVO SR, Vestník](https://data.slovensko.sk/datasety/19ea2d7c-6c0d-45cc-ab53-85db6563c26e), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Import vybírá oznámení, převádí pole a odstraňuje duplicity. Při více částech ukazuje nejzazší termín s upozorněním. Dílčí termíny, opravy a zrušení ověř v originále.
- [CRZ SR](https://www.crz.gov.sk/stahovanie-udajov-z-crz/) poskytuje denní změny. Vybrány jsou záznamy s IČO obou stran a vyplněnou platností. Konec smlouvy se může lišit od konce licence.
- [Registr smluv ČR](https://smlouvy.gov.cz/stranka/otevrena-data) uchováváme ve výběru IT. Import drží pět let a starší položky s aktuálním či budoucím rokem v názvu. Historii doplň po měsících příkazem `node scripts/smlouvy.mjs RRRR-MM RRRR-MM` od nejstaršího po nejnovější, poté proveď běžnou aktualizaci. Změna retence sama starší záznamy nedoplní.
- Doplňkové plány nákupů lze nahrát do `data/signals.json`. Příklad je níže. Zdroje spravuje provozovatel. U každého zdroje ověř licenci pro komerční použití a rozsah redistribuce.

```json
{"updated":"2027-01-02","rows":[{"id":"plan-1","buyer":"Obec","country":"CZ","title":"Obnova licencí ESET","url":"https://example.org/plan","published":"2027-01-01","expected":"2027-06-01","cpv":["48760000"]}]}
```

Pro veřejné přílohy dej do `public-input/index.json` pole objektů `[{"id":"rs-123","file":"priloha.pdf","url":"https://example.org/priloha.pdf"}]`. ID odpovídá záznamu registru nebo profilu. Do stejného adresáře patří ověřené veřejné soubory. Obsah tohoto indexu se sdílí napříč firmami. Firemní dokumenty patří do soukromé knihovny. Pro PDF nainstaluj Poppler, pro skeny také Tesseract s příslušnými jazyky. Zpracuje se nejvýše 60 stran PDF a soubor do 15 MB. OCR zapíná `RADAR_OCR=ces+slk`. Spusť `node_modules/.bin/tsx scripts/attachments.ts` v izolovaném prostředí.

### Samostatný server pro sběr

Použij trvalou pracovní kopii se stavem sběrače a `npm ci`. Při `PRO_REMOTE_FEEDS=1` a nastaveném PostgreSQL aplikace načítá importy z databáze s dvouminutovou mezipamětí. Chybějící import může použít místní soubor. Příklady Linux cron po nastavení cesty, Node.js a proměnných prostředí pro úlohy jsou níže. Pro stejný zdroj používej jediný plánovač. Sleduj logy, chyby a stáří dat.

```text
15 2 * * * /srv/radar/scripts/pro-worker.sh sk
15 3 * * * /srv/radar/scripts/pro-worker.sh smlouvy
30 4 * * * /srv/radar/scripts/pro-worker.sh profily
10 */3 * * * /srv/radar/scripts/pro-worker.sh vhodne
30 1 8 * * /srv/radar/scripts/pro-worker.sh isvz
```

Vybrané adresy profilů pro přednostní stažení dej do `PRIORITY_PROFILES` oddělené čárkou. Pro index příloh spusť `scripts/pro-worker.sh attachments`. Pro ručně připravené plány použij `node_modules/.bin/tsx scripts/feeds.ts push signals`. Úlohy nic neposílají na GitHub. Dostupnost portálů závisí na síti provozovatele.

## Volitelné služby

- Ranní `/api/cron` vyžaduje `CRON_SECRET`. Pro e-maily nastav Resend a adresy uživatelů. Ověřená obnova přidělená konkrétnímu účtu vyvolá připomínku při vstupu do pásma 365, 180 nebo 90 dnů. Při pozdním založení odejde jen aktuální pásmo. Změna sledovaného záznamu či jeho zmizení pozastaví připomínku. Samostatně zveřejněné dodatky a nové nákupy vyžadují kontrolu.
- `PRO_RAYNET` má tvar `{"firma":{"instance":"nazev","login":"uzivatel@example.org","key":"tajny-klic","owners":{"jan":42}}}`. Po potvrzení aplikace porovná zemi a IČO, při možné duplicitě zastaví zápis. Vytvoří lead, uloží externí ID a při dalším přenosu aktualizuje stejný lead. Při nejasném výsledku zůstane rezervace. Správce zkontroluje CRM před případným uvolněním rezervace. Bez API je dostupný tabulkový export.
- Stripe Checkout a zákaznický portál vyžadují `STRIPE_SECRET_KEY`, HTTPS `PRO_PUBLIC_URL`, `PRO_CUSTOMERS` ve tvaru `{"firma":"cus_…"}` a `PRO_PRICES` ve tvaru `{"Starter":"price_…","Professional":"price_…","Business":"price_…"}`. Ceny nastav ve Stripe, nejprve v testovacím režimu. Přiřazení tarifu a práv je ruční v `PRO_TEAMS`. Automatické řízení přístupu podle plateb, SSO a individuální Enterprise podmínky zatím nejsou součástí pilotu.
