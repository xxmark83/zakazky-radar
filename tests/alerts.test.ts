import { test } from "node:test";
import assert from "node:assert/strict";
import { groupAlerts } from "../lib/alerts";
import { tenderLink } from "../lib/email";
import { detailUrl } from "../lib/sources/profily";
import { withUser } from "../lib/users";
import type { ScoredTender } from "../lib/types";

const url = "https://example.org/zakazka/1";
const tip: ScoredTender = {
  id: "vu-1", title: "Portál & CRM", buyer: "Obec", kind: "open", source: "Profily zadavatelů",
  published: null, deadline: null, value: null, currency: null, cpv: [], description: "",
  url, score: 80, reason: "", product: "CRM",
};

test("Vhodné uveřejnění má u detailu příznak, Tender arena odkaz", () => {
  for (const detail of [true, false]) assert.equal(detailUrl({ ...tip, detail }), url);
  assert.equal(detailUrl({ ...tip, detail: url + "/detail" }), url + "/detail");
});

test("chybný odkaz ze staré uložené zakázky nezastaví e-mail", () => {
  assert.equal(tenderLink({ ...tip, url: true }), "<b>Portál &amp; CRM</b>");
  assert.ok(tenderLink(tip).includes(`href="${url}"`));
});

test("jeden tip ve dvou hlídáních se počítá jednou a zůstávají názvy obou", () => {
  const better = { ...tip, score: 95 };
  const groups = groupAlerts([{ profile: "A", tenders: [tip] }, { profile: "B", tenders: [better] }]);
  assert.deepEqual(groups, [{ profile: "B", tenders: [{ ...better, also: ["A"] }] }]);
});

test("shodné názvy s různými ID jsou dva tipy", () => {
  const other = { ...tip, id: "vu-2" };
  const groups = groupAlerts([{ profile: "A", tenders: [tip, other] }, { profile: "A", tenders: [tip] }]);
  assert.deepEqual(groups, [{ profile: "A", tenders: [tip, other] }]);
});

test("posouzení se stejně jako rozbor uloží a načte pro správný účet", async () => {
  // Izolovaný proces testovacího souboru. Redis má pouze lokální náhrady, bez připojení.
  process.env.UPSTASH_REDIS_REST_URL = "https://test.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test";
  const { redis, setKept, getKept } = await import("../lib/store");
  assert.ok(redis);
  const rows = new Map<string, string[]>();
  redis.use(async (req) => {
    const execute = ([command, key, ...pairs]: string[]) => {
      if (command === "hset") {
        rows.set(key, pairs);
        return { result: 1 };
      }
      assert.equal(command, "hgetall");
      return { result: rows.get(key) ?? [] };
    };
    const body = req.body as string[] | string[][];
    if (Array.isArray(body[0])) {
      // Upstash posílá část příkazů v dávce, typ middleware uvádí jen jednotlivou odpověď.
      return (body as string[][]).map(execute) as unknown as { result: unknown };
    }
    return execute(body as string[]);
  });
  const user = { name: "test", owner: false, password: "", email: null };
  await withUser(user, async () => {
    await setKept("assess", tip.id, { verdict: "podat" });
    await setKept("analysis", tip.id, { verdict: "go" });
    const data = await getKept();
    assert.equal(data?.assess?.[tip.id]?.verdict, "podat");
    assert.equal(data?.analysis?.[tip.id]?.verdict, "go");
  });
  await withUser({ ...user, name: "other" }, async () => {
    assert.deepEqual((await getKept())?.assess, {});
  });
});
