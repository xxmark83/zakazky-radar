import { createPortal } from "react-dom";
import { useState } from "react";
import { iso } from "@/lib/renewals";
import { price, type Quote, type Deal, type Context } from "@/lib/business";
import { loadRows, sheet, word, publicRows, money } from "./files";
export function QuotePanel({ deal, save, ctx }: { deal: Deal; save: (d: Deal) => void; ctx: Context }) {
  const [q, set] = useState<Quote>(
    deal.quote ?? {
      currency: "CZK",
      rate: 1,
      valid: "",
      work: 0,
      margin: Math.max(20, ctx.minimumMargin ?? 0),
      minimum: Math.max(15, ctx.minimumMargin ?? 0),
      lines: [{ sku: "", cost: 0, qty: 1 }],
    },
  );
  const [message, msg] = useState("");
  const result = q.margin < (ctx.minimumMargin ?? 0) ? null : price(q),
    saved = JSON.stringify(q) === JSON.stringify(deal.quote);
  const approved = result && saved && deal.approved;
  const [offers, setOffers] = useState<Record<string, { file: string; cost: number }[]>>({});
  const change = (i: number, patch: Partial<Quote["lines"][number]>) =>
    set({ ...q, lines: q.lines.map((l, j) => (i === j ? { ...l, ...patch } : l)) });
  async function load(files: File[]) {
    try {
      if (!files.length) return;
      const all = new Map<string, { file: string; cost: number }[]>(),
        lines: Quote["lines"] = [];
      for (const f of files) {
        const [header, ...rows] = await loadRows(f);
        if (!header || header.slice(0, 3).join(";").toLowerCase() !== "sku;pocet;cena" || !rows.length || rows.length > 500)
          throw Error("Použij šablonu s 1 až 500 řádky.");
        const seen = new Set<string>();
        for (const row of rows) {
          const [sku, n, c] = row,
            qty = Number(n),
            cost = Number(c?.replace(",", "."));
          if (!sku || seen.has(sku) || !(cost > 0) || !Number.isFinite(cost) || !(qty > 0) || !Number.isInteger(qty))
            throw Error("Chyba nebo duplicitní SKU v " + f.name);
          seen.add(sku);
          const line = lines.find((l) => l.sku === sku);
          if (line && line.qty !== qty) throw Error("Rozdílná množství pro " + sku);
          if (!line) lines.push({ sku, qty, cost });
          all.set(sku, [...(all.get(sku) ?? []), { file: f.name, cost }]);
        }
      }
      setOffers(Object.fromEntries(all));
      set({ ...q, valid: "", imported: true, listValid: undefined, lines });
      msg("Načteno. Zkontroluj položky, platnost a měnu všech ceníků.");
    } catch (e) {
      msg((e as Error).message);
    }
  }
  return (
    <div className="pr-stack">
      <h3>CyberQuote</h3>
      {!!ctx.minimumMargin && <p>Minimální marže firmy · {ctx.minimumMargin} %</p>}
      <p>
        Interní náklady bez DPH. Nahráním nahradíš rozepsané položky. Více ceníků porovnávej ve stejné měně a na stejné
        období.
      </p>
      <div className="pr-toolbar">
        <button
          onClick={() =>
            sheet(
              [
                ["SKU", "pocet", "cena"],
                ["Licence na 12 měsíců", 1000, 200],
              ],
              "Cenik",
            )
          }
        >
          Šablona XLSX
        </button>
        <input
          aria-label="Ceníky"
          type="file"
          multiple
          accept=".csv,.xlsx"
          onChange={(e) => load(Array.from(e.target.files ?? []))}
        />
      </div>
      {message && <p role="status">{message}</p>}
      {q.lines.map((l, i) => (
        <div className="pr-grid" key={i}>
          <label>
            SKU / produkt a období
            <input value={l.sku} onChange={(e) => change(i, { sku: e.target.value })} />
          </label>
          <label>
            Počet
            <input type="number" min={1} value={l.qty || ""} onChange={(e) => change(i, { qty: +e.target.value })} />
          </label>
          <label>
            Nákup / ks ({q.currency})
            <input
              type="number"
              min="0"
              step="0.01"
              value={l.cost || ""}
              onChange={(e) => change(i, { cost: +e.target.value })}
            />
          </label>
          {Object.hasOwn(offers, l.sku) && (
            <label>
              Distributor
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) change(i, { cost: +e.target.value });
                }}
              >
                <option value="">Porovnat</option>
                {offers[l.sku].map((o, j) => (
                  <option key={j} value={o.cost}>
                    {o.file} · {o.cost}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button disabled={q.lines.length === 1} onClick={() => set({ ...q, lines: q.lines.filter((_, j) => j !== i) })}>
            Odebrat řádek
          </button>
        </div>
      ))}
      <div>
        <button onClick={() => set({ ...q, lines: [...q.lines, { sku: "", qty: 1, cost: 0 }] })}>+ Položka</button>
      </div>
      <div className="pr-grid">
        <label>
          Měna
          <select
            value={q.currency}
            onChange={(e) =>
              set({ ...q, currency: e.target.value as Quote["currency"], rate: e.target.value === "CZK" ? 1 : 0 })
            }
          >
            <option>CZK</option>
            <option>EUR</option>
          </select>
        </label>
        {(["rate", "work", "minimum", "margin"] as const).map((field, i) => (
          <label key={field}>
            {["Kurz do Kč", "Práce a podpora (Kč)", "Min. marže (%)", "Marže (%)"][i]}
            <input
              type="number"
              step="any"
              min={0}
              disabled={i === 0 && q.currency === "CZK"}
              value={Number.isFinite(q[field]) ? q[field] : ""}
              onChange={(e) => set({ ...q, [field]: e.target.valueAsNumber })}
            />
          </label>
        ))}
        {q.currency === "EUR" && (
          <label>
            Datum kurzu
            <input
              type="date"
              max={iso()}
              value={q.rateDate ?? ""}
              onChange={(e) => set({ ...q, rateDate: e.target.value || undefined })}
            />
          </label>
        )}
        <label>
          Platnost ceníku {q.imported ? "(povinná)" : "(pokud má limit)"}
          <input
            type="date"
            value={q.listValid ?? ""}
            onChange={(e) => set({ ...q, listValid: e.target.value || undefined })}
          />
        </label>
        <label>
          Platnost nabídky
          <input type="date" min={iso()} value={q.valid} onChange={(e) => set({ ...q, valid: e.target.value })} />
        </label>
      </div>
      {result ? (
        <div className="pr-kpi">
          <div>
            Náklady<b>{money(result.cost)}</b>
          </div>
          <div>
            Prodej bez DPH<b>{money(result.total)}</b>
          </div>
          <div>
            Hrubý zisk<b>{money(result.profit)}</b>
          </div>
        </div>
      ) : (
        <p className="warn">
          Doplň SKU, počet, náklady, kurz s datem a platnost nabídky v mezích ceníku. Marže musí dosáhnout minima a být nižší
          než 100 %.
        </p>
      )}
      <div className="pr-toolbar">
        <button
          disabled={!result || !!saved || ctx.role === "read"}
          onClick={() => save({ ...deal, quote: q, approved: undefined })}
        >
          Uložit kalkulaci
        </button>
        {result && saved && !approved && ["admin", "review"].includes(ctx.role) && (
          <button className="primary" onClick={() => save({ ...deal, approved: ctx.user })}>
            Schválit cenu
          </button>
        )}
        {approved && (
          <>
            <b>Schválil {approved}</b>
            <button onClick={() => word([deal])}>Word</button>
            <button onClick={() => sheet(publicRows(deal), "Nabidka")}>Excel</button>
            <button onClick={() => window.print()}>Tisk / PDF</button>
          </>
        )}
      </div>
      {approved &&
        createPortal(
          <div className="pr-print">
            <h2>Cenová nabídka</h2>
            {publicRows(deal).map((r, i) => (
              <p key={i}>{r.join("   ")}</p>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
