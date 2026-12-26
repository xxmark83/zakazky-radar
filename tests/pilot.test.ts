import test from "node:test";
import assert from "node:assert/strict";
import { searchRadar, type Watch } from "../lib/renewal-search";
import { identify, contractSignal, isIt, validDay, type Renewal } from "../lib/renewals";
import { registryFiles } from "../lib/registry-files";
import { billingConfig, resolveSubscription } from "../lib/subscriptions";
import { approveChanges, blank, publicSnapshot, type Context, type Deal } from "../lib/business";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";

const ctx: Context = {
  org: "sales",
  user: "a",
  members: ["a", "b"],
  role: "admin",
  storage: "postgres",
  ray: true,
  vault: true,
  billing: true,
  canMail: true,
  plan: "Business",
};
const watch: Watch = {
  q: "antivirus",
  owner: "a",
  mail: false,
  country: "",
  synonyms: true,
  days: "180",
  id: "fa0da20d-4c70-4e8d-aade-87755aa18f68",
};
const r: Renewal = {
  id: "r",
  title: "Licence ESET",
  product: "ESET",
  supplier: "ITPro",
  end: "2027-01-30",
  buyer: "Město",
  amount: 80000,
  country: "CZ",
  ico: "01234567",
  currency: "CZK",
  published: "2026-04-04",
  related: 0,
  confidence: "v textu",
  url: "https://example.org",
  evidence: "čl. 8",
};
const d: Deal = {
  ...r,
  kind: "Obnova",
  deadline: r.end,
  due: "",
  person: "a",
  stage: "GO",
  todo: "",
  verified: true,
  reason: "",
  quote: {
    lines: [{ sku: "x", qty: 2, cost: 8 }],
    rate: 1,
    currency: "CZK",
    margin: 20,
    minimum: 15,
    valid: "2099-12-31",
    work: 10,
  },
};
test("okna jsou kumulativní a odliší rok a spornou přílohu", () => {
  const data = searchRadar(
    [
      r,
      { ...r, end: "2027-05-01" },
      { ...r, end: "2027-12-28" },
      { ...r, end: "", year: 2028 },
      { ...r, end: "", conflicts: ["2028-01-01", "2029-01-01"] },
    ],
    watch,
    "2027-01-01",
  );
  assert.equal(data.matched.length, 2);
  assert.deepEqual(data.counts, { 90: 1, 180: 2, 365: 3, 0: 3, year: 1, conflict: 1 });
});
test("přesné výrazy, alternativy, vyloučení a země fungují společně", () => {
  const n = (q: string, country: "CZ" | "SK" = "CZ") =>
    searchRadar([r], { ...watch, q, country }, "2027-01-01").matched.length;
  assert.equal(n("ESET -mesto"), 0);
  assert.equal(n("ESET", "SK"), 0);
  assert.equal(n('"antivirus"'), 0);
  assert.equal(n('Moodle | "Licence ESET"'), 1);
  assert.equal(n("EDR"), 1);
});
test("filmová práva nejsou antivirové licence", () => {
  for (const title of [
    "PROGRAMME LICENCE AGREEMENT",
    "Zmluva o podaní umeleckého výkonu a udelení licencie",
    "Moderátorský výkon a licence",
  ])
    assert.equal(isIt(title), false);
  assert.ok(isIt("Poskytovanie softvéru pre umelecké školy"));
  assert.ok(validDay("2028-02-29"));
  assert.ok(!validDay("2027-02-29"));
});
test("konflikt dat se nezmění v jisté datum, platební lhůta se ignoruje", () => {
  const doc = {
    text: "Platnost licence do 1.4.2028. Splatnost do 2.4.2028.",
    name: "Dodatek",
    page: 5,
    url: "https://example.org",
  };
  const result = contractSignal("ESET", [doc]);
  assert.equal(result?.end, "2028-04-01");
  assert.match(result!.evidence, /Dodatek · str. 5/);
  const conflicting = contractSignal("Licence do 1.4.2027", [doc]);
  assert.equal(conflicting?.end, "");
  assert.deepEqual(conflicting && "conflicts" in conflicting ? conflicting.conflicts : [], ["2027-04-01", "2028-04-01"]);
  assert.equal(contractSignal("Licence ESET", [{ ...doc, text: "Lhůta pro podání nabídky do 01.01.2027" }]), undefined);
});
test("worker načítá pouze vybrané veřejné dokumenty registru", () => {
  const url = "https://smlouvy.gov.cz/smlouva/soubor/123/licence.pdf";
  const rows = [
    { id: "rs-4", version: 42, title: "Licence ESET", buyerIco: "00011223", files: [url, url, "https://example.org/a.pdf"] },
  ];
  for (const terms of [["eset"], ["00011223"]])
    assert.deepEqual(registryFiles(rows, terms), [{ id: "rs-4", version: 42, url, file: "licence.pdf" }]);
  assert.deepEqual(registryFiles(rows, ["ESETX"]), []);
});
test("oprávnění podle Stripe používají pouze jednoznačnou platnou cenu", () => {
  const prices = { Business: "price_B", Professional: "price_P", Starter: "price_S" };
  const config = billingConfig("it", '{"it":"cus_A"}', JSON.stringify(prices));
  assert.equal(config.customer, "cus_A");
  assert.throws(() => billingConfig("it", '{"it":"cus_A","org":"cus_A"}', JSON.stringify(prices)));
  const live = { status: "active", items: { data: [{ price: { id: "price_P" } }] } };
  assert.deepEqual(resolveSubscription([live], prices), { status: "active", plan: "Professional" });
  assert.equal(resolveSubscription([{ ...live, status: "past_due" }], prices).status, "inactive");
  assert.equal(resolveSubscription([live, live], prices).status, "unavailable");
  assert.equal(resolveSubscription([live], { ...prices, Professional: "price_Z" }).status, "unavailable");
});
test("jen čtení nezpřístupní náklady a filtr patří pouze svému autorovi", () => {
  const snap = { board: { deals: [d], proofs: [], watches: [watch] }, version: 1, log: [] };
  const other = publicSnapshot({ ...ctx, user: "b", role: "read" }, snap);
  assert.equal(other.board.deals[0].quote, undefined);
  assert.equal(other.board.watches?.length, 0);
  assert.equal(publicSnapshot(ctx, snap).board.deals[0].quote?.work, 10);
  assert.throws(() => approveChanges(snap.board, blank, { ...ctx, user: "b" }));
  assert.throws(() => approveChanges(blank, snap.board, { ...ctx, minimumMargin: 22 }));
});
test("historie pokračuje po výpadku, vadná odpověď nezmění živá data", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "radar-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  mkdirSync(join(cwd, "data"));
  const out = join(cwd, "data/smlouvy-it.json");
  const before = '{"updated":"2026-10-01","contracts":[]}';
  writeFileSync(out, before);
  const mock = join(cwd, "mock.mjs");
  writeFileSync(
    mock,
    [
      "globalThis.setTimeout=(fn)=>queueMicrotask(fn);",
      "let calls=0;",
      "globalThis.fetch=async (url)=>{",
      'calls++; if(process.env.STOP&&calls>1)return new Response("outage",{status:503});',
      "const id=url.match(/dump_(\\d+_\\d+)/)[1];",
      'if(!process.env.STOP&&id===process.env.FIRST)throw Error("repeated");',
      'return new Response("<root><zaznam><idSmlouvy>2</idSmlouvy><idVerze>4</idVerze><predmet>Licence ESET</predmet><smluvniStrana><ico>123</ico><nazev>Dodavatel</nazev></smluvniStrana><odkaz>https://smlouvy.gov.cz/smlouva/2</odkaz><priloha><odkaz>https://smlouvy.gov.cz/smlouva/soubor/4/a.pdf</odkaz></priloha></zaznam></root>")};',
    ].join("\n"),
  );
  const run = (env: Record<string, string>) =>
    spawnSync(process.execPath, ["--import", mock, resolve("scripts/smlouvy.mjs"), "--history"], {
      cwd,
      env: { NODE_ENV: "test", ...env },
      encoding: "utf8",
    });
  assert.notEqual(run({ STOP: "1" }).status, 0);
  assert.equal(readFileSync(out, "utf8"), before);
  const checkpoint = JSON.parse(readFileSync(join(cwd, "data/.smlouvy-progress.json"), "utf8"));
  assert.equal(checkpoint.rows[0].files.length, 1);
  const resumed = run({ FIRST: checkpoint.first.replace("-", "_") });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(JSON.parse(readFileSync(out, "utf8")).contracts.length, 1);
});

