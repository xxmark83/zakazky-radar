// Batch worker. Pouze veřejné podklady uložené v adresáři pro import, žádné soukromé soubory týmu.
import { readFileSync, writeFileSync, statSync, realpathSync } from "node:fs";
import { resolve, sep } from "node:path";
import { execFileSync } from "node:child_process";
import { z } from "zod";
import { toDocs } from "../lib/docs";
import { iso } from "../lib/renewals";

const root = realpathSync(process.argv[2] || "public-input");
const list = z
  .array(z.object({ id: z.string().min(1), file: z.string().min(1), url: z.url({ protocol: /^https?$/ }) }))
  .max(5000)
  .parse(JSON.parse(readFileSync(resolve(root, "index.json"), "utf8")));
const rows: { id: string; name: string; url: string; page: number; text: string }[] = [];
const config = { timeout: 45000, maxBuffer: 16000000 };
for (const entry of list) {
  const path = realpathSync(resolve(root, entry.file));
  if (!path.startsWith(root + sep) || statSync(path).size > 15000000) throw Error("Soubor mimo limit");
  const bytes = readFileSync(path);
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
        rows.push({ id: entry.id, name: d.name, url: entry.url, page: i + 1, text: text.trim().slice(0, 60000) });
    }
  }
}
writeFileSync("data/attachments.json", JSON.stringify({ updated: iso(), rows }));
console.log(rows.length + " částí podkladů");
