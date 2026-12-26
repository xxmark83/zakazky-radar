import { test } from "node:test";
import assert from "node:assert/strict";
import { withUser } from "../lib/users";

test("posouzení se vrátí po načtení, u jiného účtu chybí a lze je vymazat", async (t) => {
  // Izolovaný proces test runneru. Použij pouze paměťovou náhradu databáze.
  process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test";
  const data = new Map<string, string[]>();
  function execute([method, key, id, value]: string[]) {
    if (method === "hset") data.set(key, [id, value]);
    if (method === "hdel") data.delete(key);
    if (method === "hgetall") return { result: data.get(key) ?? [] };
    return { result: 1 };
  }
  t.mock.method(globalThis, "fetch", async (_url: string, opts: RequestInit) => {
    const commands = JSON.parse(String(opts.body));
    return Response.json(Array.isArray(commands[0]) ? commands.map(execute) : execute(commands));
  });
  const { setKept, getKept } = await import("../lib/store");
  const a = { name: "a", password: "", owner: false, email: null };
  const saved = { verdict: "ověřit" };
  await withUser(a, () => setKept("assess", "t", saved));
  assert.deepEqual((await withUser(a, getKept))?.assess.t, saved);
  assert.equal((await withUser({ ...a, name: "b" }, getKept))?.assess.t, undefined);
  await withUser(a, () => setKept("assess", "t", null));
  assert.equal((await withUser(a, getKept))?.assess.t, undefined);
});
