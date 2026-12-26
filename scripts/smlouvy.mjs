// Registr smluv (smlouvy.gov.cz): smlouvy veřejných institucí nad 50 tis. Kč – i ty uzavřené bez soutěže.
// Pro průzkum trhu a profil konkurenta: kdo komu prodal CRM, portál, e-learning nebo jiný software a za kolik.
// Otevřená data jsou denní a měsíční XML. Ukládáme jen smlouvy z IT podle slov v předmětu
// a jen smluvní strany s IČO (bez fyzických osob a jmen schvalujících).
//
// node scripts/smlouvy.mjs                  – posledních 7 dní (denní výpisy), každé ráno
// node scripts/smlouvy.mjs 2025-01 2026-10  – rozsah měsíců (první naplnění)
import { existsSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { Readable } from "node:stream";

const OUT = "data/smlouvy-it.json";
const CHECKPOINT = "data/.smlouvy-progress.json";
const UA = "zakazky-radar (verejne zakazky, kontakt pres GitHub xxmark83)";
const KEEP_MONTHS = 60;
// slova v předmětu smlouvy, podle kterých poznáme IT (malými písmeny, bez diakritiky)
const IT = [
  "vmware",
  "veeam",
  "autodesk",
  "microsoft",
  "o365",
  "m365",
  "adobe",
  "office 365",
  "oracle",
  "citrix",
  "zabbix",
  "arcgis",
  "virtualiz",
  "endpoint",
  " edr ",
  " xdr ",
  "crm",
  "portal",
  "e-learning",
  "elearning",
  "lms",
  "helpdesk",
  "service desk",
  "servicedesk",
  "informacni system",
  "informacniho systemu",
  "software",
  "softwar",
  "aplikac",
  "webov",
  "web ",
  "saas",
  "cloud",
  "licenc",
  "ict",
  "it sluz",
  "it podpor",
  "spisov", // spisová služba
  "databaz",
  "digitaliz",
  "kybernet", // kybernetická bezpečnost
  "kyberbezpec",
  "nis2",
  "siem",
  "antivir",
  "eset",
  "fortigate",
  "fortinet",
  "bitdefender",
  "crowdstrike",
  "sentinelone",
  "sophos",
  "withsecure",
  "trellix",
  "kaspersky",
  "defender for endpoint",
  "scorm",
  "moodle",
  "firewall",
  "penetracni",
  "zranitelnost",
];

const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s) =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (_, e) =>
    e[0] === "#"
      ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)))
      : (ENT[e] ?? `&${e};`),
  );
const tag = (x, name) => {
  const m = x.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]).trim() : "";
};

