import { createHash } from "node:crypto";
import { profilyInfo } from "./sources/profily";
import { redis } from "./store";
import { userKey } from "./users";

export const digest = (id: string) => createHash("sha256").update(id).digest("hex").slice(0,24);
export async function snapshot() {
  const p = profilyInfo();
  const id = digest([p?.batchId, p?.rssId].join("/"));
  const at = new Date().toISOString();
  const key = "zr:batch:" + id;
  let availableAt: string | null = null;
  if (redis && p) {
    // První pozorování běžící aplikací, ne odhad podle času git commitu.
    const first = await redis.set(key, at, { nx: true, ex: 45 * 86400 });
    availableAt = first ? at : await redis.get<string>(key);
  }
  return { id, availableAt, startedAt: p?.startedAt ?? null, finishedAt: p?.finishedAt ?? null,
    rssStartedAt: p?.rssStartedAt ?? null, rssFinishedAt: p?.rssFinishedAt ?? null,
    profiles: p?.updated ?? null, feed: p?.rssUpdated ?? null, partial: !!p?.rssPartial };
}
export type Snapshot = Awaited<ReturnType<typeof snapshot>>;
export async function oncePerAccount(batch: Snapshot, extra: boolean, run: (key: string) => Promise<{ log: string[]; done: boolean }>) {
  const date = new Date().toISOString().slice(0,10);
  const event = extra ? "extra:" + batch.id : "morning:" + date;
  const key = digest(await userKey(event));
  if (!redis) return extra ? ["Doplnění vyžaduje databázi."] : (await run(key)).log;
  if (extra && !batch.profiles) return ["Chybí verze dat."];
  const lock = await userKey("mail-lock");
  const nonce = crypto.randomUUID();
  if (!await redis.set(lock, nonce, { nx: true, ex: 330 })) return ["Běh již probíhá."];
  try {
    const daily = await userKey("morning:" + date);
    const processed = await userKey("processed:" + batch.id);
    if (extra && !await redis.get(daily)) return ["Čekám na ranní běh."];
    if (await redis.get(extra ? processed : daily)) return ["Již zpracováno."];
    const result = await run(key);
    if (!extra) await redis.set(daily, batch.id, { ex: 2 * 86400 });
    if (result.done) await redis.set(processed, "yes", { ex: 45 * 86400 });
    return result.log;
  } finally {
    await redis.eval('if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) end return 0', [lock], [nonce]);
  }
}
