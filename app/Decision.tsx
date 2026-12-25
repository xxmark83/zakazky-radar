"use client";
import { useEffect, useState } from "react";
import { decision, marketSummary, reviewStats, type Review } from "@/lib/decision";
import { cutoffText, future, pragueDay } from "@/lib/deadlines";
import type { Assessment, ScoredTender, Status } from "@/lib/types";

type Open = (t: ScoredTender) => void;
type Sample = ReturnType<typeof marketSummary> & { basis: string; leader?: [string,number]; updated?: string };
const price = (n: number) => Math.round(n).toLocaleString("cs-CZ") + " Kč";

export function DecisionNotes({ t, assessment, fromWatch, open }: {
  t: ScoredTender; assessment?: Assessment; fromWatch: boolean; open: Open;
}) {
  const d = decision(t, assessment);
  const end = future(t)[0];
  const [sample, setSample] = useState<Sample | null>(null);
  const [failed, setFailed] = useState(false);
  const cpv = t.cpv.join(" ");
  useEffect(() => {
    const controller = new AbortController();
    setSample(null);
    setFailed(false);
    fetch("/api/comparables", { method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify([{ id:t.id, title:t.title, cpv:cpv.split(" ") }]), signal:controller.signal })
      .then(async r=>{ if (!r.ok) throw Error(); return r.json(); })
      .then(rows=>{ if (!controller.signal.aborted) setSample(rows[0]); })
      .catch(()=>{ if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  },[t.id,t.title,cpv]);
  const jump = (evidence = false) => {
    open(t);
    const index = (evidence || !d.verifyDate) && d.q && assessment ? assessment.qualification.indexOf(d.q) : -1;
    const target = index >= 0 ? "qual-" + index : d.verifyDate && !evidence ? "d-top" : d.ready ? "d-prepare" : "d-assess";
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const el = document.getElementById(target);
      el?.scrollIntoView({block:"center"});
      if (el) { el.tabIndex = -1; el.focus({preventScroll:true}); }
    }));
  };
  return <section className="decision-notes" aria-label={"Rozhodnutí · " + t.title}>
    <div className="decision-head">
      <button className="link" onClick={()=>jump()}>{d.step} →</button>
      <span>{fromWatch ? "Z hlídání · " : ""}{end ? cutoffText(end) : t.kind === "upcoming" ? "Připravuje se" : "Lhůta chybí"}</span>
    </div>
    <p>{d.issue} {d.where && <button className="link" onClick={()=>jump(true)}>{d.where}</button>}</p>
    <dl>
      <div><dt>Kvalifikace</dt><dd>{assessment ? assessment.qualification.length ?
        assessment.qualification.filter(q=>q.status==="splněno").length + " z " + assessment.qualification.length + " splněno" : "Bez doložených požadavků" : "Neposouzeno"}</dd></div>
      <div><dt>Odhad práce</dt><dd>{d.price ? price(d.price.cost) : assessment?.delivery.totalMd ? assessment.delivery.totalMd + " člověkodní" : "Chybí odhad"}</dd></div>
      <div><dt>Rezerva vůči hodnotě</dt><dd>{d.margin === null ? "Nelze určit" : d.margin + " %"}</dd></div>
    </dl>
    <details>
      <summary>{sample?.offers ? "Průměrně " + sample.offers.avg.toLocaleString("cs-CZ",{maximumFractionDigits:1}) + " nabídek · " + sample.offers.count + " řízení" : "Konkurence a ceny v ISVZ"}</summary>
      {sample ? sample.count ? <>
        <p>{sample.count} výsledků · {sample.basis} · {sample.period.from ?? "?"} až {sample.period.to ?? "?"}</p>
        <p>{sample.prices.median ? "Medián " + price(sample.prices.median) + " z " + sample.prices.count + " cen" : "Bez cen v Kč"}
          {sample.prices.count >= 5 && sample.prices.p25 && sample.prices.p75 ? " · prostředních 50 % od " + price(sample.prices.p25) + " do " + price(sample.prices.p75) : ""}</p>
        {sample.leader && <p>Nejčastější vítěz · {sample.leader[0]} ({sample.leader[1]}×)</p>}
        <small>Data ISVZ k {sample.updated?.slice(0,10) ?? sample.period.asOf}. Rezerva porovnává cenu práce s předpokládanou hodnotou zakázky. Další náklady ji sníží.</small>
      </> : <p>Pro toto zadání chybí srovnatelné výsledky.</p> : <p>{failed ? "Srovnání se nepodařilo načíst." : "Načítám…"}</p>}
    </details>
  </section>;
}

export function ReviewList({ samples, statuses, open, setStatus }: {
  samples?: Record<string,Review>; statuses: Record<string,Status>; open: Open; setStatus:(t:ScoredTender,s:Status)=>void;
}) {
  const rows = Object.entries(samples ?? {}).filter(([,s]) => s?.top?.length || s?.below?.length)
    .sort((a,b)=>b[1].week.localeCompare(a[1].week));
  if (!rows.length) return null;
  return <section className="reviews"><h2>Přesnost tipů</h2>
    <p className="hint">Zvažuji a další kroky se počítají jako zájem. „Ne“ tip vyřadí i ze seznamu.</p>
    {rows.map(([key,s])=>{
      const stats = reviewStats(s,statuses);
      const old = Date.parse(pragueDay()) - Date.parse(s.week) >= 7*86400_000;
      const line = (t:ScoredTender) => <div key={t.id} className="review-line">
        <button className="link" onClick={()=>open(t)}>{t.score} · {t.title}</button>
        {!statuses[t.id] || statuses[t.id] === "new" ?
          <div><button onClick={()=>setStatus(t,"maybe")}>Zvažuji</button><button onClick={()=>setStatus(t,"no")}>Ne</button></div>
          : <small>{statuses[t.id]==="no" ? "Vyřazeno" : "Zájem"}</small>}
      </div>;
      return <details key={key} className="tip-group">
        <summary>{s.name || "Vlastní profil"}<small>{key.startsWith("watch-") ? "Hlídání" : "Hledání"} · {old ? "starší vzorek" : "tento týden"} · {stats.top.answered ? `zájem ${stats.top.yes} z ${stats.top.answered} posouzených` : "zatím neposouzeno"}</small></summary>
        <p className="hint">Týden od {s.week} · posouzeno {stats.top.answered} z {stats.top.total} nejlepších tipů.</p>
        {s.top.map(line)}
        {s.below.length > 0 && <><b>Pod hranicí {s.threshold} bodů</b>
          <p className="hint">Kontrolní vzorek · {stats.below.answered ? `zájem ${stats.below.yes} z ${stats.below.answered} posouzených` : "zatím neposouzeno"}.</p>
          {s.below.map(line)}</>}
      </details>;
    })}
  </section>;
}
