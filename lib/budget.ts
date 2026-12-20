import { getSpend, redis } from "./store";
import { userKey } from "./users";

export const BUDGET_ERROR = "Placenou AI nelze spustit. Zkontroluj měsíční limit, rezervace a připojení k databázi.";
export class BudgetError extends Error {}
export async function accountLimit() {
  if (!redis) throw new BudgetError(BUDGET_ERROR);
  const prefs = await redis.hget<{ budget?: number }>(await userKey("ui"), "zr-prefs");
  const limit = Number(prefs?.budget ?? process.env.AI_BUDGET_USD ?? 5);
  if (!Number.isFinite(limit) || limit <= 0) throw new BudgetError(BUDGET_ERROR);
  return limit;
}
export async function aiBudgetLeft() {
  try { return (await getSpend() ?? 0) < await accountLimit(); } catch { return false; }
}

// Zůstatek zahrnuje i dosud nevypořádané rezervace. Atomické i při čtyřech souběžných dávkách.
// Každá operace má vlastní ID, opakování požadavku po síťové chybě nesmí strhnout částku dvakrát.
export const RESERVE = `
local prev = redis.call("GET", KEYS[2])
if prev then return 0 end
local amount = tonumber(ARGV[1])
if tonumber(redis.call("GET", KEYS[1]) or "0") + amount > tonumber(ARGV[2]) then return 0 end
redis.call("INCRBYFLOAT", KEYS[1], ARGV[1])
redis.call("SET", KEYS[2], ARGV[1], "EX", 3456000)
return 1`;
export const SETTLE = `
local amount = redis.call("GET", KEYS[2])
if not amount then return 0 end
redis.call("INCRBYFLOAT", KEYS[1], tonumber(ARGV[1]) - tonumber(amount))
redis.call("DEL", KEYS[2])
return 1`;

export function costUsd(model: "opus" | "haiku", input: number, output: number, size = input) {
  const rate = model === "opus" ? 4 : size > 100_000 ? 0.5 : 0.1;
  return (input + output * 5) * rate / 1e6;
}
export async function reserve(amount: number) {
  const db = redis;
  if (!db || !Number.isFinite(amount) || amount <= 0) throw new BudgetError(BUDGET_ERROR);
  const month = new Date().toISOString().slice(0,7);
  const keys = [await userKey("spend:" + month), await userKey("hold:" + month + ":" + crypto.randomUUID())];
  try {
    const held = await db.eval(RESERVE, keys, [amount, await accountLimit()]);
    if (Number(held) !== 1) throw new BudgetError(BUDGET_ERROR);
  } catch { throw new BudgetError(BUDGET_ERROR); }
  return async (actual: number) => {
    try { await db.eval(SETTLE, keys, [actual]); }
    catch { console.warn("Nepodařilo se vyrovnat rezervaci AI", keys[1]); }
  };
}
