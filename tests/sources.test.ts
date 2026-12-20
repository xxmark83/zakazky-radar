import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchTedOpen, fetchTedUpcoming, tedPhrases, toTender } from "../lib/sources/ted";
import { isOpen, calendarTime, current, cutoff } from "../lib/deadlines";
import { PRESETS } from "../lib/presets";
import { costUsd, aiBudgetLeft } from "../lib/budget";

const notice = { "publication-number": "example", "buyer-name": { ces: ["Město"] }, "title-proc": {ces: ["Test"]} };
for (const reversed of [false,true]) test("TED úplné dávky v obou pořadích " + reversed, async t => {
  const keywords = (reversed ? [...PRESETS].reverse() : PRESETS).flatMap(p=>p.keywords.split(","));
  const queries: string[] = [];
  t.mock.method(globalThis, "fetch", async (_u: string, opts: RequestInit) => {
    queries.push(JSON.parse(String(opts.body)).query);
    return Response.json({ notices: [notice] });
  });
  const result = await fetchTedOpen({ days: 30, keywords, cpv: ["72000000"] });
  assert.equal(queries.length,2);
  assert.equal(result.length,1);
  assert.equal(result.partial,undefined);
  assert.equal(tedPhrases(keywords).length,53);
  for (const phrase of tedPhrases(keywords)) assert.ok(queries.some(q=>q.includes('FT~("' + phrase + '")')),phrase);
});
test("TED ponechá úspěšnou dávku a označí chybějící fráze",async t=>{
  let i=0;
  t.mock.method(globalThis,"fetch",async()=>i++ ? new Response("",{status:503}) : Response.json({notices:[notice]}));
  const result=await fetchTedUpcoming({ days:30, cpv:[], keywords:PRESETS.flatMap(p=>p.keywords.split(",")) });
  assert.equal(result.length,1);
  assert.match(result.partial ?? "",/40 z 53/);
});
test("TED zachová termín další části včetně časového pásma",()=>{
  const item=toTender({...notice, "deadline-receipt-tender-date-lot":["2024-01-02+01:00","2027-01-05+01:00"],
    "deadline-receipt-tender-time-lot":["10:00:00+01:00","10:00:00+01:00"], "identifier-lot":["LOT-0001","LOT-0002"]},"open");
  const now=Date.parse("2027-01-05T08:59Z");
  assert.equal(current(item,now).deadline,"2027-01-05");
  assert.equal(item.deadlines![1].lot,"LOT-0002");
  assert.equal(calendarTime(item.deadlines![1]),"DTSTART:20270105T090000Z");
  assert.ok(isOpen(item,now));
  assert.equal(isOpen(item,now+120_000),false);
});
test("v Praze se počítá letní čas, nejisté lhůty se nedoplňují",()=>{
  assert.equal(calendarTime(cutoff("2027-06-05","09:15")!),"DTSTART:20270605T071500Z");
  assert.equal(calendarTime(cutoff("2027-06-05")!),"DTSTART;VALUE=DATE:20270605");
  assert.equal(cutoff("2027-02-31"),null);
  const x = toTender({...notice, "identifier-lot":["a","b"],"deadline-receipt-tender-date-lot":["2030-01-01"]},"open");
  assert.equal(x.deadlines?.[0].lot,undefined);
});
test("cena za vstup a výstup respektuje pásmo modelu",()=>{
  assert.equal(costUsd("haiku",100000,1000),0.0105);
  assert.equal(costUsd("haiku",200000,1000),0.1025);
  assert.equal(costUsd("opus",100000,1000),0.42);
});
test("bez měření se placené hodnocení nespouští",async()=>{
  if (!process.env.UPSTASH_REDIS_REST_TOKEN && !process.env.KV_REST_API_TOKEN) assert.equal(await aiBudgetLeft(),false);
});
