import { bare } from "./match";

export type Expiry = { end: string; conflicts?: string[]; confidence: "v textu" | "výpočet" | "ověřit"; evidence: string };
export type Renewal = Expiry & {
  id: string;
  country: "CZ" | "SK";
  title: string;
  buyer: string;
  ico: string;
  supplier: string;
  url: string;
  amount: number | null;
  currency: string;
  product: string;
  quantity?: number;
  published: string | null;
  related: number;
  version?: number;
  year?: number;
  attachment?: string;
};
export function sourceKey(r: Renewal) {
  return JSON.stringify([
    r.end,
    r.version,
    r.related,
    r.evidence.slice(0, 200),
    r.amount,
    r.quantity,
    ...(r.conflicts ?? []),
  ]);
}
export const iso = (d = new Date()) => d.toISOString().slice(0, 10);
export const daysTo = (end: string, now = iso()) => Math.round((Date.parse(end) - Date.parse(now)) / 86400000);
export function reminder(end: string, now = iso()) {
  const days = daysTo(end, now);
  return days >= 0 ? [90, 180, 365].find((n) => days <= n) : undefined;
}
const date = (y: number, m: number, d: number) => {
  const day = iso(new Date(Date.UTC(y, m - 1, d)));
  return day === y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0") ? day : "";
};
export function expiry(title: string): Expiry | null {
  const text = title.replace(/\s+/g, " ");
  const tokens = [...text.matchAll(/\b(?:(\d{1,2})\.\s*(\d{1,2})\.\s*(20\d\d)|(20\d\d)-(\d\d)-(\d\d))\b/g)];
  const dt = (m: RegExpMatchArray) => date(+(m[3] || m[4]), +(m[2] || m[5]), +(m[1] || m[6]));
  const candidates = tokens.filter((t, i) => {
    const prior = text.slice(i ? tokens[i - 1].index! + tokens[i - 1][0].length : 0, t.index);
    if (
      /(?:splatnost|splatnosť|podání nabídek|predkladanie ponúk|doručení|uhradit|fakturace|nabídky|ponuky|odevzdání)\s*(?:je\s+)?do\s*$/i.test(
        prior,
      )
    )
      return false;
    return /(?:\bdo|končí|konec|expirace|platnost do)\s*:?\s*$/i.test(prior) || (i > 0 && /^\s*[-–—]\s*$/.test(prior));
  });
  const uncertain = /(?:opce|opcia|možnost prodloužení|automatick|výpově|výpove|nejdéle|nejpozději)/i.test(text);
  if (candidates.length) {
    const t = candidates.at(-1)!;
    if (!dt(t)) return null;
    const unique = [...new Set(candidates.map(dt).filter(Boolean))];
    return {
      end: dt(t),
      ...(unique.length > 1 ? { conflicts: unique } : {}),
      confidence: uncertain || candidates.length > 1 ? "ověřit" : "v textu",
      evidence: text.slice(Math.max(0, t.index! - 65), t.index! + t[0].length + 25),
    };
  }
  // Bez konkrétního začátku nepoužívat jako náhradu podpis ani zveřejnění.
  const length = text.match(/\b(?:na|po dobu)\s+(\d{1,3})\s*(měsíc|mesiac|rok|let|léta)/i);
  if (tokens.length === 1 && length && /\bod\s*$/i.test(text.slice(0, tokens[0].index)) && dt(tokens[0])) {
    const months = Number(length[1]) * (/^m/i.test(length[2]) ? 1 : 12);
    if (!months || months > 120) return null;
    const start = new Date(dt(tokens[0]));
    const target = new Date(start);
    target.setUTCDate(1);
    target.setUTCMonth(start.getUTCMonth() + months);
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(start.getUTCDate(), last));
    return {
      end: iso(target),
      confidence: uncertain ? "ověřit" : "výpočet",
      evidence: dt(tokens[0]) + " + " + months + " měsíců (ověř poslední den)",
    };
  }
  return null;
}
// Rok uvedený v názvu je pouze vodítko. Neodvozujeme z něj den plnění.
export function yearHint(title: string, now = iso()) {
  const current = Number(now.slice(0, 4));
  if (!/licen|podpor|maintenance|pronájem|předplatn|obnov|antivir/i.test(title)) return;
  const years = Array.from(title.matchAll(/\b20\d\d\b/g), (m) => Number(m[0])).filter(
    (n) => n > current && n <= current + 5,
  );
  const year = years.at(-1);
  if (year && !expiry(title))
    return {
      year,
      end: "",
      confidence: "ověřit" as const,
      evidence: "V předmětu je rok " + year + ". Ověř začátek i konec ve smlouvě.",
    };
}
export function identify(title: string) {
  const product =
    title.match(
      /\b(?:eset|fortigate|fortinet|bitdefender|kaspersky|sophos|crowdstrike|sentinelone|withsecure|trellix|virusfree|microsoft 365|office 365|microsoft|cisco|vmware|adobe|oracle|moodle|salesforce|sap|windows server|red hat|veeam|autodesk|citrix|atlassian|jira|zabbix|netapp|broadcom|juniper|checkpoint|palo alto|m365|esri|arcgis)\b/i,
    )?.[0] ??
    (/antivir/i.test(title) ? "Antivirus" : (title.match(/\b(?:firewall|crm|lms|software|saas|cloud)\b/i)?.[0] ?? ""));
  // Datum ani identifikátor objednávky není počet licencí. U více položek nelze určit, ke které výrobce patří.
  const quantities = new Set<number>();
  const units =
    /\b(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)\s*(ks\b|kus[ůy]|licenc(?:ie|ií|[íei])|uživatel|používateľ|stanic|účt[ůo])/gi;
  for (const match of title.matchAll(units)) {
    const prefix = title.slice(Math.max(0, match.index - 28), match.index);
    const value = Number(match[1].replace(/\s/g, ""));
    if (
      value < 1 ||
      value > 1_000_000 ||
      /(?:\d[.,/]\s*|(?:č\.|objednávka|objednávky|objednávky č\.|microsoft|office)\s*:?\s*)$/i.test(prefix)
    )
      continue;
    if (/^20\d\d$/.test(match[1]) && !/^(?:ks|kus)/i.test(match[2])) continue;
    quantities.add(value);
  }
  return { product, quantity: quantities.size === 1 ? [...quantities][0] : undefined };
}
export function relatedKey(r: Pick<Renewal, "ico" | "product" | "country">) {
  return r.ico && r.product ? r.country + "-" + r.ico + "-" + bare(r.product) : "";
}

