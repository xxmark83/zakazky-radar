import { searchRadar } from "./renewal-search";
import { currentUser } from "./users";
import { getSnapshot, context, reserve, reserveBatch, release } from "./team";
import { sha256Hex } from "./crypto";
import { sendRenewals } from "./email";
import { visibleRenewals } from "./radar";
import { reminder, sourceKey } from "./renewals";
import type { Deal } from "./business";

export function dueRenewals(deals: Deal[], user: string, now?: string) {
  return deals.filter(
    (d) =>
      d.verified &&
      d.person === user &&
      d.kind === "Obnova" &&
      !["NO-GO", "Prohráno", "Vyhráno", "Podáno"].includes(d.stage) &&
      reminder(d.deadline, now),
  );
}
export async function alertRenewals() {
  if (!process.env.RESEND_API_KEY || !(await currentUser()).email) return 0;
  const ctx = await context(true);
  if ((ctx.subscription && ctx.subscription !== "active") || ctx.storage === "browser") return 0;
  const { board } = await getSnapshot(ctx);
  const locks: string[] = [],
    lines: string[] = [];
  try {
    const due = dueRenewals(board.deals, ctx.user);
    const watched = board.watches?.filter((w) => w.owner === ctx.user && w.mail) ?? [];
    const rows = watched.length || due.some((d) => d.original) ? (await visibleRenewals()).rows : [];
    const sources = new Map(rows.map((r) => [r.id, r]));
    for (const d of due) {
      const src = sources.get(d.id);
      if (d.original && (!src || sourceKey(src) !== d.original)) continue;
      const milestone = reminder(d.deadline)!;
      const id = await sha256Hex(JSON.stringify(["renew", ctx.org, d.id, d.deadline, ctx.user, milestone]));
      if (await reserve(id)) {
        locks.push(id);
        lines.push(
          d.buyer +
            " · " +
            d.title +
            " · " +
            d.deadline +
            " (do " +
            milestone +
            " dnů) · " +
            (milestone === 365
              ? "Prověř rozpočet"
              : milestone === 180
                ? "Ověř kapacitu a partnera"
                : "Zkontroluj podklady a cenu"),
        );
      }
    }
    if (watched.length) {
      const known = new Set(board.deals.map((d) => d.id));
      const hits = new Map(
        watched
          .flatMap((w) => searchRadar(rows, w).matched)
          .filter((r) => r.end && !known.has(r.id))
          .map((r) => [r.id, r]),
      );
      const items = Array.from(hits.values()).sort((a, b) => a.end.localeCompare(b.end));
      const batch = await Promise.all(
        items.map((r) => sha256Hex(JSON.stringify(["watch", ctx.org, ctx.user, r.id, sourceKey(r)]))),
      );
      for (let i = 0; i < batch.length; i += 200) locks.push(...(await reserveBatch(batch.slice(i, i + 200))));
      const reserved = new Set(locks);
      const fresh = items.filter((_, i) => reserved.has(batch[i]));
      if (fresh.length)
        lines.push("Nové nebo změněné shody filtru · " + fresh.length + " · před rozhodnutím prověř termíny a dodatky.");
      for (const r of fresh.slice(0, 10)) lines.push(r.buyer + " · " + r.title + " · " + r.end + " · " + r.url);
      if (fresh.length > 10) lines.push("Další shody najdeš v PRO → Obnovy.");
    }
    if (lines.length) await sendRenewals(lines);
    return lines.length;
  } catch (e) {
    await Promise.all(locks.map(release));
    throw e;
  }
}
