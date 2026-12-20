import { test } from "node:test";
import assert from "node:assert/strict";
import { decision, marketSummary, review, reviewStats } from "../lib/decision";
import { winChance } from "../lib/bidmath";
import { cutoffText } from "../lib/deadlines";
import type { Assessment, ScoredTender, Award } from "../lib/types";

const item = (id: string, score = 90): ScoredTender => ({
  id, score, title: "Portál", source: "TED", buyer: "Obec", kind: "open", value: 100000,
  currency: "CZK", deadline: "2027-01-05", description: "", published: null, cpv: [],
  reason: "", product: "", url: "https://example.org",
});
const assessment: Assessment = {
  verdict: "podat", verdictReason: "", qualification: [], gaps: [], missingInfo: [], questions: [],
  delivery: { feasible:"ano", summary:"", parts:[], totalMd: 5, stack:"", timeline:"" },
  price: { md:5, dayRate:12000, cost:60000, value:100000, level:"ok", text:"" },
};

test("další krok respektuje lhůtu, podklady a původ požadavku", () => {
  const t = item("a");
  assert.ok(decision(t, assessment).ready);
  const a: Assessment = {...assessment, qualification:[
    { area:"technická", requirement:"Řešení", where:"§ 2", status:"doložit", how:"" },
    { area:"technická", requirement:"Dvě reference", where:"Čl. 4", status:"nejasné", how:"" },
  ]};
  const d = decision(t,a);
  assert.equal(d.step,"Ověřit požadavek");
  assert.equal(d.where,"Čl. 4");
  assert.equal(d.q,a.qualification[1]);
  assert.equal(d.ready,false);
  assert.equal(decision({...t,deadline:null},a).step,"Ověřit lhůtu u zadavatele");
  assert.equal(decision({...t,deadline:null},assessment).ready,false);
});

test("rezerva vůči hodnotě je jen v Kč, ztráta zastaví doporučení", () => {
  const t = item("a");
  assert.equal(decision(t,assessment).margin,40);
  assert.equal(decision({...t,currency:"EUR"},assessment).margin,null);
  assert.equal(decision({...t,value:null},assessment).margin,null);
  assert.equal(decision({...t,value:59999},assessment).ready,false);
  assert.equal(decision({...t,value:50000},assessment).step,"Přepočítat cenu");
});

test("výhra bez známé konkurence nebo malé vzorky nemají procento", () => {
  const x = {score:90,small:true,ownDecided:0,ownWins:0,offersAvg:null,sampleSize:0};
  assert.equal(winChance(x),null);
  assert.equal(winChance({...x,offersAvg:3,sampleSize:9}),null);
  assert.ok(winChance({...x,offersAvg:3,sampleSize:10}));
});

test("medián zohledňuje obě prostřední ceny, jiné měny a budoucnost vynechá", () => {
  const result = (value:number,published:string,currency="CZK",offers:number|null=null): Award =>
    ({...item(String(value)), source:"ISVZ", winners:[], published, value, currency, offers});
  const m = marketSummary([
    result(20,"2026-02-01","CZK",1),result(10,"2026-01-01","CZK",3),result(100,"2026-01-09"),
    result(50,"2026-01-08"),result(90,"2026-01-06","EUR"),result(1,"2323-02-15","CZK",99),
  ],"2026-12-20");
  assert.equal(m.count,5);
  assert.deepEqual(m.period,{from:"2026-01-01",to:"2026-02-01",asOf:"2026-12-20"});
  assert.deepEqual(m.prices,{count:4,min:10,max:100,p25:17.5,median:35,p75:62.5});
  assert.deepEqual(m.offers,{count:2,avg:2,single:0.5});
  assert.equal(marketSummary([]).prices.median,null);
});

test("týdenní vzorek je reprodukovatelný, bez duplicit, DNS a nehodnocených", () => {
  const items = Array.from({length:35},(_,i)=>item("x"+i,99-i));
  items.push(item("x0",50),item("bez",-1),{...item("dns",100),source:"DNS"});
  const sample = review("A",items,75,Date.parse("2026-12-14T05:30Z"));
  assert.equal(sample.week,"2026-12-14");
  assert.equal(sample.top.length,10);
  assert.equal(sample.top[0].id,"x0");
  assert.equal(sample.below.length,3);
  assert.ok(sample.below.every(t=>t.id!=="x0" && t.score>=0 && t.score<75));
  assert.deepEqual(review("A",items.reverse(),75,Date.parse("2026-12-20T05:30Z")),sample);
  assert.deepEqual(reviewStats(sample, {x0:"maybe",x1:"no",x2:"new",x3:"lost",[sample.below[0].id]:"bid"}),{
    top:{answered:3,yes:2,total:10},below:{answered:1,yes:1,total:3},
  });
});

test("čas části zůstává čitelný včetně posunu", () => {
  assert.equal(cutoffText({date:"2027-01-05",time:"10:00:00+01:00",lot:"LOT-1"}),"LOT-1 · 05. 01. 2027 · 10:00 UTC+01:00");
});
