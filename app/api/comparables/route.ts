import { comparableAwards } from "@/lib/partners";
import { marketSummary } from "@/lib/decision";
import { isvzInfo } from "@/lib/sources/isvz";

// Malý souhrn přímo na Dnes. Pouze lokální data, žádné placené volání.
export async function POST(req: Request) {
  const body = await req.json();
  if (!Array.isArray(body)) return new Response(null, {status:400});
  return Response.json(body.slice(0,3).map(t => {
    const cpv = Array.isArray(t?.cpv) ? t.cpv.filter((s:unknown)=>typeof s==="string").slice(0,5) : [];
    const { rows, basis } = comparableAwards({title:String(t?.title ?? "").slice(0,400),cpv});
    const wins = new Map<string,number>();
    for (const a of rows) for (const w of a.winners) wins.set(w,(wins.get(w)??0)+1);
    const leader = [...wins].sort((a,b)=>b[1]-a[1])[0];
    return { id:t?.id, ...marketSummary(rows), basis, leader, updated:isvzInfo()?.updated };
  }));
}
