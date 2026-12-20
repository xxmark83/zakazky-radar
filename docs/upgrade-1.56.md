# Zakázky radar 1.56.0

## Nastavení před nasazením

Stávající klíče a uložené stavy zůstávají. Migrace databáze není potřeba. Dříve neuložená posouzení nelze zpětně získat. Zkontrolujte přihlášení, připojení k Redis a proměnné prostředí podle [README](../README.md).

- Pro hlídání nastavte `CRON_SECRET`, adresu každého účtu a `RESEND_API_KEY`. Pro více příjemců zkontrolujte i odesílatele `ALERT_FROM`.
- Pro nové hodnocení nastavte `ANTHROPIC_API_KEY` a připojte Upstash Redis. Výchozí měsíční rozpočet na účet je 5 USD. Nastavení účtu má přednost před `AI_BUDGET_USD`.
- Při více účtech na Vercelu zkontrolujte `VERCEL_PROJECT_PRODUCTION_URL`. V produkci se každý účet spouští samostatným požadavkem na tuto doménu. Bez ní se účty zpracují souběžně v jedné funkci.
- Zkontrolujte naplánované úlohy v [vercel.json](../vercel.json). Časy jsou v UTC a skutečný okamžik spuštění závisí na plánovači. Změny souboru `data/profily.json` nyní vyvolají sestavení i do pěti hodin od posledního nasazení. U ostatních čistě datových změn zůstává dosavadní interval.

## Kontrola po nasazení

1. Na zkušebním účtu uložte posouzení a otevřete stejnou zakázku na druhém zařízení. Zkontrolujte i zdroj kvalifikačního požadavku. Odkaz na dokument se nabízí jen při jednoznačné shodě s nalezeným souborem s adresou HTTPS. Číslo strany vychází z posouzení a je potřeba ho ověřit v podkladech.
2. V Nastavení zkontrolujte adresu a pošlete zkušební e-mail na účet. U ranního přehledu v 05:00 ověřte datum profilů a RSS. Přijetí službou Resend ještě nepotvrzuje doručení do schránky.
3. Po zveřejnění nové verze dat ji zachytí některá z kontrol v 08:15, 13:15, 18:15 a 22:15. Kontroly čtou profily a RSS. Posílají nové shody, novinky od sledovaných zadavatelů a změny u sledovaných zakázek. Pravidelné připomínky a týdenní souhrn zůstávají v ranním běhu. Bez novinek se přehled neposílá.
4. V historii za 14 dní kontrolujte ID verze, neúplné zdroje, sloučená ID a dobu od prvního načtení verze aplikací do přijetí přehledu službou Resend. První načtení může být později než nasazení. U starších souborů se používá čas aktualizace, chybějící časy sběru se nedopočítávají. Přeskočená kontrola stejné zpracované verze nevytváří další přehled.
5. Ověřte, že se v jedné zprávě žádné ID tipu neopakuje. V historii je počet odstraněných duplicit a nejvýše 40 odeslaných tipů. Po chybě odeslání se tip neoznačí jako odeslaný. Změny čekají na další pokus 14 dní. Výpadek po přijetí zprávy a před zápisem do databáze může vést k opakování v dalším běhu.

## Jak číst výsledky

- TED rozdělí fráze do dávek po 40. U neúplného výsledku se zobrazí varování. Při shodě počtu dat, časů a částí radar zachová jejich vazbu. Bez známého času zůstane celodenní událost. Český čas bez zóny se počítá pro Prahu. Chybějící lhůta vyžaduje kontrolu u zadavatele.
- Dnes kombinuje poslední hledání a až 50 tipů z hlídání za sedm dní. DNS mají samostatný seznam. Rezerva vyjadřuje rozdíl předpokládané hodnoty a ceny práce v Kč vůči hodnotě zakázky. Další náklady ji snižují.
- Pro cenové rozpětí je potřeba aspoň pět cen v Kč. Při menším vzorku detail označuje výpočet z předpokládané hodnoty jako scénář. Odhad šance se zobrazuje až u deseti řízení s počtem nabídek a vychází z jednoduchého modelu. Shoda s profilem a výsledek soutěže jsou dvě různé veličiny.
- V části Přesnost tipů kontrolujte pro každé hledání a hlídání až deset nejlépe hodnocených zakázek nad prahem a až tři pod prahem. Výběr se pro stejná data mění s týdnem. Ukládá se poslední neprázdný vzorek pro daný profil. Zájem vychází ze stavů Zvažuji až po výsledek. „Ne“ tip vyřadí. Bez odpovědi se tip do jmenovatele nezapočítá.

## Měření AI

Každá dávka si před požadavkem atomicky rezervuje část měsíčního limitu účtu v Redis. Rezervace počítá s odhadem vstupu, rezervou na režii a plným výstupem. Po odpovědi se vyrovná podle vykázaných tokenů. Při ztrátě spojení bez vyúčtování zůstane částka započtená v daném měsíci UTC. Při nedostupném měření se nové placené hodnocení zastaví a hledání může použít uložená skóre.

Výpočet v [lib/budget.ts](../lib/budget.ts) závisí na sazbách modelů a přesnosti odhadu tokenů. Při změně modelů porovnejte sazby s údaji dodavatele pro [Haiku](https://platform.claude.com/docs/en/models/haiku-5-5/overview) a [Opus](https://platform.claude.com/docs/en/models/opus-5-5/overview). Skutečnou fakturaci ověřte u poskytovatele.
