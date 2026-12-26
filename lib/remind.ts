import { currentUser } from "./users";
import { getSnapshot, context, reserve, release } from "./team";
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
  const ctx = await context();
  if (ctx.storage === "browser") return 0;
  const { board } = await getSnapshot(ctx);
  const locks: string[] = [],
    lines: string[] = [];
  try {
    const due = dueRenewals(board.deals, ctx.user);
    const sources = new Map(due.some((d) => d.original) ? (await visibleRenewals()).rows.map((r) => [r.id, r]) : []);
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
    if (lines.length) await sendRenewals(lines);
    return lines.length;
  } catch (e) {
    await Promise.all(locks.map(release));
    throw e;
  }
}
