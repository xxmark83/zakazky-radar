import test from "node:test";
import assert from "node:assert/strict";
import { strToU8, zipSync } from "fflate";
import { expiry, identify, reminder } from "../lib/renewals";
import { dueRenewals } from "../lib/remind";
import { membership } from "../lib/team";
import {
  answers,
  approveChanges,
  blank,
  price,
  matchEvidence,
  boardSchema,
  type Context,
  type Deal,
  type Proof,
  type Quote,
} from "../lib/business";
import { publicRows } from "../app/pro/files";
import { areasOf } from "../lib/contracts";
import { queryMatch, expand, fits, feedback, scoreInput } from "../lib/discovery";
import { plans } from "../lib/sources/plans";
import { bulletin, crzChanges } from "../lib/slovakia";
import { findInPages } from "../lib/attachments";
import type { Tender } from "../lib/types";

const q: Quote = {
  lines: [{ sku: "ABC", qty: 1000, cost: 200 }],
  work: 20000,
  currency: "CZK",
  rate: 1,
  valid: "2099-01-01",
  minimum: 15,
  margin: 20,
};
const d: Deal = {
  id: "r",
  buyer: "Obec",
  title: "Licence",
  url: "https://example.org",
  ico: "",
  country: "CZ",
  kind: "Obnova",
  deadline: "2027-01-01",
  person: "a",
  due: "",
  stage: "GO",
  todo: "",
  verified: true,
  evidence: "Článek 4",
  reason: "",
  quote: q,
};
const ctx: Context = {
  org: "it",
  user: "a",
  role: "review",
  members: ["a", "b"],
  storage: "postgres",
  ray: false,
  plan: "Business",
  vault: true,
  billing: false,
};
const proof: Proof = {
  id: "p",
  name: "Verze 2",
  valid: "2028-12-31",
  question: "Máte ISMS?",
  answer: "Ano",
  source: "str. 2",
  confirmed: true,
};
const tender: Tender = {
  id: "t",
  title: "ESET",
  description: "Obnova licencí",
  country: "CZ",
  source: "TED",
  buyer: "Obec",
  cpv: ["72000000"],
  published: null,
  deadline: null,
  value: 1000,
  currency: "CZK",
  kind: "open",
  url: "",
};
test("období v textu, ISO, opce, neplatná data a neznámý konec", () => {
  assert.equal(expiry("od 1. 10. 2025 – 1. 10. 2027")?.end, "2027-10-01");
  assert.equal(expiry("platí do 2027-10-01 s možností opce")?.confidence, "ověřit");
  assert.equal(expiry("od 31.1.2028 na 1 měsíc")?.end, "2028-02-29");
  assert.equal(expiry("od 1.9.2025 na 3 roky")?.confidence, "výpočet");
  for (const s of ["Podepsáno 1.1.2026 na 24 měsíců", "Licence do 2028", "do 31. 2. 2029"]) assert.equal(expiry(s), null);
});
test("produkt a počet licencí před generickým označením", () => {
  assert.deepEqual(identify("Software ESET 1 125 licencí"), { product: "ESET", quantity: 1125 });
  for (const title of ["ESET", "Bitdefender", "FortiGate"]) assert.ok(areasOf(title).includes("Kybernetická bezpečnost"));
  assert.equal(areasOf("Deset škol").includes("Kybernetická bezpečnost"), false);
});
test("milníky a opožděné ověření dostanou jen nejbližší upozornění", () => {
  for (const [now, n] of [
    ["2025-12-31", undefined],
    ["2026-01-01", 365],
    ["2026-07-05", 180],
    ["2026-10-03", 90],
    ["2026-12-01", 90],
    ["2027-01-02", undefined],
  ] as const)
    assert.equal(reminder(d.deadline, now), n);
  assert.deepEqual(
    dueRenewals(
      [d, { ...d, verified: false }, { ...d, person: "b" }, { ...d, stage: "Podáno" }, { ...d, stage: "NO-GO" }],
      "a",
      "2026-12-10",
    ),
    [d],
  );
});
test("marže je podíl na prodejní ceně, kurz musí mít datum a ceník platnost", () => {
  assert.deepEqual(price(q), { total: 275000, cost: 220000, profit: 55000 });
  assert.equal(price({ ...q, currency: "EUR", rateDate: "2026-01-01", rate: 25 }, "2026-01-02")?.total, 6275000);
  for (const change of [
    { margin: 14 },
    { margin: 100 },
    { valid: "2022-01-01" },
    { listValid: "2027-01-01" },
    { rate: 0 },
    { currency: "EUR" as const },
    { lines: [{ ...q.lines[0], qty: 0 }] },
  ])
    assert.equal(price({ ...q, ...change }, "2026-01-01"), null);
});
test("schválení se vztahuje na konkrétní data a identitu", () => {
  const data = boardSchema.parse({ deals: [{ ...d, approved: "fake" }], proofs: [proof] });
  for (const role of ["sales", "read"] as const) assert.throws(() => approveChanges(blank, data, { ...ctx, role }));
  const saved = approveChanges(blank, data, ctx);
  assert.equal(saved.deals[0].approved, "a");
  assert.equal(saved.proofs[0].approver, "a");
  const sales = { ...ctx, role: "sales" as const };
  assert.doesNotThrow(() => approveChanges(saved, boardSchema.parse(saved), sales));
  for (const change of [{ buyer: "Jiný" }, { quote: { ...q, margin: 25 } }, { approved: "b" }, { person: "c" }])
    assert.throws(() => approveChanges(saved, { deals: [{ ...saved.deals[0], ...change }], proofs: [] }, sales));
  assert.throws(() => approveChanges(saved, { deals: [], proofs: [{ ...proof, source: "jiný" }] }, sales));
});
test("export obsahuje jen schválenou prodejní cenu", () => {
  assert.throws(() => publicRows(d));
  const values = publicRows({ ...d, approved: "a" }).flat();
  assert.ok(values.includes(275000));
  for (const privateField of [200, 220000, 55000, 20, 20000, d.evidence]) assert.ok(!values.includes(privateField));
});
test("TrustDesk odmítne nejasný, neschválený či prošlý doklad", () => {
  const check = (ps: Proof[]) => answers(" máte   isms? ", ps, "2027-01-01")[0].proof;
  assert.equal(check([proof]), proof);
  for (const ps of [[proof, proof], [{ ...proof, confirmed: false }], [{ ...proof, valid: "2026-12-31" }]])
    assert.equal(check(ps), undefined);
  assert.equal(matchEvidence("licence ESET", "[str. 4]\nNákup licence ESET")[0].page, "[str. 4]");
});
test("přiřazení uživatele musí být jednoznačné", () => {
  const it = { members: { a: "sales" } };
  assert.equal(membership("a", JSON.stringify({ it }))?.role, "sales");
  assert.equal(membership("b", JSON.stringify({ it })), null);
  assert.throws(() => membership("a", JSON.stringify({ it, other: it })));
});
test("filtry, přesná fráze a podobné nabídky nemění neznámou cenu", () => {
  const p = { name: "IT", profile: "A", strategy: "B", keywords: "EDR", cpv: "", floor: 5000, exclude: "fyzická ostraha" };
  assert.match(scoreInput(p), /B/);
  assert.equal(fits(tender, p), false);
  assert.equal(fits({ ...tender, value: null }, p), true);
  assert.equal(fits({ ...tender, currency: "EUR" }, p), true);
  assert.equal(fits({ ...tender, value: null, description: "Fyzická ostraha" }, p), false);
  assert.ok(expand(["EDR"]).includes("ESET"));
  assert.ok(queryMatch("Klientská zóna IT", '"klientska zona" -hardware'));
  assert.equal(queryMatch("stavební audit", "IT"), false);
  assert.equal(queryMatch("IT hardware", "IT -hardware"), false);
  const other = { ...tender, id: "other", title: "Endpoint" };
  assert.ok(feedback([{ t: tender, status: "won" }])(other) > 0);
  assert.ok(feedback([{ t: tender, status: "no" }])(other) < 0);
  assert.equal(feedback([{ t: tender, status: "won" }])(tender), 0);
});
test("přílohy vracejí zdroj a stranu, plány nemají lhůtu podání", () => {
  assert.match(
    findInPages([{ id: "a", name: "text.pdf", page: 5, url: "", text: "Licence ESET" }], ["ESET"]),
    /text.pdf · str. 5/,
  );
  const source = JSON.stringify({
    updated: "2026-01-01",
    rows: [{ ...tender, published: "2026-01-01", url: "https://example.org", expected: "2026-05-01" }],
  });
  const items = plans(source, ["ESET"], [], false, "2025-12-01", "2026-01-02");
  assert.equal(items[0].kind, "upcoming");
  assert.equal(items[0].deadline, null);
  assert.equal(plans(source, ["ESET"], [], false, "2025-12-01", "2026-06-01").length, 0);
});
test("ÚVO rozlišuje oznámení, výsledky a lhůty částí", () => {
  const components = [
    ["DL-Metadata-Order", "Licence (ID: 456)"],
    ["DL-Metadata-Partner", "Nemocnice (ID: 2)"],
    ["BT-131(d)-Lot", "2027-01-31"],
    ["BT-131(d)-Lot", "2027-02-01"],
  ].map(([key, value]) => ({ key, value }));
  const rows = bulletin({
    bulletinPublishDate: "2027-01-02",
    bulletinItemList: ["Oznámenie o vyhlásení", "Oznámenie o výsledku"].map((name) => ({
      itemData: JSON.stringify({ name, components }),
    })),
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].id, "uvo-456");
  assert.match(rows[0].description, /Různé/);
  assert.equal(rows[0].deadline, "2027-02-01");
});
test("denní změna CRZ vyřadí zneplatněnou smlouvu", () => {
  const rows = new Map();
  const zip = (status: number) =>
    zipSync({
      "crz.xml": strToU8(
        "<zmluvy><zmluva><ID>123</ID><predmet>Licencie ESET</predmet><stav>" +
          status +
          "</stav><ico>0123</ico><ico1>0001</ico1><zs1>Obec</zs1><zs2>ABC</zs2><datum_platnost_do>2027-05-31</datum_platnost_do></zmluva></zmluvy>",
      ),
    });
  crzChanges(zip(2), rows);
  assert.equal(rows.get("crz-123").end, "2027-05-31");
  crzChanges(zip(0), rows);
  assert.equal(rows.size, 0);
});

