import Stripe from "stripe";
import { context } from "@/lib/team";
import { needSudo } from "@/lib/guard";
import { z } from "zod";

export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site" || !req.headers.get("content-type")?.startsWith("application/json"))
    return new Response(null, { status: 403 });
  const guard = await needSudo(req);
  if (guard) return guard;
  try {
    const c = await context();
    if (!c.billing) return Response.json({ error: "Předplatné není nastaveno." }, { status: 403 });
    const data = z.object({ plan: z.enum(["Starter", "Professional", "Business", "portal"]) }).parse(await req.json());
    const customer = JSON.parse(process.env.PRO_CUSTOMERS!)[c.org];
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const base = new URL(process.env.PRO_PUBLIC_URL!);
    if (base.protocol !== "https:") throw Error();
    const back = base.origin + "/?pro=1";
    const subs = await stripe.subscriptions.list({ customer, limit: 10, status: "all" });
    if (data.plan === "portal" || subs.data.some((s) => !["canceled", "incomplete_expired"].includes(s.status))) {
      const session = await stripe.billingPortal.sessions.create({ customer, return_url: back });
      return Response.json({ url: session.url });
    }
    const plan = JSON.parse(process.env.PRO_PRICES!)[data.plan];
    const session = await stripe.checkout.sessions.create(
      {
        mode: "subscription",
        customer,
        client_reference_id: c.org,
        line_items: [{ price: plan, quantity: 1 }],
        success_url: back,
        cancel_url: back,
      },
      { idempotencyKey: "checkout-" + customer + "-" + plan + "-" + Math.floor(Date.now() / 1800000) },
    );
    return Response.json({ url: session.url });
  } catch {
    return Response.json({ error: "Fakturaci nelze otevřít. Zkontroluj nastavení Stripe." }, { status: 400 });
  }
}
