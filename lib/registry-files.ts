import { bare } from "./match";

export type Link = { id: string; version?: number; url: string; file: string };
type Entry = { id: string; version: number; files?: string[]; title: string; buyerIco?: string | null };
export function registryFiles(contracts: Entry[], terms: string[]) {
  const wanted = terms.map(bare).filter(Boolean);
  const result: Link[] = [];
  for (const c of contracts) {
    if (!c.files || !/^rs-\d+$/.test(c.id) || !(c.version > 0)) continue;
    const hay = " " + bare(c.title) + " ";
    if (!wanted.some((v) => c.buyerIco === v || (v.length <= 4 ? hay.includes(" " + v + " ") : hay.includes(v)))) continue;
    for (const url of new Set(c.files)) {
      if (!/^https:\/\/smlouvy\.gov\.cz\/smlouva\/soubor\/\d+\/[^/?#\\]+?\.(?:pdf|docx|xlsx)$/i.test(url)) continue;
      try {
        const u = new URL(url);
        if (u.origin !== "https://smlouvy.gov.cz" || !u.pathname.startsWith("/smlouva/soubor/")) continue;
        result.push({
          id: c.id,
          version: c.version,
          url,
          file: decodeURIComponent(u.pathname.split("/").at(-1)!).slice(0, 200),
        });
      } catch {}
    }
  }
  return result;
}
