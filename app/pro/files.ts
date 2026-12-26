import type { Deal } from "@/lib/business";
import { price } from "@/lib/business";
import { makeDocx, type Block } from "@/lib/docx";

export const money = (x: number) => x.toLocaleString("cs-CZ", { maximumFractionDigits: 2 }) + " Kč";
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 15000);
}
export async function sheet(rows: (string | number)[][], name: string) {
  const { default: write } = await import("write-excel-file/browser");
  const widths = rows[0].map((_, i) => ({ width: Math.min(68, Math.max(14, ...rows.map((r) => String(r[i]).length + 3))) }));
  await write(
    rows.map((row, i) =>
      row.map((value) => (typeof value === "number" ? value : { value, fontWeight: i ? undefined : ("bold" as const) })),
    ),
    { columns: widths },
  ).toFile(name + ".xlsx");
}
export function publicRows(d: Deal): (string | number)[][] {
  const q = d.quote,
    result = q && price(q);
  if (!q || !result || !d.approved) throw Error("Nabídka potřebuje platnou, schválenou kalkulaci.");
  return [
    ["Odběratel", d.buyer],
    ["Zakázka", d.title],
    ["Platnost do", q.valid],
    ["Produkt / SKU", "Počet"],
    ...q.lines.map((l) => [l.sku, l.qty]),
    ["Celkem bez DPH (Kč)", result.total],
  ];
}
export function word(deals: Deal[]) {
  const blocks: Block[] = deals.flatMap((d) => [
    { h1: "Cenová nabídka" },
    ...publicRows(d).map((r) => ({ p: r.join("    ") })),
  ]);
  download(makeDocx(blocks), "Nabidky.docx");
}
export async function loadRows(file: File) {
  if (file.size > 5000000) throw Error("Maximálně 5 MB.");
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import("read-excel-file/browser");
    return (await readSheet(file)).map((row) => row.map((v) => String(v ?? "").trim()));
  }
  return (await file.text())
    .trim()
    .split(/\r?\n/)
    .map((s) => s.split(/[;\t]/).map((v) => v.trim()));
}
