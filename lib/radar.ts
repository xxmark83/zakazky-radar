import { attachments } from "./attachments";
import { feed } from "./feeds";
import { expiry, yearHint, identify, relatedKey, iso, type Renewal } from "./renewals";
import { contractData } from "./sources/smlouvy";
import { areasOf } from "./contracts";
import { accessFor } from "./access";
import { queryMatch } from "./discovery";
let memo: { stamp: string; pages: Map<string, unknown>; rows: Renewal[]; sk: string | null } | undefined;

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
    let exp = expiry(c.title);
    let doc = "",
      attachment = "";
    for (const p of pages.get(c.id) ?? []) {
      const inDoc = expiry(p.text);
      if (inDoc) {
        exp = { ...inDoc, confidence: "ověřit", evidence: p.name + " · str. " + p.page + " · " + inDoc.evidence };
        doc = p.text;
        attachment = p.url;
        break;
      }
    }
    const signal = exp ?? yearHint(c.title);
    if (!signal || (signal.end && (signal.end < iso() || (c.published && c.published > signal.end)))) continue;
    const info = identify(c.title + " " + doc);
    if (
      !info.product &&
      !/softwar|informační(?:ho)? systému?|kyber|cloud|databáz|virtualiz|e-learning|\b(?:IT|ICT|IS|ERP|DMS|HW|SW|NIS2|EDR|XDR|VPN|SSL)\b/i.test(
        c.title,
      )
    )
      continue;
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
      attachment,
      related: 0,
    });
  }
  let sk = null;
  try {
    const file = JSON.parse(skData!.raw);
    for (const c of file.rows as Renewal[]) if (c.end >= iso()) rows.push(c);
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
  return (memo = { stamp, pages, sk, rows: rows.sort((a, b) => a.end.localeCompare(b.end)) });
}
export async function visibleRenewals() {
  const { presets } = await accessFor();
  const { sk, rows } = await radar();
  return { sk, rows: presets ? rows.filter((r) => areasOf(r.title).some((a) => presets.includes(a))) : rows };
}
export function lookup(rows: Renewal[], q: string) {
  return rows.filter((r) => queryMatch([r.title, r.ico, r.buyer, r.supplier, r.product].join(" "), q));
}
