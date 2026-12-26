import { z } from "zod";
import { expand, queryMatch, matches } from "./discovery";
import { daysTo, iso, type Renewal } from "./renewals";

export const radarFilters = z.object({
  q: z.string().trim().max(180),
  country: z.enum(["", "CZ", "SK"]),
  days: z.enum(["90", "180", "365", "0", "year", "conflict"]),
  synonyms: z.boolean(),
});
export const watchSchema = radarFilters.extend({ owner: z.string().min(1).max(100), id: z.uuid(), mail: z.boolean() });
export type Filters = z.infer<typeof radarFilters>;
export type Watch = z.infer<typeof watchSchema>;
export const windows = ["90", "180", "365", "0", "year", "conflict"] as const;
export type Counts = Record<Filters["days"], number>;
export function searchRadar(rows: Renewal[], filter: Filters, now = iso()) {
  const queries = filter.q
    .split(/\s*\|\s*/)
    .filter(Boolean)
    .slice(0, 12)
    .map((q) => {
      const terms = q.match(/-?"[^"]+"|\S+/g) ?? [];
      return terms.map((term) => {
        if (!filter.synonyms || term.startsWith('"') || term.startsWith("-"))
          return (text: string) => queryMatch(text, term);
        const alternatives = expand([term]).slice(1);
        return (text: string) => queryMatch(text, term) || alternatives.some((word) => matches(text, word));
      });
    });
  const items = rows.filter((r) => {
    if (filter.country && filter.country !== r.country) return false;
    const text = [r.title, r.buyer, r.supplier, r.ico, r.product, r.evidence].join(" ");
    return !queries.length || queries.some((terms) => terms.every((m) => m(text)));
  });
  const inWindow = (r: Renewal, days: Filters["days"]) => {
    if (days === "year") return !!r.year;
    if (days === "conflict") return !!r.conflicts?.length;
    if (!r.end) return false;
    const left = daysTo(r.end, now);
    return left >= 0 && (days === "0" || left <= Number(days));
  };
  const counts = Object.fromEntries(windows.map((d) => [d, items.filter((r) => inWindow(r, d)).length])) as Counts;
  return { matched: items.filter((r) => inWindow(r, filter.days)), counts };
}
