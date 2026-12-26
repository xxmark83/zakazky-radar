import { entitlement } from "./subscriptions";
import { sql } from "./feeds";
export { sql };
import { z } from "zod";
import { currentUser, users, authEnabled } from "./users";
import { redis } from "./store";
import { approveChanges, blank, boardSchema, type Board, type Context, type Snapshot } from "./business";

const orgConfig = z.record(
  z.string().regex(/^[a-zA-Z0-9_-]{1,60}$/),
  z.object({
    members: z.record(z.string(), z.enum(["sales", "admin", "review", "read"])),
    minimumMargin: z.number().min(0).max(99).optional(),
    plan: z.enum(["Starter", "Professional", "Business", "Enterprise"]).default("Business"),
  }),
);
export function membership(name: string, raw: string) {
  const cfg = orgConfig.parse(JSON.parse(raw));
  const matches = Object.entries(cfg).filter(([, v]) => Object.hasOwn(v.members, name));
  if (matches.length > 1) throw Error("Nejednoznačná organizace");
  const pair = matches[0];
  return pair
    ? {
        org: pair[0],
        members: Object.keys(pair[1].members),
        role: pair[1].members[name],
        plan: pair[1].plan,
        minimumMargin: pair[1].minimumMargin,
      }
    : null;
}
export function rayConfig(org: string) {
  const conf = JSON.parse(process.env.PRO_RAYNET ?? "{}");
  return Object.hasOwn(conf, org)
    ? z
        .object({
          instance: z.string().min(1),
          login: z.string().email(),
          key: z.string().min(1),
          owners: z.record(z.string(), z.number().int().positive()).optional(),
        })
        .parse(conf[org])
    : null;
}
export async function context(refresh = false): Promise<Context> {
  if (!authEnabled() && (sql || redis || process.env.PRO_TEAMS) && process.env.NODE_ENV === "production")
    throw Error("Soukromá data vyžadují přihlášení");
  const u = await currentUser();
  const user = u.name || "vlastník";
  const config = authEnabled() ? membership(user, process.env.PRO_TEAMS ?? "{}") : null;
  const storage = sql ? "postgres" : redis ? "redis" : "browser";
  if (config && storage === "browser") throw Error("Chybí úložiště týmu");
  if (config && config.members.some((name) => !users().some((x) => (x.name || "vlastník") === name)))
    throw Error("Neznámý účet v týmu");
  const billing = Boolean(
    config &&
      config.role === "admin" &&
      process.env.STRIPE_SECRET_KEY &&
      process.env.PRO_PUBLIC_URL &&
      process.env.PRO_PRICES &&
      Object.hasOwn(JSON.parse(process.env.PRO_CUSTOMERS ?? "{}"), config.org),
  );
  const sub =
    config &&
    process.env.PRO_ENFORCE_BILLING === "1" &&
    Object.hasOwn(JSON.parse(process.env.PRO_CUSTOMERS ?? "{}"), config.org)
      ? await entitlement(config.org, refresh)
      : undefined;
  const profile = config ?? { org: "private:" + user, members: [user], role: "admin" as const, plan: "Osobní" };
  const role = sub && sub.status !== "active" ? "read" : profile.role;
  const full = !sub || sub.plan === "Business";
  return {
    ...profile,
    user,
    storage,
    billing,
    role,
    canMail: !!(u.email && process.env.RESEND_API_KEY && process.env.CRON_SECRET),
    subscription: sub?.status,
    plan: sub?.plan ?? (sub ? "Bez ověřené platby" : profile.plan),
    vault: role !== "read" && !!sql && !!config && (!sub || sub.plan !== "Starter"),
    ray: role !== "read" && full && !!config && !!rayConfig(config.org),
  };
}
const key = (c: Context) => "zr:pro:" + c.org;
export const empty: Snapshot = { board: blank, log: [], version: 0 };
export async function getSnapshot(c: Context): Promise<Snapshot> {
  if (sql) {
    const [row] = await sql`select body from radar_workspace where org=${c.org}`;
    return row ? { ...row.body, board: boardSchema.parse(row.body.board) } : empty;
  }
  return (await redis?.get<Snapshot>(key(c))) ?? empty;
}
export async function update(c: Context, version: number, board: Board) {
  const prev = await getSnapshot(c);
  if (version !== prev.version || c.storage === "browser") return null;
  const incoming = boardSchema.parse(board);
  if (incoming.watches?.some((w) => w.owner !== c.user)) throw Error("Cizí hlídání");
  incoming.watches = [...(prev.board.watches ?? []).filter((w) => w.owner !== c.user), ...(incoming.watches ?? [])];
  const data = approveChanges(prev.board, incoming, c);
  const items = [...data.deals, ...data.proofs, ...(data.watches ?? [])];
  const before = [...prev.board.deals, ...prev.board.proofs, ...(prev.board.watches ?? [])];
  const changes = [
    ...items.filter((x) => !before.some((y) => y.id === x.id && JSON.stringify(x) === JSON.stringify(y))).map((x) => x.id),
    ...before.filter((x) => !items.some((y) => y.id === x.id)).map((x) => "−" + x.id),
  ];
  const next = {
    board: data,
    version: version + 1,
    log: [new Date().toISOString() + " · " + c.user + " · " + changes.slice(0, 6).join(", "), ...prev.log].slice(0, 60),
  };
  const json = JSON.stringify(next);
  if (Buffer.byteLength(json) > 1200000) throw Error("Příliš velká data");
  if (sql) {
    const rows =
      version === 0
        ? await sql`insert into radar_workspace(org,version,body) values (${c.org},1,${sql.json(JSON.parse(json))}) on conflict do nothing returning version`
        : await sql`update radar_workspace set body=${sql.json(JSON.parse(json))},version=version+1 where org=${c.org} and version=${version} returning version`;
    return rows.length ? next : null;
  }
  const ok = await redis!.eval(
    "local old=redis.call('GET',KEYS[1]); local v=old and cjson.decode(old).version or 0; if v~=tonumber(ARGV[1]) then return 0 end; redis.call('SET',KEYS[1],ARGV[2]);return 1",
    [key(c)],
    [version, json],
  );
  return ok ? next : null;
}
// Jedna atomická rezervace na událost. Při neurčité odpovědi CRM je nutná kontrola v Raynetu.
export async function reserve(id: string) {
  if (sql) return (await sql`insert into radar_event(id) values (${id}) on conflict do nothing returning id`).length > 0;
  return !!(await redis?.set("zr:event:" + id, 1, { nx: true }));
}
export async function release(id: string) {
  if (sql) await sql`delete from radar_event where id=${id}`;
  else await redis?.del("zr:event:" + id);
}

export async function reserveBatch(ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  if (sql) {
    const rows =
      await sql`insert into radar_event(id) select jsonb_array_elements_text(${sql.json(ids)}::jsonb) on conflict do nothing returning id`;
    return rows.map((r) => String(r.id));
  }
  const result = await redis!.eval(
    "local ok={} for i,key in ipairs(KEYS) do if redis.call('SET',key,1,'NX') then table.insert(ok,i) end end return ok",
    ids.map((id) => "zr:event:" + id),
    [],
  );
  return z
    .array(z.number().int())
    .parse(result)
    .map((i) => ids[i - 1]);
}
