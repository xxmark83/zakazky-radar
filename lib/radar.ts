import { attachments } from "./attachments";
import { feed } from "./feeds";
import { contractSignal, isIt, identify, relatedKey, iso, type Renewal } from "./renewals";
import { contractData } from "./sources/smlouvy";
import { areasOf } from "./contracts";
import { accessFor } from "./access";

let memo:
  | { stamp: string; pages: Map<string, unknown>; rows: Renewal[]; cz: string; from: string | null; sk: string | null }
  | undefined;

async function radar() {
  const cz = await feed("smlouvy-it");
  const skData = await feed("crz").catch(() => null);
  const pages = await attachments();
  const stamp = String(pages.size) + ":" + cz.revision + ":" + skData?.revision + ":" + iso();
  if (memo?.stamp === stamp && memo.pages === pages) return memo;
  const data = contractData();
  if (!data) throw Error("Data smluv nejsou dostupná");
  const rows: Renewal[] = [];
  for (const c of data.contracts) {
    if (c.published && c.published > iso()) continue;
    const documents = (pages.get(c.id) ?? []).filter((p) => !p.version || p.version === c.version);
    const signal = contractSignal(c.title, documents);
    if (!signal || (signal.end && (signal.end < iso() || (c.published && c.published > signal.end)))) continue;
    if ("conflicts" in signal && signal.conflicts?.every((d) => d < iso())) continue;
    const text = "attachment" in signal && signal.attachment ? c.title + " · " + signal.evidence : c.title;
    const info = identify(text);
    if (!isIt(text)) continue;
    rows.push({
      id: c.id,
      version: c.version,
      country: "CZ",
      title: c.title,
      buyer: c.buyer,
      ico: c.buyerIco ?? "",
      supplier: c.winners.join(", "),
      url: c.url,
      amount: c.value,
      currency: c.currency ?? "",
      published: c.published,
      ...info,
      ...signal,
      related: 0,
    });
  }
  let sk = null;
  try {
    const file = JSON.parse(skData!.raw);
    for (const c of file.rows as Renewal[]) if (c.end >= iso() && isIt(c.title)) rows.push({ ...c, ...identify(c.title) });
    sk = file.updated;
  } catch {}
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = relatedKey(r);
    if (k && r.end) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  for (const r of rows) {
    r.related = Math.max(0, (counts.get(relatedKey(r)) ?? 0) - (r.end ? 1 : 0));
    if (r.related || /dodatek|dodatok/i.test(r.title)) r.confidence = "ověřit";
  }
  return (memo = {
    stamp,
    pages,
    sk,
    cz: data.updated,
    from: data.historyFrom ?? data.contracts.at(-1)?.published ?? null,
    rows: rows.sort((a, b) => a.end.localeCompare(b.end)),
  });
}
export async function visibleRenewals() {
  const { presets } = await accessFor();
  const { cz, from, sk, rows } = await radar();
  return { cz, from, sk, rows: presets ? rows.filter((r) => areasOf(r.title).some((a) => presets.includes(a))) : rows };
}