function contract(z) {
  const removed = { id: "rs-" + tag(z, "idSmlouvy"), version: Number(tag(z, "idVerze")), removed: true };
  if (!/^rs-\d+$/.test(removed.id) || !Number.isSafeInteger(removed.version) || removed.version <= 0)
    throw Error("Neplatné ID záznamu");
  if (tag(z, "platnyZaznam") === "0") return removed;
  const subject = tag(z, "predmet");
  const f = ` ${fold(subject)} `;
  if (!IT.some((w) => f.includes(w))) return removed;
  const buyer = z.match(/<subjekt>([\s\S]*?)<\/subjekt>/)?.[1] ?? "";
  const parties = [...z.matchAll(/<smluvniStrana>([\s\S]*?)<\/smluvniStrana>/g)]
    .map((m) => ({ name: tag(m[1], "nazev"), ico: tag(m[1], "ico") }))
    .filter((p) => p.ico && p.name); // bez IČO = fyzická osoba, neukládáme
  if (!parties.length) return removed;
  const files = [...z.matchAll(/<priloha(?:\s[^>]*)?>([\s\S]*?)<\/priloha>/g)]
    .map((m) => tag(m[1], "odkaz"))
    .filter((url) => /^https:\/\/smlouvy\.gov\.cz\/smlouva\/soubor\/\d+\//.test(url))
    .slice(0, 20);
  const value = Number(tag(z, "hodnotaBezDph")) || (Number(tag(z, "hodnotaVcetneDph")) || 0) / 1.21 || null;
  return {
    id: `rs-${tag(z, "idSmlouvy")}`,
    version: Number(tag(z, "idVerze")) || 0,
    title: subject.slice(0, 600),
    basis: tag(z, "hodnotaBezDph") ? "net" : "estimated",
    buyer: tag(buyer, "nazev"),
    buyerIco: tag(buyer, "ico") || null,
    published: tag(z, "datumUzavreni") || tag(z, "casZverejneni").slice(0, 10) || null,
    winners: parties.map((p) => p.name),
    winnerIco: parties.map((p) => p.ico),
    value: value ? Math.round(value) : null,
    currency: tag(z, "mena") || "CZK",
    url: tag(z.replace(/<priloha[\s>][\s\S]*?<\/priloha>/g, ""), "odkaz"),
    ...(files.length ? { files } : {}),
  };
}

// výpis čteme proudem po záznamech <zaznam>…</zaznam>
async function dump(url, merged) {
  const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(600_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = new Map();
  let buf = "";
  let n = 0;
  for await (const chunk of Readable.fromWeb(res.body).setEncoding("utf8")) {
    buf += chunk;
    let end;
    while ((end = buf.indexOf("</zaznam>")) >= 0) {
      const start = buf.lastIndexOf("<zaznam>", end);
      if (start < 0) throw Error("Neplatný formát výpisu");
      const z = buf.slice(start, end + 9);
      buf = buf.slice(end + 9);
      n++;
      const c = contract(z);
      if (!c.removed || merged.has(c.id) || rows.has(c.id)) {
        if ((rows.get(c.id)?.version ?? -1) <= c.version) rows.set(c.id, c);
      }
    }
  }
  if (!n || buf.includes("<zaznam>") || !/<\/[\w:.-]+>\s*$/.test(buf)) throw Error("Prázdný nebo nedokončený výpis");
  console.log(url, n, "smluv,", rows.size, "změn IT");
  return rows.values();
}
const day = (d) => d.toISOString().slice(0, 10);
const today = new Date();
const currentMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
const month = (offset) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + offset, 1));
const args = process.argv.slice(2);
const history = args[0] === "--history";
const jobs = [];
if (history) {
  for (let i = -KEEP_MONTHS; i < 0; i++) jobs.push(day(month(i)).slice(0, 7));
  for (let d = currentMonth; day(d) < day(today); d = new Date(+d + 86400000)) jobs.push(day(d));
} else if (args.length) {
  if (args.length > 2 || !args.every((a) => /^20\d\d-(0[1-9]|1[0-2])$/.test(a)) || args[0] > args.at(-1))
    throw Error("Očekávám období RRRR-MM [RRRR-MM]");
  for (let d = new Date(args[0] + "-01"); day(d).slice(0, 7) <= args.at(-1); d.setUTCMonth(d.getUTCMonth() + 1))
    jobs.push(day(d).slice(0, 7));
} else {
  for (let i = 7; i >= 1; i--) jobs.push(day(new Date(+today - i * 86400000)));
}
function store(path, data) {
  writeFileSync(path + ".tmp", JSON.stringify(data));
  renameSync(path + ".tmp", path);
}
const read = (path) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null);
const snapshot = read(OUT);
const partial = history ? read(CHECKPOINT) : null;
// Dílčí stav se nepoužívá jako živý zdroj. Po změně měsíce běží nová sada.
const resume = partial?.first === jobs[0] && partial?.last?.length === 7 && jobs.includes(partial.last);
const merged = new Map((history ? (resume ? partial.rows : []) : (snapshot?.contracts ?? [])).map((c) => [c.id, c]));
for (const key of jobs) {
  if (resume && key <= partial.last) continue;
  const url = "https://data.smlouvy.gov.cz/dump_" + key.replaceAll("-", "_") + ".xml";
  let rows;
  for (let i = 0; i < 3; i++) {
    try {
      rows = await dump(url, merged);
      break;
    } catch (e) {
      if (i === 2) throw Error(key + " · " + e.message);
      await new Promise((resolve) => setTimeout(resolve, 2000 * (i + 1)));
    }
  }
  for (const c of rows) if ((merged.get(c.id)?.version ?? -1) <= c.version) merged.set(c.id, c);
  if (history && key.length === 7) store(CHECKPOINT, { first: jobs[0], last: key, rows: [...merged.values()] });
}
const cutoff = day(month(-KEEP_MONTHS));
const contracts = [...merged.values()]
  .filter(
    (c) =>
      !c.removed &&
      (!c.published ||
        c.published >= cutoff ||
        [...c.title.matchAll(/\b20\d{2}\b/g)].some((m) => Number(m[0]) >= today.getUTCFullYear())),
  )
  .sort((a, b) => (b.published ?? "").localeCompare(a.published ?? ""));
if (!contracts.length && snapshot?.contracts?.length) throw Error("Prázdný import, zachovávám poslední stav");
store(OUT, {
  updated: !args.length || history ? today.toISOString() : (snapshot?.updated ?? null),
  historyFrom: history ? cutoff : snapshot?.historyFrom,
  contracts,
});
if (history) rmSync(CHECKPOINT, { force: true });
console.log("Hotovo:", contracts.length, "IT smluv");
