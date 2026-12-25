import type { Assessment, Award, ScoredTender, Status } from "./types";
import { pragueDay } from "./deadlines";

export function marketSummary(rows: Award[], asOf = pragueDay()) {
  const valid = rows.filter(r => !r.published || r.published <= asOf);
  const dated = valid.map(r => r.published).filter((d): d is string => !!d).sort();
  const prices = valid.flatMap(r => r.currency === "CZK" && r.value && r.value > 0 ? [r.value] : []).sort((a,b) => a-b);
  const offers = valid.flatMap(r => r.offers && r.offers > 0 ? [r.offers] : []);
  function q(p: number) {
    if (!prices.length) return null;
    const pos = (prices.length - 1) * p;
    const left = Math.floor(pos);
    return prices[left] + (prices[Math.ceil(pos)] - prices[left]) * (pos - left);
  }
  return {
    count: valid.length,
    period: { from: dated[0] ?? null, to: dated.at(-1) ?? null, asOf },
    offers: offers.length ? { count: offers.length, avg: offers.reduce((a,b) => a+b,0)/offers.length, single: offers.filter(n=>n===1).length/offers.length } : null,
    prices: { count: prices.length, p25: q(.25), median: q(.5), p75: q(.75), min: prices[0] ?? null, max: prices.at(-1) ?? null },
  };
}

export function decision(t: ScoredTender, a?: Assessment) {
  const q = ["nesplněno","nejasné","doložit"].map(s=>a?.qualification.find(q=>q.status===s)).find(Boolean);
  const risk = a?.contract?.find(r=>r.severity==="vysoké");
  const price = a?.price;
  const value = t.currency && t.currency !== "CZK" ? null : t.value;
  const margin = value && price ? Math.round((value - price.cost) / value * 100) : null;
  const verifyDate = !t.deadline && t.kind === "open" && t.source !== "DNS";
  const loss = (value && price) ? price.cost > value : price?.level === "ztráta";
  const ready = !verifyDate && a?.verdict === "podat" && !q && !risk && !loss;
  const step = verifyDate ? "Ověřit lhůtu u zadavatele"
    : !a ? "Posoudit podmínky účasti"
    : a.verdict === "nepodávat" ? "Prověřit důvod k vyřazení"
    : q?.status === "nesplněno" ? "Prověřit partnera nebo výjimku"
    : q ? (q.status === "doložit" ? "Připravit doklad" : "Ověřit požadavek")
    : loss ? "Přepočítat cenu"
    : risk ? "Prověřit smluvní riziko"
    : a.verdict === "podat" ? "Připravit nabídku" : "Doplnit podklady";
  const issue = q?.requirement || (loss ? "Odhad práce převyšuje hodnotu zakázky" : risk?.risk)
    || a?.gaps[0] || a?.missingInfo[0] || a?.verdictReason || "Kvalifikace zatím neověřena";
  return { ready, verifyDate, step, issue, q, where: q ? q.where : !loss ? risk?.where : undefined, price, margin };
}

export type Review = { name: string; top: ScoredTender[]; below: ScoredTender[]; threshold: number; week: string };
export function review(name: string, rows: ScoredTender[], threshold: number, when = Date.now()): Review {
  const d = new Date(pragueDay(when));
  d.setUTCDate(d.getUTCDate() - (d.getUTCDay()+6)%7);
  const week = d.toISOString().slice(0,10);
  const rank = (s:string) => Array.from(week + s).reduce((a,c)=>Math.imul(a ^ c.charCodeAt(0),16777619) >>> 0,2166136261);
  const sorted = rows.filter(t => t.score >= 0 && t.source !== "DNS").sort((a,b)=>b.score-a.score);
  const ids = new Set<string>();
  const unique = sorted.filter(t => !ids.has(t.id) && ids.add(t.id));
  const trim = (t: ScoredTender) => ({...t, description:t.description.slice(0,600)});
  return { name, threshold, week, top:unique.filter(t=>t.score>=threshold).slice(0,10).map(trim),
    below: unique.filter(t=>t.score<threshold).sort((a,b)=>rank(a.id)-rank(b.id)).slice(0,3).map(trim) };
}
export function reviewStats(sample: Review, statuses: Record<string,Status>) {
  const count = (rows: ScoredTender[]) => {
    const answered = rows.filter(t=>statuses[t.id] && statuses[t.id]!=="new");
    return { total: rows.length, answered: answered.length, yes: answered.filter(t=>statuses[t.id]!=="no").length };
  };
  return { top: count(sample.top), below: count(sample.below) };
}
