import { expand } from "./discovery";
import { bare, matcher } from "./match";
import type { Profile } from "./types";

export const PRESETS: Profile[] = [
  {
    name: "CRM a zákaznické portály",
    profile:
      "Nabízím levné cloudové řešení pro zakázky malého rozsahu (zhruba do 3 mil. Kč bez DPH): jednoduché CRM „Kotva“ (evidence kontaktů, klientů, žadatelů, obchodních případů, úkolů, helpdesk) a zákaznické / klientské portály (portál pro občany, klienty nebo partnery – přihlášení, formuláře, žádosti, stav vyřízení, dokumenty, objednávky). Zákazníci: obce, úřady, příspěvkové organizace, státní firmy. Rychlé nasazení, nízká cena, úpravy na míru. Nezajímají mě velké systémové integrace, hardware, stavby ani zakázky pro velké integrátory.",
    keywords:
      "CRM, zákaznický portál, klientský portál, portál pro občany, objednávkový portál, helpdesk, evidence klientů, správa kontaktů, webová aplikace, servicedesk, agendový systém",
    cpv: "48000000 72000000",
  },
  {
    name: "Vzdělávací portál",
    profile:
      "Nabízím vzdělávací portál / LMS: e-learningové kurzy, testy, certifikáty, evidence školení zaměstnanců, povinná školení (BOZP, GDPR, kyberbezpečnost). Ověřeno pilotem pro velkou státní firmu (Česká pošta). Levné SaaS řešení, zakázky malého rozsahu.",
    keywords: "e-learning, LMS, vzdělávací portál, školení zaměstnanců, vzdělávací systém, elearning, moodle",
    cpv: "80420000 80500000 48190000 72000000",
  },
  {
    name: "Kybernetická bezpečnost",
    profile:
      "Nabízím služby a řešení kybernetické bezpečnosti pro zakázky malého a středního rozsahu: GAP analýzu podle NIS2 a zákona o kybernetické bezpečnosti (vstupní audit, analýza rizik, plán opatření, bezpečnostní dokumentace, ISMS / ISO 27001), SIEM a SOC (sběr a vyhodnocení logů, dohled 24/7, reakce na incidenty), ochranu koncových stanic – endpoint, EDR / XDR, antivirus – a související služby (firewall, skenování zranitelností, penetrační testy, školení bezpečnosti). Zákazníci: obce, úřady, nemocnice, školy, příspěvkové organizace a státní firmy, hlavně nově povinné subjekty podle NIS2. Nezajímají mě fyzická ostraha, kamerové systémy, stavby ani velké dodávky hardwaru.",
    keywords:
      "kybernetická bezpečnost, NIS2, GAP analýza, SIEM, SOC, endpoint, antivirus, EDR, XDR, kyberbezpečnost, firewall, penetrační testy, zranitelnost, ISO 27001, kyber, NÚKIB, dvoufaktorové, vícefaktorové, autentizace, phishing",
    cpv: "48730000 48760000 72000000 79417000",
  },
  {
    name: "Zakázky na míru (živnost)",
    profile:
      "Jsem živnostník a vyvíjím software na míru pro zakázky malého rozsahu (do 2 mil. Kč bez DPH, ideálně 50 tis. – 1 mil. Kč): webové a mobilní aplikace (PWA), evidence a databáze (klienti, žádosti, smlouvy, majetek, vozidla, akce), jednoduché CRM a helpdesk, klientské a občanské portály s formuláři a elektronickými žádostmi, rezervační a objednávkové systémy, registrace na akce a kurzy, e-learning a testy, intranety, dashboardy a reporty z dat, mapové aplikace, weby obcí a organizací (i přístupnost WCAG), chatboty a AI asistenty nad dokumenty, napojení systémů přes API a převod dat. Dodávám rychle (týdny), s nízkou cenou a další podporou. Hodí se mi zakázky malého rozsahu, přímé výzvy a poptávky obcí, škol, příspěvkových organizací a menších úřadů. Nehodí se mi velké systémové integrace, atestované systémy (spisová služba, ekonomické systémy), dodávky hardwaru, nepřetržitý provoz 24/7 a zakázky s požadavkem na velký obrat, tým nebo firemní certifikace ISO.",
    keywords:
      "vývoj aplikace, aplikace na míru, software na míru, webová aplikace, mobilní aplikace, webové stránky, rezervační systém, objednávkový systém, evidenční systém, databáze, formulář, portál, intranet, dashboard, chatbot, digitalizace, CRM, helpdesk, e-learning, web, webu, internetové stránky, redakční systém, CMS, elektronizace",
    cpv: "72200000 72212000 72262000 72413000 72230000 48000000",
  },
  {
    name: "MM security",
    profile:
      "Nabízím penetrační testování – praktické ověření bezpečnosti simulovaným kybernetickým útokem: webové aplikace (informační weby, e-shopy, podnikové systémy ERP, CRM, CMS; autentizace a autorizace, ochrana dat, chyby v obchodní logice), mobilní aplikace pro iOS a Android (lokální úložiště, komunikace se serverem, správa relací), desktopové aplikace pro Windows, macOS a Linux, IT infrastrukturu externí i interní, on-premise i cloudovou (veřejně dostupné servery, síťové prvky, VPN, eskalace oprávnění, laterální pohyb v síti), API a webové služby (REST, SOAP) a bezpečnostní revizi zdrojového kódu lokálně provozovanými AI agenty (bez předání kódu do veřejného cloudu). Výstupem je závěrečná zpráva pro management i technické týmy, prioritizovaná doporučení, podpora při nápravě a opakovaný test (re-test). Hodí se mi zakázky na penetrační testy, testy a skenování zranitelností, bezpečnostní testování aplikací a infrastruktury, red teaming a bezpečnostní audit kódu – samostatně i jako část většího bezpečnostního projektu. Nezajímají mě dodávky hardwaru a softwaru, provoz SOC a SIEM, fyzická ostraha, kamerové systémy ani funkční a zátěžové testování bez bezpečnostního zaměření.",
    keywords:
      "penetrační testy, penetrační test, penetrační testování, pentest, test zranitelností, skenování zranitelností, zranitelnost, bezpečnostní testování, testování bezpečnosti aplikací, revize zdrojového kódu, audit zdrojového kódu, code review, red teaming, etický hacking, OWASP",
    cpv: "72800000 72810000 72820000",
  },
];

