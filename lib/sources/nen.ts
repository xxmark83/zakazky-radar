import type { Tender } from "../types";

// NEN (Národní elektronický nástroj, nen.nipez.cz) – státní nástroj, kde zadávají ministerstva, kraje,
// obce i malé zakázky. Oficiální API slouží jen k nákupu z e-katalogů, proto čteme veřejný seznam
// zakázek (HTML) s filtrem podle názvu. Zdarma, bez registrace.
const BASE = "https://nen.nipez.cz/verejne-zakazky";

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

// "09. 11. 2026 10:00" -> "2026-11-09"
const isoDate = (s: string) => {
  const m = s.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

// NEN hledá podřetězec v názvu – celé fráze najdou málo, proto hledáme jednotlivá slova se zkrácenou
// koncovkou („zákaznick“ najde i „zákaznického“). Nesouvisející výsledky pak vyřadí AI.
// obecná slova z víceslovných hesel („GAP analýza“, „penetrační testy“) by našla stovky nesouvisejících zakázek;
// krátké zkratky jako SOC, EDR a GAP jsou podřetězcem běžných slov („sociální“, „nedrážní“), hledáme je jen přes TED a AI
const STOP = new Set([
  "pro", "správa", "systém", "zaměstnanců", "občany", "klientů", "kontaktů",
  "analýza", "testy", "bezpečnost", "soc", "iso", "edr", "xdr", "gap",
  "tvorba", "stránky", "míru", "online", "žádosti", "elektronické",
  "test", "testování", "bezpečnostní", "bezpečnosti", "skenování", "revize", "audit", "zdrojového", "kódu",
  "code", "review", "red", "teaming", "etický", "aplikací",
]);
const ALWAYS = ["informační systém", "aplikac", "software"];
// všech pět oblastí najednou dá kolem 45 slov; dřív se četlo jen prvních 24 a slova posledních oblastí se na NEN vůbec neptala
const MAX_TERMS = 50;
export const terms = (keywords: string[]) => {
  const words = keywords
    .flatMap((k) => k.split(/\s+/))
    .filter((w) => w.length >= 3 && !STOP.has(w.toLowerCase()))
    .map((w) => (w.length >= 8 ? w.slice(0, -2) : w).toLowerCase());
  // víc oblastí najednou = víc slov; NEN se ptáme postupně, 24 slov se vejde do limitu hledání.
  // Obecná IT slova jdou první, aby je limit nikdy neodřízl. (Naše stažená data limit nemají – lib/match.ts.)
  // NEN hledá podřetězec, takže „zranitelnos“ je zbytečné vedle „zranitelno“ a „webová“ vedle „web“:
  // každé slovo nahradí nejkratší slovo seznamu, které v něm je (na místě toho prvního), a ušetří se dotaz
  const all = [...new Set([...ALWAYS, ...words])];
  const shortest = (w: string) => all.filter((v) => w.includes(v)).sort((a, b) => a.length - b.length)[0];
  return [...new Set(all.map(shortest))].slice(0, MAX_TERMS);
};

// NEN umí filtr na stav přímo v adrese (stavZP=neukoncena). Bez něj je otevřená jen zhruba každá čtvrtá zakázka
// a u častých slov („software“ má 800 řádků) se na ty starší otevřené nedostalo. S filtrem má slovo obvykle
// jednu až dvě stránky po 50 a čteme je všechny. (Rozsah stránek page=2-6 nepoužíváme – za poslední stránkou
// vrací 404 nebo prázdnou kostru a někdy znovu první stránku.)
// Filtrované dotazy jsou rychlé (kolem 1 s) a NEN na dotazy těsně po sobě odpovídá 503 – držíme rozestup
// a 503 po chvíli zkusíme znovu, jinak by slovo tiše vypadlo.
const GAP_MS = 800;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastAt = 0;
async function get(url: string) {
  for (let attempt = 0; ; attempt++) {
    const wait = lastAt + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    // status 0 = spojení spadlo (fetch failed) – zkusíme znovu stejně jako 503
    const res = await fetch(url, { signal: AbortSignal.timeout(12_000), cache: "no-store", headers: { "User-Agent": "zakazky-radar" } }).catch(() => null);
    lastAt = Date.now();
    if (res?.ok) return res.text();
    const status = res?.status ?? 0;
    if (process.env.NEN_DEBUG) console.warn("NEN", status, "pokus", attempt + 1);
    if ((status !== 503 && status !== 429 && status !== 0) || attempt >= 2) throw new Error(status ? `NEN ${status}` : "NEN neodpovídá");
    await sleep(3000 * (attempt + 1));
  }
}

const MAX_PAGES = 20; // 1000 otevřených zakázek na jedno slovo
async function page(term: string, n: number) {
  const url = `${BASE}/p:vz:nazev=${encodeURIComponent(term)}&stavZP=neukoncena${n > 1 ? `&page=${n}` : ""}`;
  const html = await get(url);
  const rows: string[][] = [];
  for (const tr of html.match(/<tr[^>]*>[\s\S]*?<\/tr>/g) ?? []) {
    const cells = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => decode(m[1]));
    if (cells.length >= 6 && /^N\d+\//.test(cells[1])) rows.push(cells);
  }
  const last = Math.max(1, ...[...html.matchAll(/[&;]page=(\d+)(?![\d-])/g)].map((m) => +m[1]));
  return { rows, last };
}

// Otevřená zakázka bez lhůty: v NEN jich visí stovky i několik let starých (nikdo je neuzavřel). Rok je v systémovém
// čísle (N006/26/V… = 2026) – bereme letošní a do konce dubna i loňské.
const fresh = (code: string, now: Date) => {
  const y = +(code.match(/^N\d+\/(\d{2})\//)?.[1] ?? NaN);
  if (Number.isNaN(y)) return true;
  const cur = now.getFullYear() % 100;
  return y >= cur || (y === cur - 1 && now.getMonth() < 4);
};

// budgetMs: jeden dotaz na NEN trvá 1–3 s včetně rozestupu, slovo stojí obvykle jeden až dva dotazy
// (jedna oblast kolem půl minuty, všech pět oblastí = 50 slov kolem 2,5 minuty; hledání má na všechno 5 minut i s AI).
// Po vyčerpání času vrátíme, co máme – stejné zakázky jsou i v denním sběru profilů (nen.nipez.cz/profil/…).
// Výsledek nese i „partial“: text, co se nestihlo nebo selhalo. „Nic nového“ a „prohledali jsme jen část“
// jsou různé výsledky a hledání i ranní běh to musí umět říct.
export type Partial = { partial?: string };
export function nenNote(s: { terms: number; asked: number; failed: number; pagesCut: number }): string | undefined {
  const parts = [
    s.asked < s.terms ? `prohledáno ${s.asked - s.failed} z ${s.terms} slov, na zbytek nezbyl čas` : "",
    s.failed ? `${s.failed} ${s.failed === 1 ? "slovo selhalo" : s.failed < 5 ? "slova selhala" : "slov selhalo"}` : "",
    s.pagesCut ? `u ${s.pagesCut} slov se nenačetly všechny stránky` : "",
  ].filter(Boolean);
  return parts.length ? parts.join("; ") : undefined;
}

export async function fetchNen(opts: { keywords: string[]; budgetMs?: number }): Promise<Tender[] & Partial> {
  const now = new Date();
  const today = now.toLocaleDateString("sv-SE", {timeZone:"Europe/Prague"});
  const stopAt = Date.now() + (opts.budgetMs ?? 150_000);
  const seen = new Map<string, Tender>();

  // NEN při souběžných dotazech vrací 503 – ptáme se postupně a chybu jednoho slova přeskočíme
  const list = terms(opts.keywords);
  let failed = 0;
  let asked = 0;
  let pagesCut = 0; // slova, u kterých se nenačetly všechny stránky (chyba nebo čas)
  for (const term of list) {
    if (Date.now() > stopAt) break;
    asked++;
    try {
      const first = await page(term, 1);
      let rows = first.rows;
      // další stránky; když některá selže nebo dojde čas, to už načtené nezahazujeme
      try {
        const lastPage = Math.min(first.last, MAX_PAGES);
        let n = 2;
        for (; n <= lastPage && Date.now() < stopAt; n++) {
          const next = (await page(term, n)).rows;
          if (!next.length) break;
          rows = rows.concat(next);
        }
        if (n <= lastPage && Date.now() >= stopAt) pagesCut++;
      } catch (e) {
        pagesCut++;
        if (process.env.NEN_DEBUG) console.warn("NEN", term, "další stránka:", String(e));
      }
      // sloupce: Detail | Systémové číslo | Název | Stav | Zadavatel | Lhůta
      for (const [, code, title, state, buyer, lhuta] of rows) {
        const deadline = isoDate(lhuta);
        if (state !== "Neukončen" || (deadline ? deadline < today : !fresh(code, now))) continue;
        const id = `nen-${code}`;
        if (seen.has(id)) continue;
        seen.set(id, {
          id,
          source: "NEN",
          kind: "open",
          title,
          buyer,
          published: null,
          deadline,
          deadlines: deadline ? [{ date: deadline, time: lhuta.match(/\b([01]?\d|2[0-3]):[0-5]\d\b/)?.[0].padStart(5,"0") }] : [],
          value: null,
          currency: null,
          cpv: [],
          description: "",
          url: `${BASE}/detail-zakazky/${code.replace(/\//g, "-")}`,
        });
      }
    } catch (e) {
      failed++;
      if (process.env.NEN_DEBUG) console.warn("NEN", term, String(e));
    }
  }
  if (failed === asked) throw new Error(asked ? "NEN neodpovídá" : "na NEN nezbyl čas");
  return Object.assign([...seen.values()], { partial: nenNote({ terms: list.length, asked, failed, pagesCut }) });
}
