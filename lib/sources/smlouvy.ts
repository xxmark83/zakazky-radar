import { localOrCached } from "../feeds";

import type { Award } from "../types";

// IT smlouvy z Registru smluv (i bez soutěže, nad 50 tis. Kč). Soubor plní scripts/smlouvy.mjs.
type Row = Award & { buyerIco: string | null; winnerIco: string[]; version: number; files?:string[] };

let cache: { raw: string; data: { updated: string; historyFrom?:string; contracts: Row[] } } | null = null;
export function contractData() {
  try {
    const raw = localOrCached("smlouvy-it");
    if (!cache || cache.raw !== raw) cache = { raw, data: JSON.parse(raw) };
    return cache.data;
  } catch {
    return null;
  }
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// krátké zkratky (SOC, EDR, NIS2) jen jako celé slovo, jinak by „soc“ našlo i „sociální“
const hit = (title: string, w: string) => ` ${norm(title)} `.includes(w.length <= 4 ? ` ${w} ` : w);
const toAward = ({ buyerIco, winnerIco, version,files, ...a }: Row): Award => ({ ...a, cpv: [], source: "Smlouvy" });

export function smlouvyInfo() {
  const d = contractData();
  return d ? { updated: d.updated, count: d.contracts.length } : null;
}

/** Smlouvy podle slov v předmětu (registr nemá CPV). */
export function smlouvyAwards(opts: { keywords: string[]; days: number }): Award[] {
  const d = contractData();
  const words = opts.keywords.map(norm).filter((w) => w.length >= 3);
  if (!d || !words.length) return [];
  const since = new Date(Date.now() - opts.days * 86400_000).toISOString().slice(0, 10);
  return d.contracts
    .filter((c) => (!c.published || c.published >= since) && words.some((w) => hit(c.title, w)))
    .map(toAward);
}

export function smlouvyByWinner(name: string, days = 1825): Award[] {
  const d = contractData();
  if (!d) return [];
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const want = norm(name.replace(/,?\s*(spol\.\s*s\s*r\.\s*o\.|s\.\s*r\.\s*o\.|a\.\s*s\.|v\.\s*o\.\s*s\.|k\.\s*s\.|z\.\s*s\.|s\.\s*p\.|se)\s*$/i, ""));
  if (want.length < 3) return [];
  return d.contracts.filter((c) => (!c.published || c.published >= since) && c.winners.some((w) => norm(w).includes(want))).map(toAward);
}

/** Zakázky jednoho zadavatele podle IČO nebo přesného názvu (historie zadavatele v detailu zakázky). */
export function smlouvyByBuyer(ico: string | null, name: string, days = 1825) {
  const d = contractData();
  if (!d) return [];
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  const want = norm(name);
  return d.contracts
    .filter((c) => (!c.published || c.published >= since) && (ico ? c.buyerIco === ico : norm(c.buyer) === want))
    .map(toAward);
}

/** IČO zadavatele podle názvu z našich dat (bez dotazu na ARES). */
export function smlouvyBuyerIco(name: string): string | null {
  const want = norm(name);
  return contractData()?.contracts.find((c) => c.buyerIco && norm(c.buyer) === want)?.buyerIco ?? null;
}

/** Smlouvy jednoho subjektu podle IČO – jako objednatel i jako dodavatel (sledování smluv bez Hlídače státu). */
export function smlouvyBySubject(ico: string, days: number) {
  const d = contractData();
  if (!d) return [];
  const since = new Date(Date.now() - days * 86400_000).toISOString().slice(0, 10);
  // datum podpisu bývá v registru i s překlepem (rok 2323) – budoucnost nebereme
  const until = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
  return d.contracts.filter(
    (c) => (c.buyerIco === ico || c.winnerIco.includes(ico)) && c.published !== null && c.published >= since && c.published <= until,
  );
}
