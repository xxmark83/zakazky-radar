// Batch worker. Pouze veřejné podklady uložené v adresáři pro import, žádné soukromé soubory týmu.
import { existsSync, renameSync, readFileSync, writeFileSync, statSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { z } from "zod";
import { toDocs } from "../lib/docs";
import { iso, datedEvidence } from "../lib/renewals";

import { registryFiles, type Link } from "../lib/registry-files";
import type { Page } from "../lib/attachments";
const target = "data/attachments.json";
const config = { timeout: 45000, maxBuffer: 16000000 };
function extract(entry: Link, bytes: Uint8Array) {
  const rows: Page[] = [];
  for (const d of toDocs(entry.file, "public", bytes)) {
    const pages =
      "pdf" in d
        ? execFileSync("pdftotext", ["-l", "60", "-", "-"], { ...config, input: Buffer.from(d.pdf, "base64") })
            .toString()
            .replace(/\f$/, "")
            .split("\f")
        : [d.text];
    for (const [i, raw] of pages.entries()) {
      let text = raw;
      if ("pdf" in d && raw.trim().length < 30 && process.env.RADAR_OCR) {
        const page = String(i + 1);
        const image = execFileSync("pdftoppm", ["-singlefile", "-f", page, "-l", page, "-scale-to", "2200", "-png", "-"], {
          ...config,
          input: Buffer.from(d.pdf, "base64"),
        });
        text = execFileSync("tesseract", ["stdin", "stdout", "-l", process.env.RADAR_OCR], {
          ...config,
          input: image,
        }).toString();
      }
      if (text.trim())
        rows.push({
          version: entry.version,
          id: entry.id,
          name: d.name,
          url: entry.url,
          page: i + 1,
          text: text.trim().slice(0, 60000),
        });
    }
  }
  return rows;
}
function write(rows: Page[], seen: Record<string, string>) {
  writeFileSync(target + ".tmp", JSON.stringify({ updated: iso(), rows, seen }));
  renameSync(target + ".tmp", target);
  console.log(rows.length + " částí podkladů");
}
const prev: { rows: Page[]; seen?: Record<string, string> } = existsSync(target)
  ? JSON.parse(readFileSync(target, "utf8"))
  : { rows: [] };
async function scan() {
  const source = JSON.parse(readFileSync("data/smlouvy-it.json", "utf8"));
  const keys = (process.env.PRO_DOCUMENT_TERMS ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  if (!keys.length) throw Error("Zadej hledané produkty do PRO_DOCUMENT_TERMS");
  const links = registryFiles(source.contracts, keys);
  const limit = z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .parse(process.env.PRO_DOCUMENT_LIMIT ?? 10);
  const key = (entry: { id: string; version?: number; url: string }) => JSON.stringify([entry.id, entry.version, entry.url]);
  const active = new Set(links.map(key));
  const seen = Object.fromEntries(Object.entries(prev.seen ?? {}).filter(([k]) => active.has(k)));
  const keep = new Set(Object.keys(seen));
  // Bez verze jsou jen výslovně vložené podklady správce.
  let rows = prev.rows.filter((r) => !r.version || keep.has(key(r)));
  const expire = iso(new Date(Date.now() - 30 * 86400000));
  const pending = links.filter((l) => !seen[key(l)] || seen[key(l)] <= expire).slice(0, limit);
  if (!links.length && !prev.seen) throw Error("Chybí smlouvy s odkazy na přílohy.");
  let failures = 0;
  let attempted = 0;
  for (const [i, entry] of pending.entries()) {
    attempted++;
    if (i) await new Promise((r) => setTimeout(r, 3000));
    try {
      const res = await fetch(entry.url, {
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: { "User-Agent": "zakazky-radar (kontakt pres GitHub xxmark83)" },
      });
      if (!res.ok) {
        if (res.status === 404 || res.status === 410) {
          rows = rows.filter((r) => key(r) !== key(entry));
          seen[key(entry)] = iso();
          continue;
        }
        if (res.status === 429 || res.status === 403) {
          failures++;
          break;
        }
        throw Error("HTTP " + res.status);
      }
      if (!res.body || Number(res.headers.get("content-length")) > 15000000) throw Error("Velikost");
      let size = 0;
      const chunks: Uint8Array[] = [];
      for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.byteLength;
        if (size > 15000000) throw Error("Velikost");
        chunks.push(chunk);
      }
      const pages = extract(entry, Buffer.concat(chunks));
      if (!pages.length) throw Error("Bez čitelného obsahu");
      const snippets = pages.flatMap((p) => datedEvidence(p.text).map((text) => ({ ...p, text })));
      rows = rows.filter((r) => key(r) !== key(entry)).concat(snippets);
      seen[key(entry)] = iso();
    } catch {
      failures++;
      console.warn(entry.id, "Přílohu nelze načíst");
    }
  }
  const stale = new Set(Object.keys(seen).filter((k) => seen[k] <= expire));
  rows = rows.filter((r) => !r.version || !stale.has(key(r)));
  if (failures && failures === attempted) throw Error("Žádná z příloh se nenačetla");
  console.log("Zpracováno", attempted - failures, "z", links.length, "chyb", failures);
  write(rows, seen);
}
function manual() {
  const root = realpathSync(process.argv[2] || "public-input");
  const list = z
    .array(z.object({ id: z.string().min(1), file: z.string().min(1), url: z.url({ protocol: /^https?$/ }) }))
    .max(5000)
    .parse(JSON.parse(readFileSync(resolve(root, "index.json"), "utf8")));
  const rows: { id: string; name: string; url: string; page: number; text: string }[] = [];

  for (const entry of list) {
    const path = realpathSync(resolve(root, entry.file));
    if (!path.startsWith(root + sep) || statSync(path).size > 15000000) throw Error("Soubor mimo limit");
    const bytes = readFileSync(path);

    rows.push(...extract(entry, bytes));
  }
  write([...rows, ...prev.rows.filter((r) => r.version)], prev.seen ?? {});
}
if (process.argv[2] === "--registry")
  scan().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
else manual();