// Klíčová slova před rozšířením z 11. 11. 2026 (web, servicedesk, kyber, dvoufaktorové, elearning…). Uložená hledání
// a hlídání mají vlastní kopii slov; kdo je neupravoval (sedí přesně na starou podobu), dostane nová (upgradeProfile).
const OLD_KEYWORDS: Record<string, string> = {
  "CRM a zákaznické portály": "CRM, zákaznický portál, klientský portál, portál pro občany, objednávkový portál, helpdesk, evidence klientů, správa kontaktů, webová aplikace",
  "Vzdělávací portál": "e-learning, LMS, vzdělávací portál, školení zaměstnanců, vzdělávací systém",
  "Kybernetická bezpečnost": "kybernetická bezpečnost, NIS2, GAP analýza, SIEM, SOC, endpoint, antivirus, EDR, XDR, kyberbezpečnost, firewall, penetrační testy, zranitelnost, ISO 27001",
  "Zakázky na míru (živnost)": "vývoj aplikace, aplikace na míru, software na míru, webová aplikace, mobilní aplikace, webové stránky, rezervační systém, objednávkový systém, evidenční systém, databáze, formulář, portál, intranet, dashboard, chatbot, digitalizace, CRM, helpdesk, e-learning",
};

// více oblastí najednou: jeden společný popis pro AI, sjednocená klíčová slova a CPV
export const JOIN = " + ";
export const PRESET_SHORT: Record<string, string> = {
  "CRM a zákaznické portály": "CRM a portály",
  "Vzdělávací portál": "Vzdělávání",
  "Kybernetická bezpečnost": "Kyberbezpečnost",
  "Zakázky na míru (živnost)": "Na míru",
  "MM security": "MM security",
};

// Štítek na zakázce: do kterých oblastí patří. Rozhodují klíčová slova oblasti v názvu; když v názvu žádné není,
// zkusí se popis a nakonec oblast, kterou u zakázky uvedla AI. Prázdný výsledek = zakázku našlo jen obecné IT heslo nebo CPV.
const AREA_HIT = PRESETS.map((p) => {
  const words = p.keywords.split(",").map((s) => s.trim());
  const base = matcher(words, false);
  const also = expand(words).filter((s) => !words.includes(s)).map((s) => " " + bare(s) + " ");
  return { name: p.name, hit(text: string) {
    if (base(text)) return true;
    const value = " " + bare(text) + " ";
    return also.some((phrase) => value.includes(phrase));
  }};
});
export function areasOf(t: { title: string; description?: string; product?: string }, allowed?: string[] | null): string[] {
  const list = AREA_HIT.filter((a) => !allowed || allowed.includes(a.name));
  const by = (text: string) => list.filter((a) => a.hit(text)).map((a) => a.name);
  const title = by(t.title);
  if (title.length) return title;
  const desc = t.description ? by(t.description) : [];
  if (desc.length) return desc;
  return list.filter((a) => t.product?.includes(a.name)).map((a) => a.name);
}
/** AI u víc oblastí píše do „product“ název oblasti – ten už ukazuje štítek oblasti, podruhé ho nezobrazujeme. */
export const productIsArea = (product: string) => PRESETS.some((p) => product.includes(p.name) || product === PRESET_SHORT[p.name]);
export const selectedPresets = (name: string) => name.split(JOIN).filter((n) => PRESETS.some((p) => p.name === n));
export function combine(names: string[], old = false) {
  const list = PRESETS.filter((p) => names.includes(p.name)).map((p) => (old ? { ...p, keywords: OLD_KEYWORDS[p.name] ?? p.keywords } : p));
  if (list.length === 1) return { ...list[0] };
  const uniq = (parts: string[], sep: RegExp) => [...new Set(parts.flatMap((x) => x.split(sep)).map((x) => x.trim()).filter(Boolean))];
  return {
    name: list.map((p) => p.name).join(JOIN),
    profile:
      "Nabízím několik oblastí. Hodnoť každou zakázku podle té, která na ni sedí nejlépe, a v poli product ji uveď.\n\n" +
      list.map((p) => `${p.name}: ${p.profile}`).join("\n\n"),
    keywords: uniq(list.map((p) => p.keywords), /,/).join(", "),
    cpv: uniq(list.map((p) => p.cpv), /[\s,;]+/).join(" "),
  };
}

/** Uložené hledání / hlídání se starými klíčovými slovy oblasti dostane nová; ručně upravená slova se nemění. */
export function upgradeProfile<T extends Profile>(p: T): T {
  const names = selectedPresets(p.name ?? "");
  if (!names.length) return p;
  const before = combine(names, true);
  if (p.keywords !== before.keywords) return p;
  return { ...p, keywords: combine(names).keywords };
}
