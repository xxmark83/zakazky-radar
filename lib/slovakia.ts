import type { Renewal } from "./renewals";
import type { Tender } from "./types";
import { identify } from "./renewals";
import { XMLParser } from "fast-xml-parser";
import { unzipSync, strFromU8 } from "fflate";

type Node = { key?: string; value?: unknown; components?: Node[] };
export function bulletin(b: { bulletinPublishDate: string; bulletinItemList: { itemData: string }[] }) {
  const rows: Tender[] = [];
  for (const raw of b.bulletinItemList) {
    if (!raw.itemData?.trim().startsWith("{")) continue;
    const item = JSON.parse(raw.itemData);
    const early = /predbežné oznámenie|prípravné trhové/i.test(item.name);
    if (!early && !/oznámenie o vyhlásení|výzva na predkladanie ponúk/i.test(item.name)) continue;
    const fields = new Map<string, string[]>();
    function visit(o: Node) {
      if (o.key && o.value != null) fields.set(o.key, [...(fields.get(o.key) ?? []), ...[o.value].flat().map(String)]);
      for (const n of o.components ?? []) visit(n);
    }
    visit(item);
    const first = (k: string) => fields.get(k)?.[0] ?? "";
    const id = first("DL-Metadata-Order").match(/\(ID: (\d+)\)/)?.[1];
    const buyer = first("DL-Metadata-Partner").replace(/\s*\(ID: \d+\)/, "");
    const title = first("BT-21-Procedure") || first("DL-Metadata-Order");
    const deadlines = ["BT-131(d)-Lot", "BT-1311(d)-Lot"]
      .flatMap((k) => fields.get(k) ?? [])
      .map((d) => d.slice(0, 10))
      .filter((t) => /^\d{4}-\d\d-\d\d$/.test(t))
      .sort();
    if (!id || !buyer || !title || (!early && !deadlines.length)) continue;
    rows.push({
      id: "uvo-" + id,
      source: "ÚVO",
      country: "SK",
      region: "Slovensko",
      kind: early ? "upcoming" : "open",
      title,
      buyer,
      published: b.bulletinPublishDate.slice(0, 10),
      deadline: deadlines.at(-1) ?? null,
      value: Number(first("BT-27-Procedure_value").replace(/\s/g, "")) || null,
      currency: first("BT-27-Procedure_currency") || "EUR",
      cpv: Array.from(
        new Set(
          ["BT-262-Procedure", "BT-262-Lot", "BT-263-Procedure", "BT-263-Lot"]
            .flatMap((k) => fields.get(k) ?? [])
            .filter((s) => /^\d{8}$/.test(s)),
        ),
      ),
      description: [
        new Set(deadlines).size > 1 ? "Různé lhůty částí, uvedena poslední." : "",
        first("BT-24-Procedure"),
        ...(fields.get("BT-21-Lot") ?? []),
      ]
        .join(" ")
        .trim()
        .slice(0, 3500),
      url: "https://www.uvo.gov.sk/vyhladavanie/vyhladavanie-zakaziek/detail/" + id,
    });
  }
  return rows;
}
export function crzChanges(zip: Uint8Array, rows: Map<string, Renewal>) {
  const files = unzipSync(zip, { filter: (f) => /\.xml$/i.test(f.name) && f.originalSize < 100000000 });
  const parser = new XMLParser({ parseTagValue: false, processEntities: false });
  if (!Object.keys(files).length) throw Error("Chybí XML v archivu CRZ");
  for (const v of Object.values(files)) {
    const records = parser.parse(strFromU8(v)).zmluvy?.zmluva;
    if (!records) throw Error("Neznámý formát CRZ");
    for (const c of [records].flat()) {
      if (!/^\d+$/.test(c.ID)) continue;
      const id = "crz-" + c.ID;
      rows.delete(id);
      const title = String(c.predmet || c.nazov).slice(0, 600),
        info = identify(title);
      if (c.stav !== "2" || !c.ico1 || !c.ico || !/^20\d\d-\d\d-\d\d$/.test(c.datum_platnost_do) || !c.zs1 || !c.zs2)
        continue;
      if (!info.product && !/licenc|informačn[ýé] systém|kybernet|softvér/i.test(title)) continue;
      rows.set(id, {
        id,
        country: "SK",
        title,
        buyer: c.zs1,
        ico: c.ico1,
        supplier: c.zs2,
        url: "https://www.crz.gov.sk/zmluva/" + c.ID + "/",
        amount: c.suma_zmluva ? Number(c.suma_zmluva) : null,
        currency: "EUR",
        published: c.datum_zverejnene?.slice(0, 10) ?? null,
        ...info,
        end: c.datum_platnost_do,
        confidence: "ověřit",
        evidence: "CRZ · platnost smlouvy do " + c.datum_platnost_do,
        related: 0,
      });
    }
  }
}
