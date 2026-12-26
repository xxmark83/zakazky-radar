import { z } from "zod";
import { feed } from "../feeds";
import { matcher } from "../match";
import { iso } from "../renewals";
import type { Tender } from "../types";

const field = z.string().trim().min(1).max(1000);
const schema = z.object({
  updated: z.string().min(10),
  rows: z.array(
    z.object({
      id: field,
      title: field,
      buyer: field,
      country: z.enum(["CZ", "SK"]),
      published: z.iso.date(),
      url: z.url({ protocol: /^https?$/ }),
      description: z.string().max(3500).default(""),
      cpv: z.array(z.string().regex(/^\d{8}$/)).default([]),
      value: z.number().positive().nullable().default(null),
      currency: z.enum(["CZK", "EUR"]).nullable().default(null),
      expected: z.iso.date().optional(),
    }),
  ),
});

export function plans(raw: string, keywords: string[], cpv: string[], sk: boolean, since: string, now = iso()): Tender[] {
  const data = schema.parse(JSON.parse(raw));
  const hit = matcher(keywords, false);
  return data.rows
    .filter(
      (r) =>
        (sk || r.country === "CZ") &&
        r.published >= since &&
        r.published <= now &&
        (!r.expected || r.expected >= now) &&
        (hit(r.title + " " + r.description) ||
          cpv.some((c) => {
            const prefix = c.replace(/0+$/, "");
            return prefix.length >= 2 && r.cpv.some((x) => x.startsWith(prefix));
          })),
    )
    .map(({ expected, ...r }) => ({
      ...r,
      id: "plan-" + r.country + "-" + r.id,
      kind: "upcoming",
      source: "Plány",
      deadline: null,
      description: (expected ? "Předpokládané vyhlášení " + expected + ". " : "") + r.description,
    }));
}
export async function fetchPlans(keywords: string[], cpv: string[], sk: boolean, days: number) {
  try {
    const data = await feed("signals");
    return plans(data.raw, keywords, cpv, sk, iso(new Date(Date.now() - days * 86400000)));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw Error("Nelze načíst plány nákupů");
  }
}
