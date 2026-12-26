import { z } from "zod";

export const plans = ["Starter", "Professional", "Business"] as const;
type Plan = (typeof plans)[number];
type PriceMap = Record<Plan, string>;
type Subscription = { status: string; items: { data: { price: { id: string } }[] } };
export type Entitlement = { status: "active" | "inactive" | "unavailable"; plan?: Plan };

// Duplicitní ID by mohlo otevřít správu faktur jiné firmy.
export function billingConfig(org: string, customers: string, prices: string) {
  const ids = z.record(z.string(), z.string().regex(/^cus_[a-zA-Z0-9]+$/)).parse(JSON.parse(customers));
  const map = z.record(z.enum(plans), z.string().regex(/^price_[a-zA-Z0-9]+$/)).parse(JSON.parse(prices));
  if (
    !Object.hasOwn(ids, org) ||
    new Set(Object.values(ids)).size !== Object.keys(ids).length ||
    new Set(Object.values(map)).size !== plans.length
  )
    throw Error("Nejednoznačná fakturace");
  return { customer: ids[org], prices: map };
}
export function resolveSubscription(subs: Subscription[], map: PriceMap): Entitlement {
  const active = subs.filter((s) => ["active", "trialing"].includes(s.status));
  if (!active.length) return { status: "inactive" };
  const match = plans.filter((plan) => active.some((s) => s.items.data.some((item) => item.price.id === map[plan])));
  if (active.length !== 1 || match.length !== 1) return { status: "unavailable" };
  return { status: "active", plan: match[0] };
}
const cache = new Map<string, { until: number; result: Entitlement }>();
export async function entitlement(org: string, refresh: boolean): Promise<Entitlement> {
  try {
    const { customer, prices } = billingConfig(org, process.env.PRO_CUSTOMERS!, process.env.PRO_PRICES!);
    const old = cache.get(customer);
    if (!refresh && old && old.until > Date.now()) return old.result;
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { timeout: 5000, maxNetworkRetries: 1 });
    const subs = await stripe.subscriptions.list({ customer, limit: 100, status: "all" });
    const result: Entitlement = subs.has_more ? { status: "unavailable" } : resolveSubscription(subs.data, prices);
    cache.set(customer, { until: Date.now() + 60000, result });
    return result;
  } catch {
    return { status: "unavailable" };
  }
}
