import type { ScoredTender } from "./types";

export type AlertGroup = { profile: string; tenders: (ScoredTender & { also?: string[] })[] };

// Jedno ID může projít více hlídáními, než ho po přijetí e-mailu uložíme do seznamu odeslaných.
// Pro rozbor, počty i e-mail platí nejvyšší skóre. Při shodě rozhodne pořadí hlídání.
export function groupAlerts(matches: AlertGroup[]): AlertGroup[] {
  const byId = new Map<string, { profile: string; best: ScoredTender; profiles: Set<string> }>();
  const groups = new Map<string, AlertGroup>();
  for (const { profile, tenders } of matches) {
    if (!groups.has(profile)) groups.set(profile, { profile, tenders: [] });
    for (const t of tenders) {
      const current = byId.get(t.id);
      if (!current) byId.set(t.id, { profile, best: t, profiles: new Set([profile]) });
      else {
        current.profiles.add(profile);
        if (t.score > current.best.score) {
          current.best = t;
          current.profile = profile;
        }
      }
    }
  }
  for (const { profile, best, profiles } of byId.values()) {
    const also = [...profiles].filter((p) => p !== profile);
    groups.get(profile)!.tenders.push(also.length ? { ...best, also } : best);
  }
  return [...groups.values()].filter((g) => g.tenders.length > 0);
}
