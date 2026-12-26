import { feed } from "../feeds";
import { matcher } from "../match";
import type { Tender } from "../types";
export async function fetchUvo(keys: string[], cpv: string[], kind: Tender["kind"], days: number) {
  const data = JSON.parse((await feed("uvo")).raw);
  const hit = matcher(keys, false);
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  const rows = (data.rows as Tender[]).filter(
    (t) =>
      t.kind === kind &&
      t.published &&
      t.published >= since &&
      (hit(t.title + " " + t.description) ||
        cpv.some((c) => c.replace(/0+$/, "").length >= 2 && t.cpv.some((v) => v.startsWith(c.replace(/0+$/, ""))))),
  );
  return Object.assign(rows, {
    partial: "Výběr z otevřených dat ÚVO SR, poslední import " + data.updated + ". Ověř lhůty jednotlivých částí.",
  });
}
