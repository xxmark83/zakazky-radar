import { useState, useEffect } from "react";
import type { Context } from "@/lib/business";
export function Vault({ ctx }: { ctx: Context }) {
  const [rows, set] = useState<{ id: string; name: string; author: string }[]>([]);
  const [note, msg] = useState("");
  const refresh = () =>
    fetch("/api/pro/files")
      .then((r) => r.json())
      .then((r) => {
        if (!r.files) throw Error();
        set(r.files);
      })
      .catch(() => msg("Úložiště není dostupné."));
  useEffect(() => {
    refresh();
  }, []);
  async function upload(f?: File, id?: string) {
    if (!f && !id) return;
    if (f && f.size > 3000000) return msg("Maximálně 3 MB.");
    if (!confirm(f ? "Uložit soubor pro všechny členy týmu?" : "Smazat soubor z týmové databáze?")) return;
    const body = new FormData();
    if (f) body.append("file", f);
    try {
      const r = await fetch("/api/pro/files" + (id ? "?remove=" + id : ""), {
        method: "POST",
        headers: { "x-pro-action": "file" },
        body,
      });
      if (!r.ok) throw Error();
      msg("Hotovo");
      await refresh();
    } catch {
      msg("Operace se souborem se nezdařila.");
    }
  }
  return (
    <section className="pr-card pr-stack">
      <h2>Týmové soubory</h2>
      <p>Členové týmu mohou stáhnout uložené soubory. PDF, DOCX, XLSX a TXT do 3 MB.</p>
      {ctx.role !== "read" && (
        <input type="file" accept=".pdf,.docx,.xlsx,.txt" onChange={(e) => upload(e.target.files?.[0])} />
      )}
      {note}
      {rows.map((r) => (
        <div key={r.id} className="pr-toolbar">
          <a href={"/api/pro/files?id=" + r.id}>{r.name}</a> {r.author}{" "}
          {ctx.role === "admin" && <button onClick={() => upload(undefined, r.id)}>Smazat</button>}
        </div>
      ))}
    </section>
  );
}
export function Billing() {
  const [msg, set] = useState("");
  async function open(plan: string) {
    try {
      const r = await fetch("/api/pro/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const data = await r.json();
      if (!r.ok) throw Error(data.error);
      location.assign(data.url);
    } catch (e) {
      set((e as Error).message);
    }
  }
  return (
    <section>
      <h3>Předplatné a faktury</h3>
      <div className="pr-toolbar">
        {["Starter", "Professional", "Business", "portal"].map((p) => (
          <button key={p} onClick={() => open(p)}>
            {p === "portal" ? "Správa ve Stripe" : p}
          </button>
        ))}
      </div>
      {msg}
    </section>
  );
}
