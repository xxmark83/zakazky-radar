import { test } from "node:test";
import assert from "node:assert/strict";
import { withUser } from "../lib/users";

test("ranní přehled a doplnění jsou oddělené podle účtu i verze", async () => {
  process.env.UPSTASH_REDIS_REST_URL = "https://test.invalid";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test";
  const { redis } = await import("../lib/store");
  const { oncePerAccount, snapshot } = await import("../lib/batches");
  assert.ok(redis);
  const keys = new Map<string,string>();
  redis.use(async req => {
    const exec = ([cmd,k,v,...other]: string[]) => {
      if (cmd==="get") return { result: keys.get(k) ?? null };
      if (cmd==="set") {
        if (other.includes("nx") && keys.has(k)) return { result: null };
        keys.set(k, v);
        return { result: "OK" };
      }
      if (cmd==="eval") {
        if (keys.get(other[0]) === other[1]) keys.delete(other[0]);
        return {result: 1};
      }
      throw new Error(cmd);
    };
    const rows = req.body as string[][];
    if (Array.isArray(rows[0])) return rows.map(exec) as unknown as { result: unknown };
    return exec(req.body as string[]);
  });
  const a = await snapshot();
  const b = { ...a, id: "batch-B" };
  let runs = 0;
  const task = async () => ({ log: [String(++runs)], done: true });
  const user = { name:"test", owner:false, password:"", email:null };
  await withUser(user,async ()=>{
    await oncePerAccount(a,true,task);
    assert.equal(runs,0);
    await oncePerAccount(a,false,task);
    await oncePerAccount(a,false,task);
    await oncePerAccount(a,true,task);
    assert.equal(runs,1);
    await oncePerAccount(b,true,async()=>({ log:[], done:false }));
    await oncePerAccount(b,true,task);
    await oncePerAccount(b,true,task);
    assert.equal(runs,2);
  });
  await withUser({ ...user, name:"second" },async()=>{ await oncePerAccount(a,false,task); });
  assert.equal(runs,3);
});