test("Raynet hledá podle IČO, při opakování mění stejný lead, neposílá nákupní ceny", async (t) => {
  const { rayPayload } = await import("../lib/raynet");
  const calls: { url: string; method: string; body?: string }[] = [];
  const cfg = { instance: "test", login: "a@example.org", key: "test", owners: { a: 42 } };
  const deal = { ...d, ico: "12345678" };
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    calls.push({ url, method: options.method!, body: options.body as string });
    let data: unknown = [];
    if (url.includes("company/"))
      data = [{ regNumber: deal.ico, name: deal.buyer, primaryAddress: { address: { country: "Česká republika" } } }];
    if (options.method === "PUT") data = { id: 123 };
    if (url.endsWith("/lead/123/")) data = { regNumber: deal.ico, notice: "text [TenderRadar tag]" };
    return Response.json({ success: true, data });
  });
  const start = await rayPayload(cfg, deal, "tag");
  assert.equal(await start(), 123);
  assert.equal(calls.at(-1)?.method, "PUT");
  const body = JSON.parse(calls.at(-1)!.body!);
  assert.equal(body.owner, 42);
  assert.equal(body.quote, undefined);
  assert.ok(!body.notice.includes("20000"));
  const update = await rayPayload(cfg, deal, "tag", 123);
  assert.equal(await update(), 123);
  assert.equal(calls.at(-1)?.method, "POST");
  assert.match(calls.at(-1)!.url, /\/lead\/123\/$/);
  await assert.rejects(rayPayload(cfg, { ...deal, country: "SK" }, "tag"));
  await assert.rejects(rayPayload(cfg, deal, "other", 123));
});

