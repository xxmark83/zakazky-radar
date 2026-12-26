import { useState } from "react";
import { iso, daysTo, expiry } from "@/lib/renewals";
import { answers, matchEvidence, type Proof, type Context } from "@/lib/business";
import { extractFiles, type ExtractedDoc } from "@/lib/extract";
import { sheet, loadRows } from "./files";

export function Trust({ ctx, proofs, save }: { ctx: Context; proofs: Proof[]; save: (p: Proof[]) => Promise<boolean> }) {
  const [questionnaire, setQuestions] = useState("");
  const [docs, setDocs] = useState<ExtractedDoc[]>([]);
  const [term, search] = useState("");
  const [message, msg] = useState("");
  const [item, setItem] = useState({ name: "", valid: "", question: "", answer: "", source: "" });
  const reviewer = ["admin", "review"].includes(ctx.role);
  const matches = answers(questionnaire, proofs);
  const update = (p: Proof) => save(proofs.map((old) => (p.id === old.id ? p : old)));
  return (
    <div className="pr-stack">
      <section className="pr-card pr-stack">
        <h2>Doklady a odpovědi</h2>
        <p>Tým sdílí uložené odpovědi a odkazy. Obsah nahraných příloh se zpracuje jen v tomto okně.</p>
        <div className="pr-grid">
          <label>
            Dokument / verze
            <input value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} />
          </label>
          <label>
            Platí do (nepovinné)
            <input type="date" value={item.valid} onChange={(e) => setItem({ ...item, valid: e.target.value })} />
          </label>
          <label>
            Zdroj a strana
            <input value={item.source} onChange={(e) => setItem({ ...item, source: e.target.value })} />
          </label>
        </div>
        <label>
          Otázka nebo požadavek
          <input value={item.question} onChange={(e) => setItem({ ...item, question: e.target.value })} />
        </label>
        <label>
          Odpověď podle dokladu
          <textarea value={item.answer} onChange={(e) => setItem({ ...item, answer: e.target.value })} />
        </label>
        <div>
          <button
            className="primary"
            disabled={ctx.role === "read" || ![item.source, item.name, item.question, item.answer].every((x) => x.trim())}
            onClick={async () => {
              if (await save([{ ...item, id: crypto.randomUUID(), confirmed: false }, ...proofs]))
                setItem({ name: "", valid: "", question: "", answer: "", source: "" });
            }}
          >
            Uložit ke kontrole
          </button>
        </div>
        {proofs.map((p) => (
          <article key={p.id}>
            <strong>
              {p.name} · {p.question}
            </strong>
            <p>{p.answer}</p>
            <p>
              {p.source} · {p.confirmed ? "Schválil " + (p.approver || "tým") : "Čeká na schválení"}{" "}
              {p.valid && " · " + p.valid}
            </p>
            {p.valid && daysTo(p.valid) <= 30 && (
              <div className="warn">{p.valid < iso() ? "Platnost skončila" : "Platnost končí do 30 dnů"}</div>
            )}
            <div className="pr-toolbar">
              {reviewer && (
                <button onClick={() => update({ ...p, confirmed: !p.confirmed })}>
                  {p.confirmed ? "Odvolat schválení" : "Schválit"}
                </button>
              )}
              {ctx.role !== "read" && (
                <button
                  onClick={() => {
                    if (confirm("Odstranit záznam?")) save(proofs.filter((x) => x.id !== p.id));
                  }}
                >
                  Odstranit
                </button>
              )}
            </div>
          </article>
        ))}
      </section>
      <section className="pr-card pr-stack">
        <h2>Bezpečnostní dotazník</h2>
        <p>
          Vlož otázky po řádcích nebo načti první sloupec XLSX bez záhlaví. Doplní se pouze jednoznačná shoda se schválenou
          platnou odpovědí.
        </p>
        <input
          aria-label="Dotazník XLSX"
          type="file"
          accept=".xlsx,.txt,.csv"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f)
              try {
                setQuestions(
                  (await loadRows(f))
                    .slice(0, 500)
                    .map((r) => r[0])
                    .join("\n"),
                );
              } catch {
                msg("Dotazník nelze přečíst.");
              }
          }}
        />
        <textarea aria-label="Otázky" value={questionnaire} onChange={(e) => setQuestions(e.target.value)} />
        {matches.map(({ question, proof }, i) => (
          <article key={i}>
            <strong>{question}</strong>
            <p>
              {proof ? proof.answer + " — " + proof.name + ", " + proof.source : "Ověřit · chybí jednoznačný platný doklad"}
            </p>
          </article>
        ))}
        {!!matches.length && (
          <button
            onClick={() =>
              sheet(
                [
                  ["Otázka", "Odpověď", "Doklad", "Zdroj"],
                  ...matches.map((r) => [
                    r.question,
                    r.proof?.answer ?? "OVĚŘIT",
                    r.proof?.name ?? "",
                    r.proof?.source ?? "",
                  ]),
                ],
                "Dotaznik",
              )
            }
          >
            Exportovat dotazník XLSX
          </button>
        )}
      </section>
      <section className="pr-card pr-stack">
        <h2>Prohledat přílohy</h2>
        <p>PDF s textem, DOCX, XLSX a TXT. Zkontroluj také případné dodatky.</p>
        <input
          aria-label="Dokumenty"
          type="file"
          multiple
          accept=".txt,.pdf,.docx,.xlsx,.ods,.odt"
          onChange={async (e) => {
            const files = Array.from(e.target.files ?? []);
            if (files.reduce((a, f) => a + f.size, 0) > 30000000) return msg("Zvol nejvýše 30 MB.");
            msg("Čtu přílohy…");
            try {
              setDocs(await extractFiles(files));
              msg("");
            } catch {
              msg("Chyba zpracování");
            }
          }}
        />
        <label>
          Hledaný produkt nebo požadavek
          <input value={term} onChange={(e) => search(e.target.value)} />
        </label>
        {docs.map((d, i) => (
          <article key={i}>
            <strong>{d.name}</strong> {d.note}
            {term &&
              matchEvidence(term, d.text).map((m, j) => (
                <div key={j}>
                  <p>
                    {m.page} {m.text}
                  </p>
                  {expiry(m.text) && <p>Možný konec plnění {expiry(m.text)?.end} · ověř ve smlouvě</p>}
                  <button
                    onClick={() => {
                      setItem({
                        ...item,
                        name: d.name,
                        source: (d.name + " " + m.page).trim(),
                        answer: m.text,
                        question: item.question || term,
                      });
                      window.scrollTo(0, 0);
                    }}
                  >
                    Použít jako podklad
                  </button>
                </div>
              ))}
            {term && !matchEvidence(term, d.text).length && <p>Bez shody ve čitelném textu</p>}
          </article>
        ))}
        {message && <p role="status">{message}</p>}
      </section>
    </div>
  );
}
