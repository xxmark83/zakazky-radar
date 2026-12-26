import { z } from "zod";
import { boardSchema } from "@/lib/business";
import { context, getSnapshot, update, rayConfig } from "@/lib/team";
import { syncLead } from "@/lib/raynet";
import { lookup, visibleRenewals } from "@/lib/radar";
import { iso, daysTo } from "@/lib/renewals";

const fail = (error: string, status = 400) => Response.json({ error }, { status });
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    if (p.has("radar")) {
      const { rows, sk } = await visibleRenewals();
      const matched = lookup(rows, p.get("q")?.slice(0, 180) ?? "").filter(
        (r) =>
          (!p.get("country") || p.get("country") === r.country) &&
          (p.get("days") === "year"
            ? !!r.year
            : !!r.end && (!Number(p.get("days")) || daysTo(r.end) <= Number(p.get("days")))),
      );
      const start = Math.max(0, Number(p.get("start")) || 0);
      return Response.json({ rows: matched.slice(start, start + 40), count: matched.length, sk, now: iso() });
    }
    const ctx = await context();
    return Response.json({ ctx, snapshot: await getSnapshot(ctx) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail("Zkontroluj konfiguraci týmu, zdroj dat a databázi.", 503);
  }
}
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), version: z.number().int().min(0), board: boardSchema }),
  z.object({ action: z.literal("ray"), id: z.string(), version: z.number().int().min(1) }),
]);
export async function POST(req: Request) {
  if (!req.headers.get("content-type")?.startsWith("application/json") || req.headers.get("sec-fetch-site") === "cross-site")
    return fail("Nepovolený požadavek", 403);
  const body = input.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail("Zkontroluj povinná pole, odkaz a datum.");
  try {
    const ctx = await context();
    if (ctx.role === "read") return fail("Jen pro čtení", 403);
    const b = body.data;
    if (b.action === "save") {
      const snapshot = await update(ctx, b.version, b.board);
      return snapshot
        ? Response.json({ snapshot })
        : fail("Kolega změnil data. Načti aktuální verzi a zopakuj úpravu.", 409);
    }
    const cfg = ctx.ray && rayConfig(ctx.org);
    if (!cfg) return fail("Raynet není nastaven.");
    const snap = await getSnapshot(ctx);
    const deal = snap.board.deals.find((d) => d.id === b.id);
    if (!deal || snap.version !== b.version || !deal.verified || deal.stage === "NO-GO")
      return fail("Nejprve ověř a ulož případ.");
    const error = await syncLead(ctx.org, cfg, deal);
    if (error) return fail(error, 409);
    return Response.json({ ok: true });
  } catch {
    return fail("Uložení nebo přenos se nepodařilo potvrdit. Zkontroluj oprávnění a cílový systém.", 400);
  }
}
