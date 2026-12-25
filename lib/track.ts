import { diff } from "./diff";
import { profilyById } from "./sources/profily";
import type { Change, ScoredTender } from "./types";

/** Změny podle dnešních dat z profilů zadavatelů. Vrací změny a aktualizované zakázky. */
export function changesFromProfily(tenders: ScoredTender[]) {
  const fresh = profilyById(tenders.map((t) => t.profileId ?? t.id));
  const out: { tender: ScoredTender; changes: Change[] }[] = [];
  for (const t of tenders) {
    const f = fresh.get(t.profileId ?? t.id);
    if (!f) continue;
    // Chybějící údaj z profilu nesmí při přejmenování vymazat dříve známou lhůtu.
    const keepLots = t.deadlines?.some(d => d.lot) || (t.deadlines?.length ?? 0) > 1 && !f.deadlines?.length;
    const deadline = keepLots ? t.deadline : f.deadline || t.deadline;
    const deadlines = keepLots ? t.deadlines : f.deadlines?.length ? f.deadlines : deadline === t.deadline ? t.deadlines : undefined;
    const now = { title: f.title || t.title, deadline, deadlines };
    const changes = diff(t, now);
    if (deadline === t.deadline && JSON.stringify(deadlines) !== JSON.stringify(t.deadlines)) {
      const label = (ds: typeof deadlines) => ds?.map(d => [d.lot, d.date, d.time].filter(Boolean).join(" ")).join(", ") || deadline || "";
      if (label(deadlines) !== label(t.deadlines)) changes.push({ field: "deadline", from: label(t.deadlines), to: label(deadlines), at: new Date().toISOString().slice(0,10) });
    }
    if (changes.length) out.push({ tender: { ...t, ...now }, changes });
  }
  return out;
}
