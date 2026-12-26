import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { bulletin, crzChanges } from "../lib/slovakia";
import { iso, isIt, type Renewal } from "../lib/renewals";
import type { Tender } from "../lib/types";
const load = (file: string) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { rows: [] });
function save(file: string, obj: unknown) {
  writeFileSync(file + ".tmp", JSON.stringify(obj));
  renameSync(file + ".tmp", file);
}
async function get(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw Error(url + " HTTP " + r.status);
  return r;
}
async function uvo() {
  const file = "data/uvo.json",
    prev = load(file);
  const list = await (
    await get("https://data.slovensko.sk/datasets/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        language: "sk",
        page: 1,
        pageSize: 30,
        queryText: "Vestník",
        orderBy: "modified",
        filters: {},
        requiredFacets: [],
      }),
    })
  ).json();
  const rows = new Map<string, Tender>(prev.rows.map((r: Tender) => [r.id, r]));
  const sources: string[] = [];
  for (const item of list.items.reverse()) {
    if (item.publisherId !== "https://data.gov.sk/id/legal-subject/31797903") continue;
    const link = item.distributions.find((v: { format: string }) => v.format.endsWith("/JSON"))?.downloadUrl;
    if (!link?.startsWith("https://data.slovensko.sk/download?id=")) continue;
    sources.push(link);
    if (prev.sources?.includes(link)) continue;
    const b = await (await get(link)).json();
    for (const t of bulletin(b)) {
      if ((rows.get(t.id)?.published ?? "") <= t.published!) rows.set(t.id, t);
    }
  }
  if (!sources.length) throw Error("Katalog nevrátil vestníky ÚVO");
  save(file, {
    updated: iso(),
    sources,
    rows: [...rows.values()].filter((r) =>
      r.deadline ? r.deadline >= iso() : (r.published ?? "") >= iso(new Date(Date.now() - 365 * 86400000)),
    ),
  });
}
async function crz() {
  const file = "data/crz.json",
    prev = load(file);
  const rows = new Map<string, Renewal>(prev.rows.filter((r: Renewal) => isIt(r.title)).map((r: Renewal) => [r.id, r]));
  const yesterday = iso(new Date(Date.now() - 86400000));
  const initialDays = Number(process.env.PRO_CRZ_DAYS ?? 7);
  if (!Number.isInteger(initialDays) || initialDays < 1 || initialDays > 30)
    throw Error("PRO_CRZ_DAYS musí být celé číslo od 1 do 30.");
  let day = prev.updated
    ? iso(new Date(Date.parse(prev.updated) + 86400000))
    : iso(new Date(Date.now() - initialDays * 86400000));
  const from = prev.from ?? day;
  for (let i = 0; i < 30 && day <= yesterday; i++) {
    if (i) await new Promise((r) => setTimeout(r, 2300));
    const zip = await get("https://www.crz.gov.sk/export/" + day + ".zip");
    crzChanges(new Uint8Array(await zip.arrayBuffer()), rows);
    save(file, { updated: day, from, rows: [...rows.values()].filter((r) => r.end >= iso()) });
    day = iso(new Date(Date.parse(day) + 86400000));
  }
}
const tasks = process.argv[2] === "uvo" ? [uvo] : process.argv[2] === "crz" ? [crz] : [uvo, crz];
for (const run of tasks)
  run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
