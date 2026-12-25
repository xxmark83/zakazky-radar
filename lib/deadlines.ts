import type { Tender } from "./types";

export type Cutoff = { date: string; time?: string; lot?: string };
type Schedule = Pick<Tender, "deadline" | "deadlines">;
export const pragueDay = (at = Date.now()) => new Date(at).toLocaleDateString("sv-SE", { timeZone: "Europe/Prague" });

export function cutoff(date?: string | null, time?: string, lot?: string): Cutoff | null {
  const match = typeof date === "string" && date.match(/^(\d{4}-\d\d-\d\d)(?:T(\d\d:\d\d(?::\d\d)?)(?:\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/);
  if (!match || !Number.isFinite(Date.parse(match[1])) || new Date(match[1]).toISOString().slice(0, 10) !== match[1]) return null;
  const clock = time || match[2];
  const full = clock && !/(Z|[+-]\d\d:\d\d)$/.test(clock) ? clock + (match[3] ?? "") : clock;
  return { date: match[1], ...(full && /^\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)?$/.test(full) && Number.isFinite(Date.parse(match[1] + "T" + full)) ? { time: full } : {}), ...(lot ? { lot } : {}) };
}

export function instant(d: Cutoff): number | null {
  if (!d.time || !cutoff(d.date, d.time)?.time) return null;
  const iso = d.date + "T" + d.time;
  if (/(Z|[+-]\d\d:\d\d)$/.test(d.time)) return Date.parse(iso);
  // NEN a české profily uvádějí místní čas. Zohledníme zimní i letní čas v Praze.
  const wall = Date.parse(iso + "Z");
  const offset = new Intl.DateTimeFormat("en", { timeZone: "Europe/Prague", timeZoneName: "longOffset" })
    .formatToParts(wall).find(p => p.type === "timeZoneName")?.value.slice(3);
  return Date.parse(iso + offset);
}
export const clockText = (time?: string) => time?.replace(/^(\d\d:\d\d):00/, "$1").replace(/Z$/, " UTC").replace(/([+-]\d\d:\d\d)$/, " UTC$1");
export const cutoffText = (d: Cutoff) => [d.lot, d.date.split("-").reverse().join(". "), clockText(d.time)].filter(Boolean).join(" · ");
export function schedule(t: Schedule): Cutoff[] {
  return t.deadlines?.length ? t.deadlines : t.deadline ? [{ date: t.deadline }] : [];
}
export function future(t: Schedule, now = Date.now()): Cutoff[] {
  const items = schedule(t);
  if (!items.length) return [];
  const today = pragueDay(now);
  return items.filter(d => (instant(d) ?? (d.date >= today ? Infinity : -Infinity)) >= now)
    .sort((a,b) => (instant(a) ?? Date.parse(a.date + "T23:59:59Z")) - (instant(b) ?? Date.parse(b.date + "T23:59:59Z")));
}
export function current<T extends Schedule>(t: T, now = Date.now()): T {
  if (!t.deadlines?.length) return t;
  const next = future(t, now)[0];
  return { ...t, deadline: next?.date ?? t.deadlines.map(d => d.date).sort().at(-1)! };
}
export function isOpen(t: Schedule, now = Date.now()) {
  return !schedule(t).length || future(t, now).length > 0;
}
export function calendarTime(d: Cutoff) {
  const ms = instant(d);
  return ms === null ? "DTSTART;VALUE=DATE:" + d.date.replace(/-/g, "") : "DTSTART:" + new Date(ms).toISOString().replace(/[-:]/g, "").slice(0,15) + "Z";
}
