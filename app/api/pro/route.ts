import { z } from "zod";
import { boardSchema, publicSnapshot } from "@/lib/business";
import { context, getSnapshot, update, rayConfig } from "@/lib/team";
import { syncLead } from "@/lib/raynet";
import { visibleRenewals } from "@/lib/radar";
import { radarFilters, searchRadar } from "@/lib/renewal-search";
import { iso } from "@/lib/renewals";

const fail = (error: string, status = 400) => Response.json({ error }, { status });
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const ctx = await context();
    if (p.has("radar")) {
      if (ctx.subscription && ctx.subscription !== "active")
        return fail("Pro obnovení přístupu ověř předplatné v Přehledu.", 403);
      const f = radarFilters.safeParse({
        q: p.get("q") ?? "",
        country: p.get("country") ?? "",
        days: p.get("days") ?? "0",
        synonyms: p.get("synonyms") === "1",
      });
      if (!f.success) return fail("Zkontroluj hledaný výraz a období.");
      const { rows, sk, cz, from } = await visibleRenewals();
      const { matched, counts } = searchRadar(rows, f.data);
      const start = Math.max(0, Number(p.get("start")) || 0);
      const limit = p.get("export") === "1" ? 1000 : 40;
      return Response.json(
        { rows: matched.slice(start, start + limit), count: matched.length, counts, sk, cz, from, now: iso() },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    return Response.json(
      { ctx, snapshot: publicSnapshot(ctx, await getSnapshot(ctx)) },
      { headers: { "Cache-Control": "no-store" } },
    );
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
    const ctx = await context(true);
    if (ctx.role === "read") return fail("Jen pro čtení", 403);
    const b = body.data;
    if (b.action === "save") {
      const snapshot = await update(ctx, b.version, b.board);
      return snapshot
        ? Response.json({ snapshot: publicSnapshot(ctx, snapshot) })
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