test("platnost objednávky není konec licence a úryvek vynechá adresu", () => {
  const doc = { page: 2, name: "obj.pdf", url: "https://example.org", text: "Praha 1 Platnost objednávky do: 31.12.2028" };
  assert.equal(contractSignal("Licence ESET", [doc]), undefined);
  const result = contractSignal("Licence ESET", [{ ...doc, text: "Praha 1 Platnost licence do: 31.12.2028" }]);
  assert.equal(result?.end, "2028-12-31");
  assert.ok(!result!.evidence.includes("Praha"));
});

test("počet nezamění datum, produkt nebo číslo objednávky za počet kusů", () => {
  for (const t of [
    "licence ESET PROTECT ELITE, do 3. 2. 2027",
    "O-0046/INF/2026 Licence Microsoft 365 E3",
    "Office 365 licence",
    "5ks licence Acrobat Pro, 1ks Adobe CC",
  ])
    assert.equal(identify(t).quantity, undefined);
  assert.equal(identify("Objednávka: 4561007420 licence SPSS, 10 ks").quantity, 10);
  assert.equal(identify("ESET pre 250 licencií").quantity, 250);
  assert.equal(identify("ESET pro 2 027 uživatelů").quantity, 2027);
});
test("konflikt více termínů v předmětu smlouvy vyžaduje kontrolu", () => {
  const signal = contractSignal("Licence do 1.4.2027, podpora do 1.4.2028", []);
  assert.equal(signal?.end, "");
  assert.deepEqual(signal && "conflicts" in signal ? signal.conflicts : [], ["2027-04-01", "2028-04-01"]);
});