test("stejný název a odběratel ve dvou zemích ani různá čísla ÚVO nesplynou", async () => {
  const { cluster, canonFields } = await import("../lib/dedupe");
  const cz = { ...tender, title: "Obnova licencí" };
  const sk = { ...cz, id: "uvo-1", source: "ÚVO" as const, country: "SK" as const };
  assert.equal(cluster([cz, sk, { ...sk, id: "uvo-2" }]).length, 3);
  assert.notEqual(canonFields(cz)[1], canonFields({ ...cz, country: "SK" })[1]);
});

test("rok je jen signál a import ceníku vyžaduje kontrolu platnosti", async () => {
  const { yearHint } = await import("../lib/renewals");
  const hint = yearHint("Licence 2027–2028", "2026-01-01");
  assert.equal(hint?.end, "");
  assert.equal(hint?.year, 2028);
  assert.equal(reminder(hint!.end), undefined);
  assert.equal(price({ ...q, imported: true }), null);
  assert.ok(price({ ...q, imported: true, listValid: q.valid }));
});

test("slovník rozšiřuje celé fráze bez samostatných obecných slov", async () => {
  const { matcher } = await import("../lib/match");
  const { terms } = await import("../lib/sources/nen");
  const { tedPhrases } = await import("../lib/sources/ted");
  const keys = expand(["EDR", "firewall"]);
  const hit = matcher(keys, false);
  assert.ok(hit("Ochrana koncových zariadení pre mesto"));
  assert.ok(hit("Obnova Check Point"));
  assert.ok(!hit("Mobilné drviace zariadenie a ochrana budov"));
  assert.ok(!hit("Ochrana pri práci a zvýšenie bezpečnosti montáže"));
  assert.ok(!matcher(["SOC"], false)("Ventilátory v soc. priestoroch"));
  assert.ok(matcher(["SOC"], false)("Podpora SOC"));
  assert.ok(hit("Rozšírenie ochrany koncových zariadení"));
  assert.ok(!terms(keys).includes("for"));
  assert.ok(tedPhrases(keys).includes("ESET"));
});
