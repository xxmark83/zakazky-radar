"use client";
import { windows, type Counts, type Watch, type Filters } from "@/lib/renewal-search";
import { Vault, Billing } from "./Services";
import { useEffect, useState } from "react";
import {
  approveChanges,
  boardSchema,
  price,
  stages,
  type Board,
  type Context,
  type Deal,
  type Snapshot,
} from "@/lib/business";
import { sourceKey, daysTo, iso, reminder, type Renewal } from "@/lib/renewals";
import type { ScoredTender } from "@/lib/types";
import { answers } from "@/lib/business";
import { QuotePanel } from "./Quote";
import { Trust } from "./Trust";
import { sheet, word, money, publicRows } from "./files";
import "./pro.css";

type Model = { ctx: Context; snapshot: Snapshot };
const sections = ["Obnovy", "Obchod", "CyberQuote", "TrustDesk", "Přehled"] as const;
type Section = (typeof sections)[number];
const init: Deal = {
  id: "",
  title: "",
  buyer: "",
  ico: "",
  country: "CZ",
  url: "",
  deadline: "",
  kind: "Signál",
  person: "",
  stage: "Prověřit",
  todo: "",
  due: "",
  verified: false,
  evidence: "",
  reason: "",
};
const key = (user: string) => "zr-pro-v1-" + user;
async function api(url: string, body?: object, signal?: AbortSignal) {
  const r = await fetch("/api/pro" + url, {
    cache: "no-store",
    signal,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await r.json();
  if (!r.ok || data.error) throw Error(data.error || "Chyba načtení");
  return data;
}
function Radar({
  startDeal,
  board,
  ctx,
  save,
}: {
  startDeal: (d: Deal) => void;
  board: Board;
  ctx: Context;
  save: (b: Board) => Promise<boolean>;
}) {
  const [query, q] = useState(""),
    [country, c] = useState(""),
    [days, n] = useState("365"),
    [start, page] = useState(0);
  const [synonyms, toggle] = useState(false);
  const [data, set] = useState<{
    rows: Renewal[];
    count: number;
    counts: Counts;
    cz: string | null;
    from: string | null;
    sk: string | null;
  } | null>(null);
  const params = { radar: "1", q: query, country, days, synonyms: synonyms ? "1" : "0" };
  const watches = board.watches ?? [];
  const labels: Record<Filters["days"], string> = {
    "90": "Do 90 dnů",
    "180": "Do 180 dnů",
    "365": "Do roka",
    "0": "Všechny termíny",
    year: "Pouze rok",
    conflict: "Rozpory",
  };
  const same = watches.find(
    (w) => w.q === query.trim() && w.country === country && w.days === days && w.synonyms === synonyms,
  );
  const apply = (w: Watch) => {
    q(w.q);
    c(w.country);
    n(w.days);
    toggle(w.synonyms);
    page(0);
  };
  const store = () =>
    save({
      ...board,
      watches: [
        ...watches,
        {
          owner: ctx.user,
          id: crypto.randomUUID(),
          q: query.trim(),
          country: country as Filters["country"],
          days: days as Filters["days"],
          synonyms,
          mail: false,
        },
      ],
    });
  async function exportRows() {
    try {
      const { rows, count } = await api("?" + new URLSearchParams({ ...params, export: "1" }));
      if (count > 1000) return msg("Zpřesni výběr na nejvýše 1 000 záznamů.");
      await sheet(
        [
          [
            "Odběratel",
            "IČO",
            "Země",
            "Předmět",
            "Produkt",
            "Počet",
            "Dodavatel",
            "Historická částka",
            "Měna",
            "Termín",
            "Rok",
            "Jistota",
            "Podklad",
            "Smlouva",
            "Příloha",
          ],
          ...rows.map((r: Renewal) => [
            r.buyer,
            r.ico,
            r.country,
            r.title,
            r.product,
            r.quantity ?? "",
            r.supplier,
            r.amount ?? "",
            r.currency,
            r.end,
            r.year ?? "",
            r.confidence,
            r.evidence,
            r.url,
            r.attachment ?? "",
          ]),
        ],
        "Obnovy",
      );
    } catch {
      msg("Nepodařilo se vytvořit export.");
    }
  }
  const [error, msg] = useState("");
  useEffect(() => {
    const ctrl = new AbortController();
    set(null);
    msg("");
    const id = setTimeout(
      () =>
        api("?" + new URLSearchParams({ ...params, start: String(start) }), undefined, ctrl.signal)
          .then(set)
          .catch((e) => {
            if (!ctrl.signal.aborted) msg(e.message);
          }),
      250,
    );
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [query, country, days, start, synonyms]);
  const search = (s: string) => {
    page(0);
    q(s);
  };
  return (
    <div className="pr-stack">
      <div className="pr-card pr-stack">
        <div className="pr-toolbar">
          <h2 style={{ flex: 1 }}>Končící licence a podpora</h2>
          <button disabled={!data?.count} onClick={exportRows}>
            Export XLSX
          </button>
        </div>
        <div className="pr-windows">
          {windows.map((k) => (
            <button
              key={k}
              aria-pressed={k === days}
              onClick={() => {
                n(k);
                page(0);
              }}
            >
              {labels[k]}
              <b>{data?.counts[k] ?? "…"}</b>
            </button>
          ))}
        </div>
        <div className="pr-grid">
          <label>
            Výrobce, odběratel, IČO nebo dodavatel
            <input
              type="search"
              value={query}
              maxLength={180}
              placeholder="ESET | FortiGate | univerzita"
              onChange={(e) => search(e.target.value)}
            />
          </label>

          <label>
            Země
            <select
              value={country}
              onChange={(e) => {
                page(0);
                c(e.target.value);
              }}
            >
              <option value="">Obě země</option>
              <option>CZ</option>
              <option>SK</option>
            </select>
          </label>
        </div>
        <div className="pr-toolbar">
          <label>
            <input
              type="checkbox"
              checked={synonyms}
              onChange={(e) => {
                toggle(e.target.checked);
                page(0);
              }}
            />{" "}
            Přidat příbuzné produkty
          </label>
          {ctx.role !== "read" && (
            <button disabled={!!same || watches.length >= 20} onClick={store}>
              {same ? "Filtr uložen" : "Uložit filtr"}
            </button>
          )}
          <small>Alternativy odděl |, přesnou frázi uzavři do uvozovek, vyloučení zapiš jako -slovo.</small>
        </div>
        {watches.length > 0 && (
          <details>
            <summary>Moje filtry ({watches.length})</summary>
            {watches.map((w) => (
              <div key={w.id} className="pr-toolbar">
                <button onClick={() => apply(w)}>
                  {w.q || "Vše"} · {w.country || "CZ + SK"} · {labels[w.days]}
                  {w.synonyms ? " + příbuzné" : ""}
                </button>
                {ctx.role !== "read" && (
                  <>
                    {ctx.canMail && w.days !== "conflict" && w.days !== "year" && (
                      <label>
                        <input
                          type="checkbox"
                          checked={w.mail}
                          onChange={() =>
                            save({ ...board, watches: watches.map((x) => (x.id === w.id ? { ...w, mail: !w.mail } : x)) })
                          }
                        />{" "}
                        Nové shody ráno e-mailem
                      </label>
                    )}
                    <button onClick={() => save({ ...board, watches: watches.filter((x) => x.id !== w.id) })}>
                      Odebrat filtr
                    </button>
                  </>
                )}
              </div>
            ))}
          </details>
        )}
        {data && error && <p role="alert">{error}</p>}
        <details>
          <summary>Zdroje a pokrytí</summary>
          <p>
            Termíny z předmětů IT smluv a metadat. Ověř opce, dodatky a novější smlouvy. Částka je orientační historická
            hodnota. Nová soutěž není potvrzená.
          </p>
          {data && (
            <p>
              <b>Počet záznamů · {data.count}</b> · <a href="https://smlouvy.gov.cz/stranka/otevrena-data">Registr smluv</a>{" "}
              {data.from && "od " + data.from} {data.cz && " · aktualizace " + data.cz.slice(0, 10)} ·{" "}
              <a href="https://data.slovensko.sk/datasety/19ea2d7c-6c0d-45cc-ab53-85db6563c26e">Výběr ÚVO SR (CC BY 4.0)</a>{" "}
              · <a href="https://crz.gov.sk/stahovanie-udajov-z-crz/">CRZ SR</a>{" "}
              {data.sk ? "výběr do " + data.sk.slice(0, 10) : "zatím bez importu"}
            </p>
          )}
        </details>
        {!data && <p>{error || "Hledám ve smlouvách…"}</p>}
      </div>
      {data?.rows.map((r) => {
        const saved = board.deals.find((d) => d.id === r.id),
          left = daysTo(r.end);
        return (
          <article className="pr-card pr-renew" key={r.id}>
            <div>
              <small>
                {r.country} · {r.buyer}
              </small>
              <h3>{r.title}</h3>
              <div className="pr-toolbar">
                {r.product && <button onClick={() => search(r.product)}>{r.product}</button>}
                {r.quantity && <b>{r.quantity.toLocaleString("cs-CZ")} ks</b>}
                <button onClick={() => search(r.supplier)}>{r.supplier || "Dodavatel neuveden"}</button>
                {r.amount != null && (
                  <span>
                    {r.amount.toLocaleString("cs-CZ")} {r.currency}
                  </span>
                )}
                {r.ico && <button onClick={() => search(r.ico)}>IČO {r.ico}</button>}
              </div>
              <p>
                {r.confidence} · {r.evidence} {r.related > 0 && " · Další shody organizace a produktu: " + r.related}
              </p>
              {saved?.original && saved.original !== sourceKey(r) && (
                <p className="warn">
                  Změna zdroje, e-mail pozastaven.{" "}
                  <button
                    onClick={() =>
                      startDeal({ ...saved, original: sourceKey(r), deadline: r.end, evidence: r.evidence, verified: false })
                    }
                  >
                    Převzít ke kontrole
                  </button>
                </p>
              )}
              <a target="_blank" rel="noreferrer" href={r.url}>
                Otevřít záznam
              </a>
              {r.attachment && (
                <>
                  {" "}
                  ·{" "}
                  <a target="_blank" rel="noreferrer" href={r.attachment}>
                    Příloha
                  </a>
                </>
              )}
            </div>
            <div className="pr-end">
              {r.conflicts ? (
                <b>Ověřit termíny</b>
              ) : r.year ? (
                <>
                  <b>{r.year}</b>
                  <p>Bez přesného dne</p>
                </>
              ) : (
                <>
                  <b>{new Date(r.end).toLocaleDateString("cs-CZ")}</b>
                  <p>{left} dní do konce</p>
                </>
              )}
              <button
                className="primary"
                onClick={() =>
                  startDeal(
                    saved ?? {
                      ...init,
                      id: r.id,
                      original: sourceKey(r),
                      product: r.product,
                      kind: "Obnova",
                      buyer: r.buyer,
                      country: r.country,
                      title: r.title,
                      url: r.url,
                      ico: r.ico,
                      deadline: r.end,
                      evidence: r.evidence,
                      todo: "Ověřit plnění, dodatky a novou zakázku",
                      due: iso(),
                    },
                  )
                }
              >
                {saved ? "Otevřít případ" : "Prověřit obnovu"}
              </button>
            </div>
          </article>
        );
      })}
      {data && data.count === 0 && <p>Žádná shoda v dostupných záznamech. Zkus delší období nebo kratší výraz.</p>}
      {data && data.count > 40 && (
        <div className="pr-toolbar">
          <button disabled={!start} onClick={() => page(start - 40)}>
            Předchozí
          </button>
          {start + 1}–{start + data.rows.length} / {data.count}
          <button disabled={start + 40 >= data.count} onClick={() => page(start + 40)}>
            Další
          </button>
        </div>
      )}
    </div>
  );
}
export function Pro({ tenders, open }: { tenders: ScoredTender[]; open: (t: ScoredTender) => void }) {
  const [section, go] = useState<Section>("Obnovy");
  const [data, set] = useState<Model | null>(null),
    [message, msg] = useState(""),
    [busy, wait] = useState(false);
  const [draft, edit] = useState<Deal | null>(null),
    [selected, select] = useState("");
  const [batch, choose] = useState<string[]>([]);
  const [filter, find] = useState("");
  async function reload() {
    try {
      const model: Model = await api("");
      if (model.ctx.storage === "browser") {
        const raw = localStorage.getItem(key(model.ctx.user));
        if (raw) {
          const snap = JSON.parse(raw);
          boardSchema.parse(snap.board);
          model.snapshot = snap;
        }
      }
      set(model);
      edit(null);
      msg("");
    } catch (e) {
      msg((e as Error).message);
    }
  }
  useEffect(() => {
    reload();
  }, []);
  if (!data) return <p>{message || "Načítám obchodní případy…"}</p>;
  const { ctx, snapshot } = data,
    { version, board } = snapshot,
    { deals, proofs } = board;
  const readonly = ctx.role === "read";
  const current = deals.find((d) => d.id === selected) ?? deals[0];
  const approved = deals.filter(
    (d) => d.approved && d.quote && d.quote.margin >= (ctx.minimumMargin ?? 0) && price(d.quote),
  );
  const due = deals.filter(
    (d) =>
      !["NO-GO", "Prohráno", "Vyhráno"].includes(d.stage) &&
      ((d.due && d.due <= iso()) || (d.kind === "Obnova" && reminder(d.deadline))),
  );
  async function save(next: Board) {
    if (busy || readonly) return false;
    wait(true);
    msg("");
    try {
      let snap: Snapshot;
      if (ctx.storage === "browser") {
        const b = approveChanges(board, boardSchema.parse(next), ctx);
        snap = {
          board: b,
          version: version + 1,
          log: [iso() + " · " + ctx.user + " · uloženo", ...snapshot.log].slice(0, 60),
        };
        localStorage.setItem(key(ctx.user), JSON.stringify(snap));
      } else snap = (await api("", { action: "save", version, board: next })).snapshot;
      set({ ctx, snapshot: snap });
      msg("Uloženo");
      return true;
    } catch (e) {
      msg((e as Error).message);
      return false;
    } finally {
      wait(false);
    }
  }
  async function put(d: Deal) {
    const exists = deals.some((v) => v.id === d.id);
    if (await save({ ...board, deals: exists ? deals.map((v) => (v.id === d.id ? d : v)) : [d, ...deals] })) {
      edit(null);
      select(d.id);
      return true;
    }
    return false;
  }
  function startDeal(d: Deal) {
    go("Obchod");
    edit({ ...d, person: d.person || ctx.user });
    window.scrollTo(0, 0);
  }
  function quote(id: string) {
    select(id);
    go("CyberQuote");
    window.scrollTo(0, 0);
  }
  const exportDeals = (items: Deal[]) =>
    sheet(
      [
        ["Firma", "IČO", "Země", "Předmět", "Stav", "Obchodník", "Termín", "Další krok", "Úkol do", "Zdroj"],
        ...items.map((d) => [d.buyer, d.ico, d.country, d.title, d.stage, d.person, d.deadline, d.todo, d.due, d.url]),
      ],
      "Obchody",
    );
  const picked = approved.filter((d) => batch.includes(d.id));
  return (
    <div className="pro pr-stack">
      <div className="pr-bar">
        {sections.map((s) => (
          <button
            key={s}
            aria-pressed={section === s}
            onClick={() => {
              go(s);
              msg("");
            }}
          >
            {s}
            {s === "Obchod" && deals.length ? " (" + deals.length + ")" : ""}
          </button>
        ))}
      </div>
      <div className="pr-toolbar">
        <small>
          {ctx.plan} · {ctx.org.startsWith("private:") ? "Můj prostor" : ctx.org} · {ctx.user} ({ctx.role})
        </small>
        {ctx.storage === "browser" ? (
          <small>Uloženo jen v tomto prohlížeči. Bez týmové synchronizace a e-mailů.</small>
        ) : (
          <button onClick={reload}>Načíst změny týmu</button>
        )}
        {ctx.subscription === "inactive" && <strong>Neaktivní předplatné · případy jsou pouze ke čtení.</strong>}
        {ctx.subscription === "unavailable" && <strong>Předplatné nelze ověřit. Úpravy jsou dočasně pozastavené.</strong>}
        {message && <strong role="status">{message}</strong>}
      </div>
      {section === "Obnovy" && <Radar board={board} ctx={ctx} save={save} startDeal={startDeal} />}
      {section === "Obchod" && (
        <>
          <div className="pr-card pr-stack">
            <div className="pr-toolbar">
              <button
                className="primary"
                disabled={readonly}
                onClick={() => startDeal({ ...init, id: crypto.randomUUID() })}
              >
                + Obchodní signál
              </button>
              <button disabled={!deals.length} onClick={() => exportDeals(deals)}>
                Export pro CRM
              </button>
            </div>
            <label>
              Převzít z výsledků nebo mých zakázek
              <select
                disabled={readonly}
                value=""
                onChange={(e) => {
                  const t = tenders.find((x) => x.id === e.target.value);
                  if (t)
                    startDeal(
                      deals.find((v) => v.id === t.id) ?? {
                        ...init,
                        id: t.id,
                        title: t.title,
                        buyer: t.buyer,
                        url: t.url,
                        country: t.country ?? "CZ",
                        deadline: t.deadline?.slice(0, 10) ?? "",
                        kind: t.kind === "upcoming" ? "Signál" : "Zakázka",
                        evidence: t.reason,
                      },
                    );
                }}
              >
                <option value="">Zvol zakázku…</option>
                {tenders.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.buyer} · {t.title}
                  </option>
                ))}
              </select>
            </label>
            {draft && (
              <form
                className="pr-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const prev = deals.find((d) => d.id === draft.id);
                  const changed =
                    prev &&
                    [prev.buyer, prev.title, prev.url, prev.ico, prev.country].join("|") !==
                      [draft.buyer, draft.title, draft.url, draft.ico, draft.country].join("|");
                  await put({ ...draft, approved: changed ? undefined : draft.approved });
                }}
              >
                <h3>{draft.kind}</h3>
                <div className="pr-grid">
                  {(["buyer", "ico", "title", "url", "deadline", "due"] as const).map((k, i) => (
                    <label key={k}>
                      {["Organizace", "IČO", "Předmět", "Odkaz na zdroj", "Konec plnění / lhůta", "Další krok do"][i]}
                      <input
                        type={i > 3 ? "date" : k === "url" ? "url" : "text"}
                        required={i === 0 || i === 2}
                        value={draft[k]}
                        onChange={(e) => edit({ ...draft, [k]: e.target.value, verified: k === "due" && draft.verified })}
                      />
                    </label>
                  ))}
                </div>
                <div className="pr-grid">
                  <label>
                    Země
                    <select
                      value={draft.country}
                      onChange={(e) => edit({ ...draft, verified: false, country: e.target.value as Deal["country"] })}
                    >
                      <option>CZ</option>
                      <option>SK</option>
                    </select>
                  </label>
                  <label>
                    Odpovídá
                    <select value={draft.person} onChange={(e) => edit({ ...draft, person: e.target.value })}>
                      {ctx.members.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Rozhodnutí
                    <select value={draft.stage} onChange={(e) => edit({ ...draft, stage: e.target.value as Deal["stage"] })}>
                      {stages.map((st) => (
                        <option key={st}>{st}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Podklad, případně odkaz na dodatek
                  <textarea
                    value={draft.evidence}
                    onChange={(e) => edit({ ...draft, verified: false, evidence: e.target.value })}
                  />
                </label>
                {draft.kind === "Obnova" && (
                  <div className="pr-grid">
                    {(["product", "support", "option", "notice"] as const).map((field, i) => (
                      <label key={field}>
                        {["Produkt / útvar", "Podpora do", "Opce do", "Výpověď nejpozději"][i]}
                        <input
                          type={i ? "date" : "text"}
                          value={draft[field] ?? ""}
                          onChange={(e) => edit({ ...draft, [field]: e.target.value, verified: false })}
                        />
                      </label>
                    ))}
                  </div>
                )}
                <label>
                  Kvalifikační požadavky po řádcích · kontrola proti TrustDesku
                  <textarea
                    value={draft.requirements ?? ""}
                    onChange={(e) => edit({ ...draft, requirements: e.target.value })}
                  />
                </label>
                {answers(
                  draft.requirements ?? "",
                  proofs,
                  draft.kind === "Zakázka" && draft.deadline > iso() ? draft.deadline : iso(),
                ).map(({ question, proof }, i) => (
                  <p key={i}>
                    {question} · {proof ? proof.name + " (" + proof.source + ")" : "Chybí jednoznačný platný doklad"}
                  </p>
                ))}
                <label>
                  Další krok
                  <input value={draft.todo} onChange={(e) => edit({ ...draft, todo: e.target.value })} />
                </label>
                <label>
                  Důvod rozhodnutí
                  <input value={draft.reason} onChange={(e) => edit({ ...draft, reason: e.target.value })} />
                </label>
                <label>
                  <input
                    type="checkbox"
                    disabled={draft.kind === "Obnova" && (!draft.deadline || !draft.evidence.trim())}
                    checked={draft.verified}
                    onChange={(e) => edit({ ...draft, verified: e.target.checked })}
                  />{" "}
                  Zkontroloval jsem zdroj a termín včetně dodatků. U obnov chci připomínky 365, 180 a 90 dní předem.
                </label>
                <div className="pr-toolbar">
                  <button disabled={busy || readonly} className="primary">
                    Uložit případ
                  </button>
                  <button type="button" onClick={() => edit(null)}>
                    Zavřít
                  </button>
                </div>
              </form>
            )}
            <input
              type="search"
              placeholder="Filtrovat případy podle firmy, stavu nebo kolegy"
              value={filter}
              onChange={(e) => find(e.target.value)}
            />
          </div>
          {deals
            .filter((d) => [d.title, d.person, d.buyer, d.stage].join(" ").toLowerCase().includes(filter.toLowerCase()))
            .map((d) => {
              const t = tenders.find((t) => t.id === d.id);
              return (
                <article className="pr-card pr-stack" key={d.id}>
                  <small>
                    {d.kind} · {d.stage} · {d.person} · {d.buyer}
                  </small>
                  <h3>{d.title}</h3>
                  <p>
                    {d.deadline && "Termín " + d.deadline}{" "}
                    {d.verified ? " · ověřeno " + [d.verifiedBy, d.verifiedAt].filter(Boolean).join(" ") : " · ověřit"}{" "}
                    {d.todo && " · " + d.todo} {d.due}
                  </p>
                  <div className="pr-toolbar">
                    <button onClick={() => startDeal(d)}>Detail případu</button>
                    {t && <button onClick={() => open(t)}>Otevřít zakázku</button>}
                    <button onClick={() => quote(d.id)}>Kalkulace</button>
                    {d.url && (
                      <a href={d.url} target="_blank" rel="noreferrer">
                        Zdroj
                      </a>
                    )}
                    {ctx.ray && (
                      <button
                        disabled={!d.verified || busy || readonly || d.stage === "NO-GO"}
                        onClick={async () => {
                          if (
                            !confirm(
                              "Založit nebo aktualizovat lead v Raynetu? Nahrazuje název a poznámku včetně podkladu, termínu, úkolu a odkazu.",
                            )
                          )
                            return;
                          wait(true);
                          try {
                            await api("", { action: "ray", id: d.id, version });
                            msg("Předáno do Raynetu");
                          } catch (e) {
                            msg((e as Error).message);
                          } finally {
                            wait(false);
                          }
                        }}
                      >
                        Raynet
                      </button>
                    )}
                    {!readonly && (
                      <button
                        onClick={() => {
                          if (confirm("Odstranit případ i s kalkulací?"))
                            save({ ...board, deals: deals.filter((v) => v.id !== d.id) });
                        }}
                      >
                        Odstranit
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
        </>
      )}
      {section === "CyberQuote" && readonly && <p>Pro přístup k nákupním cenám je potřeba oprávnění obchodníka.</p>}
      {section === "CyberQuote" && !readonly && (
        <section className="pr-card pr-stack">
          {current ? (
            <>
              <label>
                Obchodní případ
                <select value={current.id} onChange={(e) => select(e.target.value)}>
                  {deals.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.buyer} · {d.title}
                    </option>
                  ))}
                </select>
              </label>
              <QuotePanel ctx={ctx} key={current.id + version} deal={current} save={put} />
              <details>
                <summary>Hromadné nabídky a kopie kalkulace</summary>
                <p>
                  Zaškrtni nejvýše deset případů. Kopie nahradí jejich kalkulace a zruší schválení. Export zahrne jen
                  schválené a platné nabídky.
                </p>
                {deals.map((d) => (
                  <label key={d.id}>
                    <input
                      type="checkbox"
                      checked={batch.includes(d.id)}
                      disabled={batch.length >= 10 && !batch.includes(d.id)}
                      onChange={(e) => choose(e.target.checked ? [...batch, d.id] : batch.filter((x) => x !== d.id))}
                    />{" "}
                    {d.buyer} · {d.title}
                  </label>
                ))}
                <div className="pr-toolbar">
                  <button
                    disabled={readonly || !current.quote || !batch.length}
                    onClick={() => {
                      if (confirm("Přepsat kalkulace vybraných případů uloženou verzí?"))
                        save({
                          ...board,
                          deals: deals.map((d) =>
                            batch.includes(d.id) && d.id !== current.id
                              ? { ...d, quote: current.quote, approved: undefined }
                              : d,
                          ),
                        });
                    }}
                  >
                    Kopírovat uloženou kalkulaci
                  </button>
                  <button disabled={!picked.length} onClick={() => word(picked)}>
                    Word ({picked.length})
                  </button>
                  <button
                    disabled={!picked.length}
                    onClick={() =>
                      sheet(
                        picked.flatMap((d) => [...publicRows(d), ["", ""]]),
                        "Nabidky",
                      )
                    }
                  >
                    Excel ({picked.length})
                  </button>
                </div>
              </details>
            </>
          ) : (
            <button onClick={() => go("Obchod")}>Nejdřív založ obchodní případ</button>
          )}
        </section>
      )}
      {section === "TrustDesk" && ctx.vault && <Vault ctx={ctx} />}
      {section === "TrustDesk" && <Trust ctx={ctx} proofs={proofs} save={(proofs) => save({ ...board, proofs })} />}
      {section === "Přehled" && (
        <section className="pr-card pr-stack">
          <h2>Výsledky týmu</h2>
          <div className="pr-kpi">
            {stages.map((st) => (
              <div key={st}>
                {st}
                <b>{deals.filter((d) => d.stage === st).length}</b>
              </div>
            ))}
          </div>
          {(["open", "upcoming"] as const).map((kind) => {
            const list = tenders
              .filter((t) => t.kind === kind && (!t.deadline || t.deadline >= iso()) && t.score >= 0)
              .sort((a, b) => b.score - a.score)
              .slice(0, 10);
            return (
              <details key={kind}>
                <summary>
                  {kind === "open" ? "Podat nyní" : "Připravuje se"} · {list.length} nejlepších ze známých výsledků
                </summary>
                {list.map((t) => (
                  <article key={t.id}>
                    <button onClick={() => open(t)}>
                      {t.title} · {Math.min(10, Math.max(1, Math.round(t.score / 10)))}/10
                    </button>{" "}
                    {t.buyer} · {t.deadline || "bez termínu"}
                    <p>{t.reason}</p>
                  </article>
                ))}
                {!list.length && <p>Spusť hledání s AI hodnocením.</p>}
              </details>
            );
          })}
          {!readonly && (
            <p>Platné schválené nabídky bez DPH · {money(approved.reduce((v, d) => v + price(d.quote!)!.total, 0))}</p>
          )}
          <h3>Ke kontrole ({due.length})</h3>
          {due.map((d) => (
            <button key={d.id} onClick={() => startDeal(d)}>
              {d.buyer} · {d.todo || d.title} · {d.due || d.deadline}
            </button>
          ))}
          {ctx.billing && <Billing />}
          <h3>Historie úprav</h3>
          {snapshot.log.map((v, i) => (
            <small key={i}>{v}</small>
          ))}
        </section>
      )}
    </div>
  );
}
