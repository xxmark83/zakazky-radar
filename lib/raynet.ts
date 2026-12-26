import type { Deal } from "./business";
import { bare } from "./match";
import { sha256Hex } from "./crypto";
import { redis } from "./store";
import { sql, rayConfig, release, reserve } from "./team";

type Integration = NonNullable<ReturnType<typeof rayConfig>>;
const positiveId = (id: unknown): id is number => Number.isSafeInteger(id) && Number(id) > 0;

// Vazba patří integraci, nikoliv upravitelným datům v prohlížeči.
async function linked(id: string) {
  if (sql) return (await sql`select lead from radar_raynet where id=${id}`)[0]?.lead;
  return redis?.get<number>("zr:ray:" + id);
}
async function remember(id: string, lead: number) {
  if (sql) await sql`insert into radar_raynet(id,lead) values (${id},${lead})`;
  else await redis!.set("zr:ray:" + id, lead);
}
class Rejected extends Error {}
export async function rayPayload(cfg: Integration, deal: Deal, key: string, lead?: number) {
  const headers = {
    "Content-Type": "application/json",
    "X-Instance-Name": cfg.instance,
    Authorization: "Basic " + Buffer.from(cfg.login + ":" + cfg.key).toString("base64"),
  };
  async function request(path: string, method = "GET", body?: unknown) {
    const res = await fetch("https://app.raynet.cz/api/v2/" + path, {
      method,
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status >= 400 && res.status < 500) throw new Rejected("Raynet odmítl požadavek.");
    if (!res.ok) throw Error();
    const result = await res.json();
    if (String(result.success) !== "true") throw Error();
    return result.data;
  }
  const regNumber = deal.ico.trim();
  if (!/^\d{8}$/.test(regNumber)) throw new Rejected("Doplň osmimístné IČO.");
  const companies = await request("company/?regNumber=" + regNumber + "&limit=100");
  const countries =
    deal.country === "CZ"
      ? ["cz", "cr", "cesko", "ceska republika", "czechia", "czech republic"]
      : ["sk", "sr", "slovensko", "slovenska republika", "slovakia"];
  const matches = companies.filter(
    (v: { regNumber: string; primaryAddress?: { address?: { country?: string } } }) =>
      String(v.regNumber) === regNumber && countries.includes(bare(v.primaryAddress?.address?.country ?? "")),
  );
  if (companies.length && matches.length !== 1) throw new Rejected("Ověř zemi a IČO v Raynetu.");
  const tag = "[TenderRadar " + key + "]";
  const topic = deal.title.slice(0, 200);
  if (lead) {
    const current = await request("lead/" + lead + "/");
    if (!current?.notice?.endsWith(tag) || String(current.regNumber) !== regNumber)
      throw new Rejected("Ověř původní lead a poznámku v Raynetu.");
  } else {
    const existing = await request("lead/?regNumber=" + regNumber + "&limit=100");
    if (existing.length >= 100 || existing.some((v: { topic: string }) => bare(v.topic ?? "") === bare(topic)))
      throw new Rejected("Možná duplicita. Ověř lead v Raynetu.");
  }
  const owner = cfg.owners?.[deal.person];
  const notice = [deal.country, deal.url, deal.evidence, deal.deadline, deal.person, deal.todo, deal.due, tag]
    .filter(Boolean)
    .join("\n");
  const payload = { topic, regNumber, companyName: matches[0]?.name || deal.buyer, owner, notice };
  return async () => {
    const result = await request(lead ? "lead/" + lead + "/" : "lead/", lead ? "POST" : "PUT", payload);
    const target = lead ?? result?.id;
    if (!positiveId(target)) throw Error();
    return target;
  };
}

export async function syncLead(org: string, cfg: Integration, deal: Deal) {
  const id = await sha256Hex(JSON.stringify(["ray", org, cfg.instance, deal.id]));
  if (!(await reserve(id))) return "Přenos probíhá nebo vyžaduje kontrolu v CRM.";
  let uncertain = false;
  try {
    const prev = await linked(id);
    const send = await rayPayload(cfg, deal, id, positiveId(prev) ? prev : undefined);
    uncertain = true;
    const lead = await send();
    if (!prev) await remember(id, lead);
    uncertain = false;
    return null;
  } catch (e) {
    if (e instanceof Rejected) {
      uncertain = false;
      return e.message;
    }
    return "Ověř odpověď Raynetu a připojení.";
  } finally {
    // Timeout po zápisu nemusí znamenat neúspěch. Další pokus by mohl případ vytvořit dvakrát.
    if (!uncertain) await release(id);
  }
}
