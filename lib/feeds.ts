import { readFileSync, statSync } from "node:fs";
import postgres from "postgres";

export const sql = process.env.PRO_DATABASE_URL
  ? postgres(process.env.PRO_DATABASE_URL, { max: 3, prepare: false, idle_timeout: 15 })
  : null;
export type Feed =
  | "profily"
  | "uvo"
  | "crz"
  | "attachments"
  | "signals"
  | "smlouvy-it"
  | "vhodne"
  | "isvz-dns"
  | "isvz-vysledky";
const cache = new Map<string, { ts: number; revision: string; raw: string }>();
export async function feed(name: Feed) {
  const old = cache.get(name);
  if (old && Date.now() - old.ts < 120000) return old;
  if (sql && process.env.PRO_REMOTE_FEEDS === "1") {
    const [r] =
      await sql`select case when revision::text <> ${old?.revision ?? ""} then body end as body,revision from radar_feed where name=${name}`;
    if (r) {
      const value = { revision: String(r.revision), ts: Date.now(), raw: (r.body ?? old?.raw) as string };
      cache.set(name, value);
      return value;
    }
  }
  const path = "data/" + name + ".json";
  const value = { revision: String(statSync(path).mtimeMs), raw: readFileSync(path, "utf8"), ts: Date.now() };
  cache.set(name, value);
  return value;
}
export function localOrCached(name: Feed) {
  return cache.get(name)?.raw ?? readFileSync("data/" + name + ".json", "utf8");
}
export async function warm(...names: Feed[]) {
  if (sql && process.env.PRO_REMOTE_FEEDS === "1")
    await Promise.all(
      names.map((n) => feed(n).catch(() => console.warn("Vzdálená data nedostupná, použita místní kopie", n))),
    );
}