export function validDay(day: unknown): day is string {
  return (
    typeof day === "string" &&
    /^20\d\d-\d\d-\d\d$/.test(day) &&
    Number.isFinite(Date.parse(day)) &&
    iso(new Date(day)) === day
  );
}
// Samotná licence může znamenat také práva k filmu, publikaci nebo uměleckému dílu.
export function isIt(title: string) {
  const t = bare(title);
  if (
    /\b(?:it|ict|erp|dms|hw|sw|nis2|edr|xdr|vpn|ssl|crm|lms|saas|sql|soc|siem|antivirus|antivir|office|windows|firewall|endpoint|datacenter|m365|o365|datacentrum|scorm|helpdesk|zabbix)\b|softw[ae]|softv[ae]|informacn(?:iho|eho|y|i|emu|om) system|kyber|cloud|databaz|virtualiz|e learning|elearning|zalohovani|zalohovanie|bezpecnostn.{0,12} (?:audit|monitoring)|antivirov|pocitacov|serverov|systemu [a-z]+soft/.test(
      t,
    )
  )
    return true;
  if (
    /umelecke|autorsk|vysielan|vysilan|program[m]?e licence|format rights|audioviz|moderator|hudobn|film|preklad|vydani knih/.test(
      t,
    )
  )
    return false;
  return Boolean(identify(title).product);
}

// V příloze posuzujeme jen okolí termínu. Údaje z objednávky a dodatku se mohou lišit.
export function datedEvidence(text: string) {
  const snippets = new Set<string>();
  const normalized = text.replace(/\s+/g, " ");
  for (const date of normalized.matchAll(/\b(?:\d{1,2}\.\s*\d{1,2}\.\s*20\d\d|20\d\d-\d\d-\d\d)\b/g)) {
    const part = normalized.slice(Math.max(0, date.index! - 145), date.index! + date[0].length);
    const context = part.split(/[;!?]|\.\s+(?=[A-ZĎČŠŽŘÁÉ])/).at(-1) ?? part;
    const anchor = context.search(
      /licen|podpor|maintenance|platnost|platnosť|trván|trvan|obdob|plněn|plnen|účinno|předplat|predplat|servis|expir|subscription|končí/i,
    );
    if (anchor < 0) continue;
    if (
      /platnos[tť] (?:této |tejto )?objednáv|splatnos|úhrad|faktur|nabíd|ponuk|zveřejn|zverejn|doruč|soutěž|súťaž|podpis|uzavřen|uzavret|nejpozději dodat|termín dodání/i.test(
        context,
      )
    )
      continue;
    const hit = expiry(context.slice(anchor));
    if (hit && context.endsWith(date[0]) && hit.end === expiry("do " + date[0])?.end) snippets.add(context.slice(anchor));
    if (snippets.size >= 16) break;
  }
  return [...snippets];
}
export function contractSignal(title: string, pages: { text: string; name: string; page: number; url: string }[]) {
  const base = expiry(title);
  const hits = pages.flatMap((p) => datedEvidence(p.text).map((text) => ({ p, exp: expiry(text)! })));
  const ends = [...new Set([...(base?.conflicts ?? (base ? [base.end] : [])), ...hits.map((h) => h.exp.end)])];
  const first = hits[0];
  if (ends.length > 1) {
    return {
      end: "",
      confidence: "ověřit" as const,
      conflicts: ends.slice(0, 10),
      evidence:
        "Různé termíny · " +
        ends.slice(0, 10).join(", ") +
        (first ? " · " + first.p.name.slice(0, 140) + " str. " + first.p.page : " · předmět smlouvy"),
      attachment: first?.p.url,
    };
  }
  if (first)
    return {
      ...first.exp,
      confidence: "ověřit" as const,
      attachment: first.p.url,
      evidence: first.p.name.slice(0, 140) + " · str. " + first.p.page + " · " + first.exp.evidence,
    };
  return base ?? yearHint(title);
}
