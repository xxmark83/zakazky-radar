import { bare } from "./match";

export type Expiry = { end: string; confidence: "v textu" | "výpočet" | "ověřit"; evidence: string };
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
  return JSON.stringify([r.end, r.version, r.related, r.evidence.slice(0, 200), r.amount, r.quantity]);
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
    return /(?:\bdo|končí|konec|expirace|platnost do)\s*:?\s*$/i.test(prior) || (i > 0 && /^\s*[-–—]\s*$/.test(prior));
  });
  const uncertain = /(?:opce|opcia|možnost prodloužení|automatick|výpově|výpove|nejdéle|nejpozději)/i.test(text);
  if (candidates.length) {
    const t = candidates.at(-1)!;
    if (!dt(t)) return null;
    return {
      end: dt(t),
      confidence: uncertain || candidates.length > 1 ? "ověřit" : "v textu",
      evidence: text.slice(Math.max(0, t.index! - 65), t.index! + t[0].length + 25),
    };
  }
  // Bez konkrétního začátku nepoužívat jako náhradu podpis ani zveřejnění.
  const length = text.match(/\b(?:na|po dobu)\s+(\d{1,3})\s*(měsíc|mesiac|rok|let)/i);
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
  const count = title.match(/\b(\d{1,3}(?:[ \u00a0]\d{3})+|\d+)\s*(?:ks\b|kus[ůy]|licenc[íei]|uživatel|používateľ|stanic)/i);
  return { product, quantity: count ? Number(count[1].replace(/\s/g, "")) : undefined };
}
export function relatedKey(r: Pick<Renewal, "ico" | "product" | "country">) {
  return r.ico && r.product ? r.country + "-" + r.ico + "-" + bare(r.product) : "";
}
