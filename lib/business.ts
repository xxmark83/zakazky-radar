import { watchSchema } from "./renewal-search";
import { z } from "zod";
import { iso } from "./renewals";
import { bare } from "./match";

const short = z.string().trim().min(1).max(500);
const day = z.iso.date();
const line = z.object({ sku: short, qty: z.number().int().positive().max(1e7), cost: z.number().positive().max(1e10) });
export const quoteSchema = z.object({
  lines: z.array(line).min(1).max(500),
  currency: z.enum(["CZK", "EUR"]),
  rate: z.number().positive().max(1000),
  imported: z.boolean().optional(),
  rateDate: day.optional(),
  listValid: day.optional(),
  work: z.number().min(0).max(1e10),
  margin: z.number().min(0).max(99),
  minimum: z.number().min(0).max(99),
  valid: day,
});
export type Quote = z.infer<typeof quoteSchema>;
export function price(q: Quote, now = iso()) {
  if (
    !quoteSchema.safeParse(q).success ||
    q.margin < q.minimum ||
    q.valid < now ||
    (q.imported && !q.listValid) ||
    (q.listValid && q.valid > q.listValid) ||
    (q.currency === "EUR" && (!q.rateDate || q.rateDate > now)) ||
    (q.currency === "CZK" && q.rate !== 1)
  )
    return null;
  const cost = Math.round((q.work + q.lines.reduce((a, l) => a + l.qty * l.cost * q.rate, 0)) * 100) / 100;
  // Dělení v celých haléřích a miliontinách procenta zabrání přidání haléře kvůli IEEE 754.
  const cents = Math.round(cost * 100);
  if (!Number.isSafeInteger(cents)) return null;
  const denominator = 100000000n - BigInt(Math.round(q.margin * 1000000));
  const total = Number((BigInt(cents) * 100000000n + denominator - 1n) / denominator) / 100;
  if (!cost || !Number.isSafeInteger(Math.round(total * 100))) return null;
  return { cost, total, profit: Math.round((total - cost) * 100) / 100 };
}
export const stages = ["Prověřit", "GO", "S partnerem", "NO-GO", "Podáno", "Vyhráno", "Prohráno"] as const;
export const dealSchema = z.object({
  id: short,
  title: z.string().trim().min(1).max(1600),
  buyer: short,
  ico: z.string().max(20),
  country: z.enum(["CZ", "SK"]),
  url: z.union([z.url({ protocol: /^https?$/ }).max(2000), z.literal("")]),
  deadline: day.or(z.literal("")),
  kind: z.enum(["Obnova", "Zakázka", "Signál"]),
  person: z.string().max(100),
  stage: z.enum(stages),
  todo: z.string().max(1200),
  due: day.or(z.literal("")),
  quote: quoteSchema.optional(),
  approved: z.string().max(120).optional(),
  verified: z.boolean().default(false),
  requirements: z.string().max(8000).optional(),
  verifiedBy: short.optional(),
  verifiedAt: day.optional(),
  original: z.string().max(800).optional(),
  product: z.string().max(500).optional(),
  support: day.or(z.literal("")).optional(),
  option: day.or(z.literal("")).optional(),
  notice: day.or(z.literal("")).optional(),
  evidence: z.string().max(1000).default(""),
  reason: z.string().max(300).default(""),
});
export type Deal = z.infer<typeof dealSchema>;
const proofSchema = z.object({
  id: short,
  name: short,
  valid: day.or(z.literal("")),
  question: short,
  answer: z.string().max(4000),
  source: short,
  confirmed: z.boolean(),
  approver: short.optional(),
});
export type Proof = z.infer<typeof proofSchema>;
export const boardSchema = z.object({
  watches: z.array(watchSchema).max(100).optional(),
  deals: z.array(dealSchema).max(500),
  proofs: z.array(proofSchema).max(300),
});
export type Board = z.infer<typeof boardSchema>;
export const blank: Board = { deals: [], proofs: [] };
export type Role = "admin" | "sales" | "review" | "read";
export type Context = {
  user: string;
  role: Role;
  org: string;
  members: string[];
  storage: "postgres" | "redis" | "browser";
  ray: boolean;
  plan: string;
  vault: boolean;
  billing: boolean;
  canMail?: boolean;
  minimumMargin?: number;
  subscription?: "inactive" | "active" | "unavailable";
};
export type Snapshot = { version: number; board: Board; log: string[] };
export function answers(questions: string, proofs: Proof[], now = iso()) {
  return questions
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((question) => {
      // Pouze schválené, doslovné otázky. U dvou platných odpovědí rozhoduje člověk.
      const normalize = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
      const found = proofs.filter(
        (p) =>
          p.confirmed && p.answer.trim() && (!p.valid || p.valid >= now) && normalize(p.question) === normalize(question),
      );
      return { question, proof: found.length === 1 ? found[0] : undefined };
    });
}
export function approveChanges(old: Board, b: Board, ctx: Context) {
  if (ctx.role === "read") throw Error("Jen pro čtení");
  if (
    new Set(b.deals.map((d) => d.id)).size !== b.deals.length ||
    new Set(b.proofs.map((d) => d.id)).size !== b.proofs.length
  )
    throw Error("Duplicitní ID");
  const others = (b: Board) => JSON.stringify(b.watches?.filter((w) => w.owner !== ctx.user) ?? []);
  if (others(old) !== others(b)) throw Error("Cizí hlídání");
  const watches = b.watches ?? [];
  if (new Set(watches.map((w) => w.id)).size !== watches.length || watches.filter((w) => w.owner === ctx.user).length > 20)
    throw Error("Neplatný počet hlídání");
  for (const w of watches.filter((w) => w.owner === ctx.user))
    if (w.mail && !ctx.canMail && !old.watches?.some((o) => o.id === w.id && o.mail)) throw Error("E-mail není nastaven");
  const reviewer = ctx.role === "admin" || ctx.role === "review";
  for (const d of b.deals) {
    if (d.person && !ctx.members.includes(d.person)) throw Error("Neznámý člen");
    const prev = old.deals.find((t) => t.id === d.id);
    if (d.verified) {
      if (d.kind === "Obnova" && (!d.deadline || !d.evidence.trim())) throw Error("Chybí termín nebo důkaz");
      const same =
        prev?.verified &&
        JSON.stringify({ ...d, verifiedAt: undefined, verifiedBy: undefined, quote: undefined, approved: undefined }) ===
          JSON.stringify({ ...prev, verifiedAt: undefined, verifiedBy: undefined, quote: undefined, approved: undefined });
      d.verifiedBy = same ? prev.verifiedBy : ctx.user;
      d.verifiedAt = same ? prev.verifiedAt : iso();
    } else {
      delete d.verifiedBy;
      delete d.verifiedAt;
    }
    const changed =
      !prev ||
      JSON.stringify([prev.quote, prev.title, prev.buyer, prev.country, prev.ico, prev.url]) !==
        JSON.stringify([d.quote, d.title, d.buyer, d.country, d.ico, d.url]);
    if (d.quote && (changed || d.approved !== prev?.approved) && d.quote.margin < (ctx.minimumMargin ?? 0))
      throw Error("Nedodržena minimální marže týmu");
    if (d.approved && (!prev?.approved || changed || prev.approved !== d.approved)) {
      if (!reviewer || !d.quote || !price(d.quote)) throw Error("Nelze schválit");
      d.approved = ctx.user;
    }
  }
  for (const p of b.proofs) {
    if (!p.confirmed) {
      delete p.approver;
      continue;
    }
    const prev = old.proofs.find((v) => v.id === p.id);
    if (prev && JSON.stringify(prev) === JSON.stringify(p)) continue;
    if (!reviewer || !p.answer.trim()) throw Error("Nelze schválit doklad");
    p.approver = ctx.user;
  }
  return b;
}
export function matchEvidence(requirement: string, text: string) {
  const words = bare(requirement)
    .split(" ")
    .filter((t) => t.length >= 3 && !["pro", "nebo", "dle"].includes(t));
  let page = "";
  const result: { page: string; text: string }[] = [];
  for (const part of text.split(/\n|(?<!str\.)(?<=[.!?])\s+/)) {
    const header = part.match(/^\[(?:str\.|List) \d+\]/);
    if (header) page = header[0];
    const hay = bare(part);
    if (words.length && words.every((w) => hay.includes(w)))
      result.push({
        page: [page, ...(part.match(/\[[A-Z]+\d+\]/g) ?? [])].filter(Boolean).join(" "),
        text: part.replace(/\[[A-Z]+\d+\]\s*/g, "").slice(0, 600),
      });
    if (result.length >= 10) break;
  }
  return result;
}

export function publicSnapshot(ctx: Context, snapshot: Snapshot): Snapshot {
  const watches = snapshot.board.watches?.filter((w) => w.owner === ctx.user);
  if (ctx.role !== "read") return { ...snapshot, board: { ...snapshot.board, watches } };
  return {
    ...snapshot,
    board: {
      watches,
      deals: snapshot.board.deals.map(({ quote, approved, ...deal }) => deal),
      proofs: snapshot.board.proofs.filter((p) => p.confirmed),
    },
  };
}
