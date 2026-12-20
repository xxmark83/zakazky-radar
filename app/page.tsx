"use client";

import { createContext, Fragment, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GuideChapter } from "@/lib/guide";
import { makeDocx, type Block } from "@/lib/docx";
import { decision, review, type Review } from "@/lib/decision";
import { DecisionNotes, ReviewList } from "./Decision";
import { current, future, schedule, clockText, cutoffText, isOpen, calendarTime, pragueDay } from "@/lib/deadlines";
import { questionsDeadline, winChance } from "@/lib/bidmath";
import { coverSheet, eligibility, referenceList } from "@/lib/templates";
import type { Company, Reference } from "@/lib/company";
import qrcode from "qrcode-generator";
import { MB_LOGO } from "@/lib/logo";
import { areasOf, combine, JOIN, PRESET_SHORT, PRESETS, productIsArea, selectedPresets, upgradeProfile } from "@/lib/presets";
import { diff } from "@/lib/diff";
import { profileKey } from "@/lib/profile-key";
import { REGIONS } from "@/lib/regions";
import type { Analysis, Assessment, Award, BuyerAi, BuyerHistory, Change, Checks, Contract, Draft, Outcome, Score, ScoredTender, Status, WatchedProfile } from "@/lib/types";

const STATUS_LABEL: Record<Status, string> = {
  new: "Nové",
  maybe: "Zvažuji",
  bid: "Připravuji",
  sent: "Podáno",
  won: "Vyhráno",
  lost: "Nevyšlo",
  no: "Ne",
};
// tlačítka u zakázky ve výsledcích hledání
const ACTIONS: { s: Status; label: string; icon: IconName }[] = [
  { s: "maybe", label: "Zvažuji", icon: "star" },
  { s: "bid", label: "Podám", icon: "check" },
  { s: "no", label: "Ne", icon: "x" },
];
// tenké čárové ikony (24×24), aby se dalo rychle zorientovat bez čtení
const ICONS = {
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35",
  board: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z",
  chart: "M3 3v18h18M8 17v-6M13 17V7M18 17v-4",
  bell: "M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0",
  building: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
  money: "M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  pin: "M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Zm0-9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-15v5l3 2",
  sparkle: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9L12 3Z",
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  download: "M12 3v12m0 0-4-4m4 4 4-4M4 21h16",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  cap: "M22 10 12 5 2 10l10 5 10-5ZM6 12v5c3 2 9 2 12 0v-5",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Zm-3-10 2 2 4-4",
  code: "m8 8-4 4 4 4m8-8 4 4-4 4M14 4l-4 16",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  radar: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-4a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm0-6 7-7",
  home: "M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  play: "M8 5v14l11-7z",
  pause: "M8 5v14M16 5v14",
  prev: "M6 5v14M19 5 9 12l10 7z",
  next: "M18 5v14M5 5l10 7-10 7z",
  file: "M14 3H6v18h12V7zM14 3v4h4M9 13h6M9 17h6",
  chat: "M4 5h16v11H9l-5 4z",
  mail: "M3 6h18v12H3zM3 7l9 6 9-6",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  bug: "M9 7a3 3 0 0 1 6 0M8 10h8v5a4 4 0 0 1-8 0zM4 13h4M16 13h4M5 8l3 2M19 8l-3 2M5 19l3-2.5M19 19l-3-2.5",
};
type IconName = keyof typeof ICONS;
function Icon({ n, size = 16 }: { n: IconName; size?: number }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d={ICONS[n]} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

type Tab = "today" | "search" | "board" | "market" | "watch";
const TABS: Record<Tab, string> = {
  today: "Dnes",
  search: "Zakázky",
  board: "Moje zakázky",
  market: "Průzkum trhu",
  watch: "Hlídání",
};
const TAB_ICON: Record<Tab, IconName> = { today: "home", search: "search", board: "board", market: "chart", watch: "bell" };

type ServerState = {
  db: boolean;
  email?: boolean;
  cron?: boolean;
  statuses?: Record<string, Status>;
  profiles?: WatchedProfile[];
  marked?: ScoredTender[];
  morningTips?: ScoredTender[];
  profily?: { updated: string; profiles: number; ok: number; open: number } | null;
  kept?: Kept | null;
  spend?: number | null;
  budget?: number;
  model?: Model;
  ai?: boolean;
  ui?: Record<string, unknown>;
  calendar?: string | null;
  user?: string;
  multi?: boolean;
  owner?: boolean;
  access?: Access; // co smí tento účet hledat (nastavuje vlastník)
  mustSetup2fa?: boolean; // vlastník vyžaduje 2FA a účet ho ještě nemá
};
type Access = { presets: string[] | null; edit: boolean; require2fa?: boolean };
type Buyers = { buyers: { name: string; ico: string | null; added: string }[]; tenders: ScoredTender[] };

// poznámky, AI rozbory, návrhy nabídek a změny – v databázi, bez ní v prohlížeči
type Kept = {
  notes: Record<string, string>;
  analysis: Record<string, Analysis>;
  drafts: Record<string, Draft>;
  changes: Record<string, Change[]>;
  history: Record<string, BuyerAi>;
  checks: Record<string, Checks>;
  results: Record<string, Outcome>;
  assess: Record<string, Assessment>;
  samples: Record<string, Review>;
};
type KeptKind = keyof Kept;
const EMPTY_KEPT: Kept = { notes: {}, analysis: {}, drafts: {}, changes: {}, history: {}, checks: {}, results: {}, assess: {}, samples: {} };
type Keep = <K extends KeptKind>(kind: K, id: string, value: Kept[K][string] | null) => void;

type Model = "opus" | "haiku";
type Prefs = { model: Model; budget: number; slovakia: boolean; morning?: number }; // morning = ranní AI rozbor top tipů
const MODEL_LABEL: Record<Model, string> = { opus: "Opus – přesnější", haiku: "Haiku – asi 40× levnější" };
// co AI potřebuje vědět od komponent: model, jestli je limit vyčerpaný, a kam hlásit útratu
type Ai = { model: Model; noAi: boolean; slovakia: boolean; onCost: (usd: number) => void };
const usd = (v: number) => `${v < 0.01 && v > 0 ? "<0,01" : v.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })} $`;
const thisMonth = () => new Date().toISOString().slice(0, 7);
// sledované = rozpracované zakázky, u kterých hlídáme změny
const ACTIVE: Status[] = ["maybe", "bid", "sent"];

function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
const post = (url: string, body: unknown, signal?: AbortSignal) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal });

// S databází se tyto klíče sdílí mezi zařízeními (lib/store.ts UI_KEYS): výsledky, volby, filtry a vzhled.
const SYNCED = ["zr-results", "zr-fresh", "zr-form", "zr-prefs", "zr-sort", "zr-region", "zr-value", "zr-theme", "zr-visit"];
let syncOn = false;
const syncUi = (key: string, v: unknown) => {
  if (!syncOn || !SYNCED.includes(key)) return;
  // dlouhé popisy zkrátit, ať se stovky výsledků vejdou do limitu požadavku (4,5 MB)
  const value = key === "zr-results" ? (v as ScoredTender[]).map((t) => ({ ...t, description: t.description?.slice(0, 1500) })) : v;
  post("/api/state", { ui: { [key]: value } }).catch(() => {});
};
function save(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {}
  syncUi(key, v);
}

// vzhled je v prohlížeči jako holý text, protože ho čte skript v layout.tsx ještě před vykreslením.
// Kdo si vzhled nikdy nevybral, má Vesmír tmavý (výchozí hodnota ve skriptu v layout.tsx);
// „Podle systému“ se proto ukládá výslovně jako „auto“.
function applyTheme(t: Theme) {
  try {
    localStorage.setItem("zr-theme", t);
  } catch {}
  if (t === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  // barva lišty prohlížeče / appky na ploše
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]');
  const fixed = t === "space-dark" ? "#050608" : t === "space-light" ? "#F1F2EF" : t === "dark" ? "#0c0e14" : t === "light" ? "#f4f6fb" : null;
  metas.forEach((m) => {
    if (!m.dataset.orig) m.dataset.orig = m.content;
    m.content = fixed ?? m.dataset.orig;
  });
}

// po načtení: co je v databázi, přepíše prohlížeč; co v databázi ještě chybí, nahraje se tam
function mergeUi(ui: Record<string, unknown>) {
  const missing: Record<string, unknown> = {};
  for (const k of SYNCED) {
    if (k in ui) {
      if (k === "zr-theme") applyTheme(ui[k] as Theme);
      else
        try {
          localStorage.setItem(k, JSON.stringify(ui[k]));
        } catch {}
      continue;
    }
    try {
      const raw = localStorage.getItem(k);
      if (raw !== null) missing[k] = k === "zr-theme" ? raw : JSON.parse(raw);
    } catch {}
  }
  syncOn = true;
  if (Object.keys(missing).length) post("/api/state", { ui: missing }).catch(() => {});
}

const scoreColor = (s: number) => (s < 0 ? "var(--low)" : s >= 75 ? "var(--good)" : s >= 50 ? "var(--mid)" : "var(--low)");
const scoreLabel = (s: number) => (s < 0 ? "bez AI" : s >= 75 ? "sedí" : s >= 50 ? "částečně" : "slabě");
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// dnešek v místním čase (ne UTC – kolem půlnoci by jinak ukazoval včerejšek)
const today = () => pragueDay();
// uložené výsledky bez zakázek, kterým mezitím prošla lhůta
const loadResults = () => load<ScoredTender[]>("zr-results", []).filter(t => isOpen(t)).map(t => current(t));

// Skóre se pamatují podle textu „Co nabízím“ (lib/profile-key.ts) – po jeho změně AI hodnotí znovu.
const SCORE_CAP = 5000;
const loadScores = (profile: string) =>
  load<Record<string, Record<string, Score>>>("zr-scores", {})[profileKey(profile)] ?? {};
function saveScores(profile: string, add: Record<string, Score>) {
  const all = load<Record<string, Record<string, Score>>>("zr-scores", {});
  const key = profileKey(profile);
  // nejnovější nakonec, nejstarší nad limit pryč; od ostatních profilů nechat nejvýš dva
  const merged = Object.entries({ ...all[key], ...add }).slice(-SCORE_CAP);
  save("zr-scores", { [key]: Object.fromEntries(merged), ...Object.fromEntries(Object.entries(all).filter(([k]) => k !== key).slice(0, 2)) });
}

function download(name: string, text: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// tabulka pro Excel: středník a BOM, aby se správně načetla čeština
function exportCsv(rows: ScoredTender[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Skóre", "Název", "Zadavatel", "Zdroj", "Lhůta", "Hodnota", "Produkt", "Proč", "Odkaz", "Oblast"],
    ...rows.map((t) => [t.score < 0 ? "" : t.score, t.title, t.buyer, t.source, schedule(t).map(cutoffText).join(" | "), t.value ? Math.round(t.value) : "", t.product, t.reason, t.url, areasOf(t).join(", ")]),
  ].map((r) => r.map(esc).join(";"));
  download(`zakazky-${today()}.csv`, "\uFEFF" + lines.join("\r\n"), "text/csv;charset=utf-8");
}

// lhůta do kalendáře s připomenutím 2 dny předem
function exportIcs(t: ScoredTender) {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const text = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//zakazky-radar//CS",
    ...schedule(t).flatMap((d, i) => [
    "BEGIN:VEVENT",
    `UID:${esc(t.id)}-${esc(d.lot ?? String(i))}@zakazky-radar`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    calendarTime(d),
    `SUMMARY:${esc(`Lhůta ${d.lot ?? ""} · ${t.title}`)}`,
    `DESCRIPTION:${esc(`${t.buyer}\n${t.url}`)}`,
    ...(typeof t.url === "string" ? [`URL:${esc(t.url)}`] : []),
    "BEGIN:VALARM",
    "TRIGGER:-P2D",
    "ACTION:DISPLAY",
    "DESCRIPTION:Lhůta za 2 dny",
    "END:VALARM",
    "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
  download(`lhuta-${t.id}.ics`, text, "text/calendar");
}

const money = (v: number | null, c: string | null = "CZK") =>
  v ? `${Math.round(v).toLocaleString("cs-CZ")} ${c ?? ""}` : "hodnota neuvedena";
// krátce pro přehled: 2,4 mil. Kč
const moneyShort = (v: number) =>
  v >= 1e6 ? `${(v / 1e6).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} mil. Kč` : `${Math.round(v / 1e3)} tis. Kč`;

export default function Home() {
  const [tab, setTab] = useState<Tab>("today");
  const [form, setForm] = useState({ ...PRESETS[0], days: 30, minScore: 40 });
  const [server, setServer] = useState<ServerState>({ db: false });
  const [statuses, setStatuses] = useState<Record<string, Status>>({});
  const [marked, setMarked] = useState<Record<string, ScoredTender>>({});
  const [detail, setDetail] = useState<ScoredTender | null>(null);
  const [competitor, setCompetitor] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);
  const [kept, setKept] = useState<Kept>(EMPTY_KEPT);
  const [spent, setSpent] = useState(0);
  const [prefs, setPrefs] = useState<Prefs>({ model: "haiku", budget: 5, slovakia: false });
  const [ready, setReady] = useState(false);
  // po načtení dat z databáze se záložky s výsledky vykreslí znovu
  const [synced, setSynced] = useState(0);
  // sledovaní zadavatelé a jejich otevřené zakázky
  const [buyers, setBuyers] = useState<Buyers>({ buyers: [], tenders: [] });
  const loadBuyers = () =>
    fetch("/api/buyers")
      .then((r) => r.json())
      .then((d) => d.buyers && setBuyers(d))
      .catch(() => {});
  useEffect(() => {
    loadBuyers();
  }, []);
  const toggleBuyer = async (name: string) => {
    const watched = buyers.buyers.some((b) => b.name === name);
    const res = await post("/api/buyers", watched ? { remove: name } : { add: name });
    const d = await res.json();
    if (!res.ok) return setToast({ text: d.error ?? "Nepodařilo se uložit" });
    setToast({ text: watched ? `Už nesleduješ ${name}` : `Sleduješ ${name} – dám vědět o každé nové zakázce` });
    loadBuyers();
  };

  // nové ověření pro citlivé kroky (ReauthCtx)
  const [reauth, setReauth] = useState<((ok: boolean) => void) | null>(null);
  const ask = () => new Promise<boolean>((resolve) => setReauth(() => resolve));

  // sledovaní konkurenti
  const [competitors, setCompetitors] = useState<{ name: string; added: string }[]>([]);
  useEffect(() => {
    fetch("/api/competitors")
      .then((r) => r.json())
      .then((d) => d.competitors && setCompetitors(d.competitors))
      .catch(() => {});
  }, []);
  const toggleCompetitor = async (name: string) => {
    const watched = competitors.some((c) => c.name === name);
    const res = await post("/api/competitors", watched ? { remove: name } : { add: name });
    const d = await res.json();
    if (!res.ok) return setToast({ text: d.error ?? "Nepodařilo se uložit" });
    setCompetitors(d.competitors);
    setToast({ text: watched ? `Už nesleduješ ${name}` : `Sleduješ ${name} – dám vědět, když vyhraje` });
  };

  // offline: appka z plochy ukáže poslední uložená data (service worker), tady jen upozornění
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    // navigator.onLine umí hlásit „offline“, i když připojení funguje (VPN, přepnutí sítě, probuzení počítače).
    // Proto se ptáme serveru: malý soubor mimo mezipaměť. Dokud hláška svítí, zkoušíme to znovu každých 15 s.
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stop = false;
    const reachable = () =>
      fetch(`/icon.svg?ping=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(6000) }).then(
        (r) => r.ok,
        () => false,
      );
    const on = async () => {
      clearTimeout(timer);
      if (navigator.onLine) return setOffline(false);
      const ok = await reachable();
      if (stop) return;
      setOffline(!ok);
      if (!ok || !navigator.onLine) timer = setTimeout(on, ok ? 60_000 : 15_000);
    };
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      stop = true;
      clearTimeout(timer);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);

  // detail jako krok v historii: tlačítko/gesto Zpět na telefonu detail zavře, místo aby odešlo z appky
  const detailOpen = Boolean(detail);
  useEffect(() => {
    if (!detailOpen) return;
    // stav Next.js zachovat (bez něj by Next při Zpět načetl stránku znovu)
    history.pushState({ ...history.state, zrDetail: true }, "");
    const back = () => setDetail(null);
    window.addEventListener("popstate", back);
    return () => {
      window.removeEventListener("popstate", back);
      if (history.state?.zrDetail) history.back();
    };
  }, [detailOpen]);

  // upozornění na telefonu vede na /?z=<id zakázky>: otevřít rovnou její detail
  const [linked, setLinked] = useState<string | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("z");
    if (!id) return;
    setLinked(id);
    history.replaceState(history.state, "", location.pathname);
  }, []);
  useEffect(() => {
    if (!linked || !ready) return;
    const local = marked[linked] ?? load<ScoredTender[]>("zr-results", []).find((t) => t.id === linked) ?? buyers.tenders.find((t) => t.id === linked);
    setLinked(null);
    if (local) return setDetail(local);
    // zakázku z ranního běhu prohlížeč ještě nezná – vezme se ze serveru
    fetch(`/api/tender?id=${encodeURIComponent(linked)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => (d?.tender ? setDetail(d.tender) : setToast({ text: "Zakázku z upozornění se nepodařilo najít – zkus Hledat znovu." })))
      .catch(() => {});
  }, [linked, ready]);

  // poslední návštěva: co je novější, je „nové od minula“. Pauza nad 30 min = nová návštěva.
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    if (!ready) return;
    const v = load<{ last?: string; prev?: string }>("zr-visit", {});
    const now = new Date().toISOString();
    const away = !v.last || Date.now() - new Date(v.last).getTime() > 30 * 60_000;
    const next = away ? { prev: v.last ?? now, last: now } : { ...v, last: now };
    setSince(next.prev ?? null);
    save("zr-visit", next);
  }, [ready, synced]);

  // po prvním hledání se na mobilu volby sbalí a výsledky jsou hned nahoře
  const [hasResults, setHasResults] = useState(false);
  useEffect(() => setHasResults(load<ScoredTender[]>("zr-results", []).length > 0), [synced]);

  useEffect(() => {
    const last = load<{ form?: typeof form }>("zr-form", {});
    if (last.form) setForm(upgradeProfile(last.form));
    const local = () => {
      setStatuses(load("zr-status", {}));
      setMarked(load("zr-marked", {}));
      setKept({ ...EMPTY_KEPT, ...load<Partial<Kept>>("zr-kept", {}) });
      const sp = load<{ month: string; usd: number }>("zr-spend", { month: "", usd: 0 });
      setSpent(sp.month === thisMonth() ? sp.usd : 0);
    };
    fetch("/api/state")
      .then((r) => r.json())
      .then((s: ServerState) => {
        setServer(s);
        // jiný uživatel na stejném zařízení: data předchozího z prohlížeče smazat, ať se nepomíchají
        if (load<string | null>("zr-user", null) !== (s.user ?? "")) {
          try {
            for (const k of Object.keys(localStorage)) if (k.startsWith("zr-")) localStorage.removeItem(k);
          } catch {}
          save("zr-user", s.user ?? "");
          if (s.multi) return location.reload(); // načíst znovu už jen s daty tohoto uživatele
        }
        if (s.db) {
          mergeUi(s.ui ?? {});
          const f = load<{ form?: typeof form }>("zr-form", {});
          if (f.form) setForm(upgradeProfile(f.form));
          setSynced((n) => n + 1);
        }
        setPrefs({ model: s.model ?? "haiku", budget: s.budget ?? 5, slovakia: false, ...load<Partial<Prefs>>("zr-prefs", {}) });
        if (s.db) {
          setStatuses(s.statuses ?? {});
          setMarked(Object.fromEntries((s.marked ?? []).map((t) => [t.id, t])));
          setKept({ ...EMPTY_KEPT, ...s.kept });
          setSpent(s.spend ?? 0);
        } else local();
      })
      .catch(local)
      .finally(() => setReady(true));
  }, []);

  const keep: Keep = (kind, id, value) => {
    setKept((cur) => {
      const part = { ...cur[kind] } as Record<string, unknown>;
      if (value === null || value === "") delete part[id];
      else part[id] = value;
      const next = { ...cur, [kind]: part };
      if (!server.db) save("zr-kept", next);
      return next;
    });
    if (server.db) post("/api/state", { kept: { kind, id, value } });
  };

  const onCost = (c: number) => {
    if (!c) return;
    setSpent((cur) => {
      const next = cur + c;
      if (!server.db) save("zr-spend", { month: thisMonth(), usd: next });
      return next;
    });
  };
  const ai: Ai = { model: prefs.model, noAi: !server.db || !server.ai || spent >= prefs.budget, slovakia: prefs.slovakia, onCost };
  // vybraná volba a úpravy „Co hledám“ se sdílí i bez hledání
  useEffect(() => {
    if (!ready) return;
    const id = setTimeout(() => save("zr-form", { form }), 800);
    return () => clearTimeout(id);
  }, [form, ready]);

  const savePrefs = (p: typeof prefs) => {
    setPrefs(p);
    save("zr-prefs", p);
  };

  const [toast, setToast] = useState<{ text: string; undo?: () => void } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  const applyStatus = (t: ScoredTender, s: Status) => {
    setStatuses((cur) => {
      const next = { ...cur, [t.id]: s };
      if (s === "new") delete next[t.id];
      if (!server.db) save("zr-status", next);
      return next;
    });
    setMarked((cur) => {
      const next = { ...cur, [t.id]: t };
      if (s === "new") delete next[t.id];
      if (!server.db) save("zr-marked", next);
      return next;
    });
    if (server.db) post("/api/state", { status: { tender: t, value: s } });
  };

  // změny u sledovaných zakázek: uložit seznam změn a novou podobu zakázky
  const applyChanges = (found: { tender: ScoredTender; changes: Change[] }[]) => {
    for (const f of found) {
      keep("changes", f.tender.id, [...(kept.changes[f.tender.id] ?? []), ...f.changes]);
      applyStatus(f.tender, statuses[f.tender.id]);
    }
    if (found.length)
      setToast({ text: `Změna u ${found.length} ${found.length === 1 ? "sledované zakázky" : "sledovaných zakázek"} – viz Moje zakázky` });
  };
  const active = () => Object.values(marked).filter((t) => ACTIVE.includes(statuses[t.id]));
  const checkResults = (results: ScoredTender[]) => {
    setHasResults(results.length > 0);
    const byId = new Map(results.map((r) => [r.id, r]));
    applyChanges(
      active().flatMap((t) => {
        const now = byId.get(t.id);
        const changes = now ? diff(t, now) : [];
        return changes.length ? [{ tender: { ...t, ...now, score: t.score, reason: t.reason }, changes }] : [];
      }),
    );
  };

  // jednou denně porovnat sledované zakázky s čerstvými daty z profilů zadavatelů
  useEffect(() => {
    if (!ready || load("zr-checked", "") === today()) return;
    const list = active();
    save("zr-checked", today());
    if (!list.length) return;
    post("/api/changes", { tenders: list })
      .then((r) => r.json())
      .then((d) => applyChanges(d.found ?? []))
      .catch(() => {});
  }, [ready]);

  const setStatus = (t: ScoredTender, s: Status) => {
    const prev = statuses[t.id] ?? "new";
    applyStatus(t, s);
    if (s === "no") setToast({ text: "Zakázka skryta", undo: () => applyStatus(t, prev) });
    else if (s === "maybe") setToast({ text: "Zvažuješ – najdeš v Moje zakázky", undo: () => applyStatus(t, prev) });
    else if (s === "bid") setToast({ text: "Přidáno do Moje zakázky → Připravuji" });
    else if (s === "won") setToast({ text: "Gratuluji k výhře!" });
  };

  // na široké obrazovce je detail vedle seznamu, ne přes něj
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1200px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const split = Boolean(detail && wide);
  const sideForm = tab === "search" || tab === "market" || tab === "watch";

  // co smí účet hledat: když zvolená oblast není povolená (nebo bez práva úprav nesedí text), přepnout na povolenou
  const access: Access = server.access ?? { presets: null, edit: true };
  useEffect(() => {
    if (!ready || !server.access) return;
    const a = server.access;
    const names = selectedPresets(form.name);
    const ok = names.length && names.every((n) => !a.presets || a.presets.includes(n));
    const c = ok ? combine(PRESETS.map((p) => p.name).filter((n) => names.includes(n))) : null;
    const same = c && c.profile === form.profile && c.keywords === form.keywords && c.cpv === form.cpv;
    if (ok && (a.edit || same)) return;
    const first = PRESETS.find((p) => !a.presets || a.presets.includes(p.name));
    if (first) setForm({ ...form, ...combine(ok ? names : [first.name]) });
  }, [ready, server.access, form.name]);

  // rozpracované zakázky – číslo u záložky Moje zakázky
  const working = Object.values(statuses).filter((s) => s === "maybe" || s === "bid" || s === "sent").length;

  // vlastník vyžaduje 2FA: dokud ho účet nemá, jen obrazovka s nastavením
  if (server.mustSetup2fa)
    return (
      <ReauthCtx.Provider value={ask}>
        <main className="login">
          <div className="card login-card setup-2fa">
            <svg viewBox="0 0 456 312" width="52" height="36" aria-hidden="true">
              <path fill="var(--accent)" fillRule="evenodd" d={MB_LOGO} />
            </svg>
            <h1>Zapni dvoufázové ověření</h1>
            <p className="sub">Správce účtů ho vyžaduje. Bez něj se do aplikace nedostaneš – trvá to minutu.</p>
            <SecurityPanel onEnabled={() => location.reload()} compact />
            <button className="ghost logout" onClick={() => fetch("/api/logout", { method: "POST" }).finally(() => location.replace("/login"))}>
              Odhlásit
            </button>
          </div>
        </main>
        {reauth && <ReauthDialog done={(ok) => (reauth(ok), setReauth(null))} />}
      </ReauthCtx.Provider>
    );

  return (
    <ReauthCtx.Provider value={ask}>
      <header className="top">
        <div className="top-in">
          <div className="brand">
            <svg viewBox="0 0 456 312" width="35" height="24" aria-hidden="true">
              <path fill="var(--accent)" fillRule="evenodd" d={MB_LOGO} />
            </svg>
            <span>Zakázky radar</span>
          </div>
          <div className="top-right">
          <nav className="tabs">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
                <Icon n={TAB_ICON[t]} />
                <span className="long">{TABS[t]}</span>
                <span className="short">{TAB_SHORT[t]}</span>
                {t === "board" && working > 0 && <span className="badge">{working}</span>}
              </button>
            ))}
          </nav>
          <button className="icon gear" onClick={() => setSettings(true)} aria-label="Nastavení" title="Nastavení">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-2-1.2L14.5 3h-4l-.4 2.6a7.4 7.4 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 2 1.2l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z"
              />
            </svg>
          </button>
          </div>
        </div>
      </header>
    <KeptCtx.Provider value={kept}>
    <KeywordsCtx.Provider value={form.keywords}>
    <AreasCtx.Provider value={access.presets}>
    <main className={`${tab === "search" && hasResults ? "compact" : ""} ${split ? "split" : ""}`}>
      {offline && <div className="warn offline">Jsi offline – vidíš poslední uložená data. Hledání a AI počkají na připojení.</div>}
      <PullToRefresh disabled={Boolean(detail || settings || competitor)} />
      <section className="hero">
        <h1>{HEADINGS[tab]}</h1>
        <p className="sub">
          {tab === "today"
            ? new Date().toLocaleDateString("cs-CZ", { weekday: "long", day: "numeric", month: "long" })
            : tab === "board"
            ? "Zakázky, se kterými pracuješ – přetáhni kartu do dalšího sloupce, jak postupuješ."
            : "AI projde nové veřejné zakázky v celé ČR a vybere ty, kde máš reálnou šanci."}
        </p>
        {tab !== "board" && tab !== "today" && (
        <div className="sources">
          <span>
            <span className="live" aria-hidden="true" />
            <b>Česko:</b> TED, NEN,{" "}
            {server.profily ? `${server.profily.ok.toLocaleString("cs-CZ")} profilů zadavatelů` : "profily zadavatelů"}, dynamické
            nákupní systémy
          </span>
          {prefs.slovakia && (
            <span>
              <b>Slovensko:</b> TED
            </span>
          )}
          {server.profily && <span className="muted">aktualizováno {new Date(server.profily.updated).toLocaleDateString("cs-CZ")}</span>}
        </div>
        )}
      </section>

      {/* na širokém displeji je „Co hledáš“ panel vlevo a výsledky vpravo */}
      <div className={`workspace ${sideForm ? "with-side" : ""}`}>
        {sideForm && (
          <aside className="side">
            <ProfileForm form={form} setForm={setForm} tab={tab} compact={tab === "search" && hasResults} access={access} />
          </aside>
        )}
        <div className="content">
          {ready && !server.db && <p className="note">Lokální režim · Placená AI a hlídání vyžadují Redis pro kontrolu limitu. Ruční hledání funguje dál.</p>}
          {tab === "today" && <DataStrip open={() => setSettings(true)} />}
          {tab === "today" && (
            <TodayTab
              morning={server.morningTips ?? []}
              key={synced}
              since={since}
              statuses={statuses}
              marked={marked}
              kept={kept}
              changes={kept.changes}
              buyers={buyers}
              setStatus={setStatus}
              openDetail={setDetail}
              goSearch={() => setTab("search")}
              goBoard={() => setTab("board")}
            />
          )}
          {tab === "search" && (
            <SearchTab
              keep={keep}
              since={since}
              activeId={detail?.id ?? null}
              wide={wide}
              key={synced}
              form={form}
              statuses={statuses}
              marked={marked}
              setStatus={setStatus}
              openDetail={setDetail}
              profily={server.profily?.ok}
              ai={ai}
              onResults={checkResults}
            />
          )}
          {tab === "board" && (
            <BoardTab key={synced} statuses={statuses} marked={marked} changes={kept.changes} setStatus={setStatus} openDetail={setDetail} />
          )}
          {tab === "market" && <MarketTab form={form} slovakia={prefs.slovakia} openCompetitor={setCompetitor} />}
          {tab === "watch" && (
            <WatchTab
              form={form}
              server={server}
              setServer={setServer}
              buyers={buyers}
              toggleBuyer={toggleBuyer}
              competitors={competitors}
              toggleCompetitor={toggleCompetitor}
              openCompetitor={setCompetitor}
            />
          )}
        </div>
      </div>
      <footer className="foot">
        Zakázky radar <button className="link" onClick={() => setSettings(true)}>v{VERSION}</button>
      </footer>
    </main>
    </AreasCtx.Provider>
    </KeywordsCtx.Provider>
    </KeptCtx.Provider>
      {settings && (
        <Settings
          close={() => setSettings(false)}
          prefs={prefs}
          setPrefs={savePrefs}
          spent={spent}
          server={server}
        />
      )}
      {detail && (
        <Detail
          t={marked[detail.id] ?? detail}
          profile={form.profile}
          keywords={form.keywords}
          status={statuses[detail.id] ?? "new"}
          setStatus={setStatus}
          kept={kept}
          keep={keep}
          ai={ai}
          openCompetitor={setCompetitor}
          watching={buyers.buyers.some((b) => b.name === (marked[detail.id] ?? detail).buyer)}
          split={wide}
          marked={marked}
          toggleBuyer={toggleBuyer}
          close={() => setDetail(null)}
        />
      )}
      {competitor && (
        <Competitor
          name={competitor}
          slovakia={prefs.slovakia}
          watching={competitors.some((c) => c.name === competitor)}
          toggle={() => toggleCompetitor(competitor)}
          close={() => setCompetitor(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo!();
                setToast(null);
              }}
            >
              Vrátit
            </button>
          )}
        </div>
      )}
      {reauth && <ReauthDialog done={(ok) => (reauth(ok), setReauth(null))} />}
    </ReauthCtx.Provider>
  );
}

// na mobilu se celé názvy nevejdou do jednoho řádku
const TAB_SHORT: Record<Tab, string> = { today: "Dnes", search: "Zakázky", board: "Moje", market: "Trh", watch: "Hlídání" };

const VERSION = process.env.APP_VERSION;

type Theme = "auto" | "light" | "dark" | "space-dark" | "space-light";
const THEMES: Record<Theme, string> = { auto: "Podle systému", light: "Světlý", dark: "Tmavý", "space-dark": "Vesmír tmavý", "space-light": "Vesmír světlý" };

type SettingsGroup = "firma" | "alerts" | "ai" | "account";
const SETTINGS_GROUPS: [SettingsGroup, string][] = [
  ["firma", "Firma"],
  ["alerts", "Upozornění"],
  ["ai", "AI a data"],
  ["account", "Účet"],
];

function Settings(props: {
  close: () => void;
  prefs: Prefs;
  setPrefs: (p: Prefs) => void;
  spent: number;
  server: ServerState;
}) {
  const { close, prefs, setPrefs, spent, server } = props;
  // nastavení ve 4 skupinách, poslední otevřená se pamatuje
  const [group, setGroup] = useState<SettingsGroup>(() => {
    try {
      const g = localStorage.getItem("zr-settings-tab") as SettingsGroup | null;
      return g && SETTINGS_GROUPS.some(([k]) => k === g) ? g : "firma";
    } catch {
      return "firma";
    }
  });
  const pickGroup = (g: SettingsGroup) => {
    setGroup(g);
    try {
      localStorage.setItem("zr-settings-tab", g);
    } catch {}
    document.querySelector(".drawer.settings")?.scrollTo({ top: 0 });
  };
  const [theme, setTheme] = useState<Theme>("auto");
  useEffect(() => {
    setTheme((document.documentElement.dataset.theme as Theme) ?? "auto");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const choose = (t: Theme) => {
    setTheme(t);
    applyTheme(t);
    syncUi("zr-theme", t);
  };
  const pct = Math.min(100, (spent / prefs.budget) * 100);

  return (
    <div className="drawer-bg" onClick={close}>
      <aside className="drawer settings" role="dialog" aria-modal="true" aria-label="Nastavení" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h2 className="drawer-title">Nastavení</h2>
          <button className="icon" onClick={close} aria-label="Zavřít">
            ×
          </button>
        </div>
        <nav className="settings-tabs" aria-label="Části nastavení">
          {SETTINGS_GROUPS.map(([k, label]) => (
            <button key={k} className={group === k ? "on" : ""} onClick={() => pickGroup(k)}>
              {label}
            </button>
          ))}
        </nav>

        {group === "firma" && (
          <>
        {server.db && <CompanyPanel />}

        {!server.db && <p className="note">Firemní profil a reference potřebují databázi (Upstash).</p>}
          </>
        )}
        {group === "alerts" && (
          <>
        <DataStatus part="mail" />
        <PushSettings db={server.db} />

        <h3 className="sec">Kalendář lhůt</h3>
        {server.calendar ? (
          <CalendarLink k={server.calendar} />
        ) : (
          <p className="note">Kalendář potřebuje databázi (Upstash).</p>
        )}

          </>
        )}
        {group === "ai" && (
          <>
        <h3 className="sec">AI a útrata</h3>
        <div className="budget">
          <div className="budget-row">
            <b>{usd(spent)}</b>
            <span>
              z {prefs.budget} $ tento měsíc{server.db ? " včetně rezervací" : " (historie prohlížeče)"}
            </span>
          </div>
          <div className="meter">
            <span style={{ width: `${pct}%`, background: pct >= 100 ? "var(--bad)" : pct >= 80 ? "var(--mid)" : "var(--good)" }} />
          </div>
          {!server.db && <p className="note">Placená AI je vypnutá. Měsíční rozpočet vyžaduje připojení k Redisu. Hledání zůstává dostupné.</p>}
          {server.db && spent >= prefs.budget && (
            <p className="note">Limit je vyčerpaný. Nové zakázky se zobrazí bez AI hodnocení, posouzení jsou vypnutá.</p>
          )}
        </div>
        <label>Model pro hodnocení a posouzení</label>
        <div className="flow">
          {(Object.keys(MODEL_LABEL) as Model[]).map((m) => (
            <button key={m} className={prefs.model === m ? "on" : ""} onClick={() => setPrefs({ ...prefs, model: m })}>
              {MODEL_LABEL[m]}
            </button>
          ))}
        </div>
        <label>Měsíční limit</label>
        <select value={prefs.budget} onChange={(e) => setPrefs({ ...prefs, budget: Number(e.target.value) })}>
          {[1, 2, 5, 10, 20].map((b) => (
            <option key={b} value={b}>
              {b} $
            </option>
          ))}
        </select>
        <p className="note">
          Limit hlídá appka. Pevný strop nastav i v console.anthropic.com → Settings → Limits, ten platí vždy.
        </p>
        <label>Ranní posouzení nejlepších zakázek</label>
        <select value={prefs.morning ?? 0} onChange={(e) => setPrefs({ ...prefs, morning: Number(e.target.value) })}>
          <option value={0}>vypnuto</option>
          <option value={1}>1 zakázka denně (asi 1–5 centů)</option>
          <option value={2}>2 zakázky denně</option>
          <option value={3}>3 zakázky denně</option>
        </select>
        <p className="note">
          Ráno AI přečte dokumentaci nejlepších nových zakázek (skóre 75+) a udělá posouzení zakázky: verdikt přijde rovnou
          v e-mailu a na kartě hned vidíš, jestli tě nezastaví obrat, reference nebo cena. Počítá se do měsíčního limitu.
        </p>

        <h3 className="sec">Zdroje zakázek</h3>
        <div className="src-group">
          <b>Česká republika</b>
          <span>Vždy zapnuto: TED, NEN, profily zadavatelů (E-ZAK, Tender arena, eGORDION, PROEBIZ, Vhodné uveřejnění a další)</span>
        </div>
        <label className="src-group toggle">
          <input
            type="checkbox"
            checked={prefs.slovakia}
            onChange={(e) => setPrefs({ ...prefs, slovakia: e.target.checked })}
          />
          <span>
            <b>Slovenská republika</b>
            <span>Volitelně: TED (zakázky nad evropským limitem). Platí pro hledání, průzkum trhu i profil konkurenta.</span>
          </span>
        </label>

        <DataStatus part="data" />
        <h3 className="sec">Připojení</h3>
        <Check ok={server.ai && server.db} label="AI hodnocení (ANTHROPIC_API_KEY a Redis pro měření limitu)" />
        <Check ok={server.db} label="Databáze – stejná data na všech zařízeních (Upstash)" />

          </>
        )}
        {group === "account" && (
          <>
        <h3 className="sec">Vzhled</h3>
        <div className="flow">
          {(Object.keys(THEMES) as Theme[]).map((t) => (
            <button key={t} className={theme === t ? "on" : ""} onClick={() => choose(t)}>
              {THEMES[t]}
            </button>
          ))}
        </div>

        {server.owner && <GuideList />}

        {server.db && <SecurityPanel />}

        {server.multi && server.owner && <AdminPanel />}

        {server.multi && (
          <>
            <h3 className="sec">Účet</h3>
            <p className="note">
              Přihlášen jako <b>{server.user}</b>. Každý účet má vlastní zakázky, poznámky, sledování i nastavení.
            </p>
          </>
        )}

        <h3 className="sec">O aplikaci</h3>
        <p className="note">
          Zakázky radar, verze <b>{VERSION}</b>
        </p>
        <button
          className="ghost logout"
          onClick={() =>
            fetch("/api/logout", { method: "POST" })
              .then(async () => {
                // nic z tohoto účtu nenechat v prohlížeči (sdílený počítač, offline kopie)
                for (const k of Object.keys(localStorage)) if (k.startsWith("zr-")) localStorage.removeItem(k);
                if ("caches" in window) await caches.delete("zr-data-v1");
              })
              .finally(() => location.replace("/login"))
          }
        >
          Odhlásit toto zařízení
        </button>
          </>
        )}
      </aside>
    </div>
  );
}

const HEADINGS: Record<Tab, string> = {
  today: "Dnes",
  search: "Zakázky, které sedí na tvou nabídku",
  board: "Moje zakázky",
  market: "Průzkum trhu",
  watch: "Hlídání e-mailem",
};

const PRESET_ICON: Record<string, IconName> = {
  "CRM a zákaznické portály": "users",
  "Vzdělávací portál": "cap",
  "Kybernetická bezpečnost": "shield",
  "Zakázky na míru (živnost)": "code",
  "MM security": "bug",
};

const PRESET_HINT: Record<string, string> = {
  "CRM a zákaznické portály": "Malé CRM, klientské a občanské portály, helpdesk",
  "Vzdělávací portál": "E-learning, LMS, povinná školení zaměstnanců",
  "Kybernetická bezpečnost": "GAP analýza NIS2, SIEM a SOC, endpoint a antivirus",
  "Zakázky na míru (živnost)": "Aplikace, evidence, portály a weby do 2 mil. Kč",
  "MM security": "Penetrační testy aplikací, infrastruktury a API, revize kódu",
};

type Form = (typeof PRESETS)[number] & { days: number; minScore: number };

function ProfileForm(props: { form: Form; setForm: (f: Form) => void; tab: Tab; compact?: boolean; access: Access }) {
  const { form, setForm, tab, compact, access } = props;
  const [open, setOpen] = useState(false);
  // jen oblasti, které účet smí hledat (vlastník má všechny)
  const allowed = PRESETS.filter((p) => !access.presets || access.presets.includes(p.name));
  const selected = selectedPresets(form.name);
  const toggle = (name: string) => {
    const next = selected.includes(name) ? selected.filter((n) => n !== name) : [...selected, name];
    if (!next.length) return; // aspoň jedna oblast zůstane
    // pořadí podle karet, ať je název vždy stejný (a paměť AI skóre ho pozná)
    setForm({ ...form, ...combine(PRESETS.map((p) => p.name).filter((n) => next.includes(n))) });
  };
  const all = selected.length === allowed.length;
  return (
    <div className={`card profile ${compact && !open ? "folded" : ""}`}>
      {compact && (
        <button className="profile-summary" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="preset-ic">
            <Icon n={selected.length === 1 ? (PRESET_ICON[selected[0]] ?? "search") : "radar"} size={18} />
          </span>
          <span>
            <small>Hledáš</small>
            <b>{selected.length > 1 ? selected.map((n) => PRESET_SHORT[n] ?? n).join(", ") : form.name}</b>
          </span>
          <span className="chev" aria-hidden="true">
            {open ? "▴" : "▾"}
          </span>
        </button>
      )}
      <div className="step">
        <span>{allowed.length > 1 ? "Co hledáš – vyber jednu nebo víc oblastí" : "Co hledáš"}</span>
        {allowed.length > 1 && (
          <button
            className="link"
            onClick={() => setForm({ ...form, ...combine(all ? [allowed[0].name] : allowed.map((p) => p.name)) })}
          >
            {all ? "Jen první" : "Vybrat všechny"}
          </button>
        )}
      </div>
      <div className="presets">
        {allowed.map((p) => (
          <button
            key={p.name}
            className={`preset ${selected.includes(p.name) ? "on" : ""}`}
            onClick={() => toggle(p.name)}
            aria-pressed={selected.includes(p.name)}
          >
            <span className="preset-ic">
              <Icon n={PRESET_ICON[p.name] ?? "search"} size={20} />
            </span>
            <span className="preset-text">
              <b>{p.name}</b>
              <span>{PRESET_HINT[p.name] ?? p.keywords}</span>
            </span>
            <span className="preset-check">
              <Icon n="check" size={14} />
            </span>
          </button>
        ))}
      </div>
      <details>
        <summary>{access.edit ? "Upravit, co hledám" : "Nastavení hledání"}</summary>
      {tab !== "market" && access.edit && (
        <>
          <label>
            Co nabízím <span className="hint">– podle toho AI hodnotí každou zakázku</span>
          </label>
          <textarea value={form.profile} onChange={(e) => setForm({ ...form, profile: e.target.value })} />
        </>
      )}
      {access.edit && (
        <>
          <label>
            Klíčová slova <span className="hint">– oddělit čárkou</span>
          </label>
          <input value={form.keywords} onChange={(e) => setForm({ ...form, keywords: e.target.value })} />
        </>
      )}
      <div className="row">
        {access.edit && (
          <div>
            <label>
              CPV kódy <span className="hint">(prázdné = vše)</span>
            </label>
            <input value={form.cpv} onChange={(e) => setForm({ ...form, cpv: e.target.value })} />
          </div>
        )}
        {tab === "search" && (
          <>
            <div>
              <label>Zveřejněno za posledních</label>
              <select value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}>
                {[7, 14, 30, 60, 90, 180].map((d) => (
                  <option key={d} value={d}>
                    {d} dní
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Min. AI skóre</label>
              <select value={form.minScore} onChange={(e) => setForm({ ...form, minScore: Number(e.target.value) })}>
                {[0, 30, 40, 50, 70].map((s) => (
                  <option key={s} value={s}>
                    {s}+
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>
      </details>
    </div>
  );
}

type Sort = "score" | "deadline" | "new";
const SORTS: Record<Sort, string> = { score: "Nejlépe sedí", deadline: "Nejbližší lhůta", new: "Nejnovější" };
const CMP: Record<Sort, (a: ScoredTender, b: ScoredTender) => number> = {
  score: (a, b) => b.score - a.score,
  deadline: (a, b) => (a.deadline ?? "9999").localeCompare(b.deadline ?? "9999"),
  new: (a, b) => (b.published ?? "").localeCompare(a.published ?? ""),
};

const regionLabel = (x: string) =>
  x === "Praha" ? "Praha" : x === "Vysočina" ? "Kraj Vysočina" : x === "celostátní" ? "Celostátní" : x === "neznámý" ? "Kraj neznámý" : `${x} kraj`;

// filtr hodnoty; zakázky bez uvedené hodnoty ukazujeme vždy, dokud není vybráno „jen s hodnotou“
type ValueRange = "all" | "s" | "m" | "l" | "xl";
const VALUES: Record<ValueRange, { label: string; test: (v: number | null) => boolean }> = {
  all: { label: "Jakákoli hodnota", test: () => true },
  s: { label: "do 500 tis. Kč", test: (v) => !v || v <= 500_000 },
  m: { label: "do 2 mil. Kč", test: (v) => !v || v <= 2_000_000 },
  l: { label: "do 5 mil. Kč", test: (v) => !v || v <= 5_000_000 },
  xl: { label: "nad 5 mil. Kč", test: (v) => !!v && v > 5_000_000 },
};

function SearchTab(props: {
  keep: Keep;
  since: string | null;
  activeId: string | null;
  wide: boolean;
  form: Form;
  statuses: Record<string, Status>;
  marked: Record<string, ScoredTender>;
  setStatus: (t: ScoredTender, s: Status) => void;
  openDetail: (t: ScoredTender) => void;
  profily?: number;
  ai: Ai;
  onResults: (results: ScoredTender[]) => void;
}) {
  const { since, activeId, wide, form, statuses, marked, setStatus, openDetail, profily, ai, onResults } = props;
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);
  const [stats, setStats] = useState<{ total: number; open: number; scored: number; cached: number; cost: number } | null>(null);
  const [results, setResults] = useState<ScoredTender[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<Status | "all">("all");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("all");
  const [sort, setSort] = useState<Sort>("score");
  // hustý seznam (řádky) pro rychlé projití stovek zakázek na počítači; na telefonu jsou karty kompaktní vždy
  const [dense, setDense] = useState(false);
  const [maybeOpen, setMaybeOpen] = useState(false);
  // jednorázová nápověda k potažení karty (jen telefon)
  const [swipeHint, setSwipeHint] = useState(false);
  const [region, setRegion] = useState("all");
  const [value, setValue] = useState<ValueRange>("all");
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    setResults(loadResults());
    setFresh(new Set(load<string[]>("zr-fresh", [])));
    setSort(load("zr-sort", "score"));
    setDense(load("zr-dense", false));
    setMaybeOpen(load("zr-maybe", false));
    setSwipeHint(!load("zr-swipe-hint", 0));
    setRegion(load("zr-region", "all"));
    setValue(load("zr-value", "all"));
  }, []);

  // modul „na míru“: když je vybraný sám, ukázat rovnou zakázky do 2 mil. Kč (filtr jde změnit)
  useEffect(() => {
    if (form.name === "Zakázky na míru (živnost)") setValue((v) => (v === "all" ? "m" : v));
  }, [form.name]);

  const [progress, setProgress] = useState<Progress>({});
  useEffect(() => {
    if (!loading) return;
    const start = Date.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(id);
  }, [loading]);

  // otevřené výzvy i připravované (předběžná oznámení, tržní konzultace) najednou
  async function search() {
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLoading(true);
    setError("");
    setWarnings([]);
    try {
      const known = loadScores(form.profile);
      setProgress({});
      const data = await Promise.all(
        (["open", "upcoming"] as const).map(async (mode) => {
          const res = await post("/api/search?stream=1", { ...form, mode, known, model: ai.model, noAi: ai.noAi, slovakia: ai.slovakia }, ctrl.signal);
          if (!res.ok || !res.body) {
            const d = await res.json().catch(() => ({}));
            throw new Error(d.error ?? `Chyba ${res.status}`);
          }
          // průběh po řádcích, poslední řádek je výsledek
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buf = "";
          let d: any = null;
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            const lines = buf.split("\n");
            buf = lines.pop() ?? "";
            for (const line of lines.filter(Boolean)) {
              const m = JSON.parse(line);
              if (m.error) throw new Error(m.error);
              if (m.result) d = m.result;
              if (m.progress) setProgress((cur) => applyProgress(cur, mode, m.progress));
            }
          }
          if (!d) throw new Error("Hledání skončilo bez výsledku, zkus to znovu.");
          return d as {
            total: number;
            open: number;
            scored: number;
            cached: number;
            cost: number;
            newScores: Record<string, Score>;
            warnings?: string[];
            results: ScoredTender[];
            sample?: Review;
          };
        }),
      );
      const sample = review(form.name, data.flatMap(d => d.sample ? [...d.sample.top,...d.sample.below] : d.results), form.minScore);
      if (sample.top.length || sample.below.length) props.keep("samples","search-"+profileKey(form.profile), sample);
      saveScores(form.profile, Object.assign({}, ...data.map((d) => d.newScores)));
      const sorted = data.flatMap((d) => d.results).sort((a, b) => b.score - a.score);
      const seen = new Set<string>();
      const all = sorted.filter(t => !seen.has(t.id) && seen.add(t.id));
      // co přibylo od minulého hledání
      const before = new Set(load<ScoredTender[]>("zr-results", []).map((r) => r.id));
      const added = before.size ? all.filter((r) => !before.has(r.id)).map((r) => r.id) : [];
      setFresh(new Set(added));
      setWarnings([...new Set(data.flatMap((d) => d.warnings ?? []))]);
      const sum = (k: "total" | "open" | "scored" | "cached" | "cost") => data[0][k] + data[1][k];
      setStats({ total: sum("total"), open: sum("open"), scored: sum("scored"), cached: sum("cached"), cost: sum("cost") });
      ai.onCost(sum("cost"));
      setResults(all);
      onResults(all);
      save("zr-results", all);
      save("zr-fresh", added);
      save("zr-form", { form });
    } catch (e: any) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const changeSort = (s: Sort) => {
    setSort(s);
    save("zr-sort", s);
  };

  // „Vše“ skrývá odmítnuté; u filtru stavu ukázat i dříve označené zakázky, které už nejsou ve výsledcích
  const pool =
    filter === "all"
      ? results.filter((r) => statuses[r.id] !== "no" && isOpen(r)).map(t=>current(t))
      : [...results, ...Object.values(marked).filter((m) => !results.some((r) => r.id === m.id))].filter(
          (r) => statuses[r.id] === filter,
        );
  const q = norm(query.trim());
  const areaScope = useContext(AreasCtx);
  const shown = pool
    .filter((r) => source === "all" || r.source === source)
    .filter((r) => region === "all" || r.region === region || (region === "neznámý" && !r.region))
    .filter((r) => VALUES[value].test(r.value))
    .filter((r) => !q || norm(`${r.title} ${r.buyer} ${r.product} ${r.reason} ${areasOf(r, areaScope).join(" ")}`).includes(q))
    .sort(CMP[sort]);
  const count = (s: Status) => Object.values(statuses).filter((x) => x === s).length;
  // nové od poslední návštěvy nahoru (jen ve „Vše“), uvnitř skupin platí zvolené řazení
  const isNew = (t: ScoredTender) => filter === "all" && isNewSince(t, since, fresh);
  // „Sedí“ (75+) nahoře, „Možná“ (pod 75) sbalené pod nimi – jen při řazení podle skóre ve „Vše“.
  // Nehodnocené (bez AI) zůstávají nahoře, ať nezapadnou.
  const isMaybe = (t: ScoredTender) => t.score >= 0 && t.score < 75;
  const verify = shown.filter(t => t.kind === "open" && !t.deadline && t.source !== "DNS");
  const regular = shown.filter(t => t.deadline || t.kind !== "open" || t.source === "DNS");
  const split = sort === "score" && filter === "all" && regular.some(isMaybe) && regular.some((t) => !isMaybe(t));
  const strong = split ? regular.filter((t) => !isMaybe(t)) : regular;
  const maybe = split ? regular.filter(isMaybe) : [];
  const newer = strong.filter(isNew);
  const older = strong.filter((t) => !isNew(t));
  const ordered = [...newer, ...older, ...verify, ...(maybeOpen ? maybe : [])];

  const card = (t: ScoredTender) => (
    <TenderCard
      key={t.id}
      t={t}
      fresh={fresh.has(t.id)}
      status={statuses[t.id] ?? "new"}
      setStatus={setStatus}
      openDetail={(x) => {
        setSel(x.id);
        openDetail(x);
      }}
      selected={sel === t.id}
    />
  );

  // klávesy: ↑↓ nebo J/K výběr, Enter detail, Z/P/N stav, / hledání, ? nápověda
  const [sel, setSel] = useState<string | null>(null);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    if (activeId) setSel(activeId);
  }, [activeId]);
  const keys = useRef({ ordered, sel, wide, statuses });
  keys.current = { ordered, sel, wide, statuses };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable) return;
      const { ordered, sel, wide, statuses } = keys.current;
      const i = ordered.findIndex((t) => t.id === sel);
      const cur = ordered[i];
      const move = (n: number) => {
        const next = ordered[Math.max(0, Math.min(ordered.length - 1, (i < 0 ? -1 : i) + n))];
        if (!next) return;
        setSel(next.id);
        document.getElementById(`card-${next.id}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        if (wide) openDetail(next); // vedle seznamu se detail rovnou přepíná
      };
      const k = e.key.toLowerCase();
      if (k === "arrowdown" || k === "j") move(1);
      else if (k === "arrowup" || k === "k") move(-1);
      else if (k === "enter" && cur) openDetail(cur);
      else if (k === "z" && cur) setStatus(cur, statuses[cur.id] === "maybe" ? "new" : "maybe");
      else if (k === "p" && cur) setStatus(cur, statuses[cur.id] === "bid" ? "new" : "bid");
      else if (k === "n" && cur) setStatus(cur, statuses[cur.id] === "no" ? "new" : "no");
      else if (k === "/") document.querySelector<HTMLInputElement>("input.find")?.focus();
      else if (k === "?") setHelp((h) => !h);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const sources = [...new Set(results.map((r) => r.source))];
  const narrowed = Boolean(q) || source !== "all" || region !== "all" || value !== "all";
  const active = [q, source !== "all", region !== "all", value !== "all"].filter(Boolean).length;
  const [sheet, setSheet] = useState(false);
  const clearFilter = () => {
    setQuery("");
    setSource("all");
    setRegion("all");
    setValue("all");
  };
  const regions = REGIONS.filter((x) => results.some((r) => (r.region ?? "neznámý") === x));

  const bids = Object.values(marked)
    .filter((t) => statuses[t.id] === "bid" && t.deadline && t.deadline >= today())
    .sort(CMP.deadline)
    .slice(0, 3);

  return (
    <>
      {loading ? (
        <>
          <div className="card progress">
            <div className="radar" aria-hidden="true" />
            <div className="progress-text">
              <b>{progressTitle(progress)}</b>
              <span>
                Běží na serveru, nic se nestahuje do počítače. {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
              </span>
              <div className="meter progress-meter">
                <span style={{ width: `${progressPct(progress)}%` }} />
              </div>
              <ul className="progress-steps">
                {SEARCH_SOURCES.map(([key, label]) => {
                  const st = sourceState(progress, key);
                  return (
                    <li key={key} className={st ? (st.error ? "err" : st.partial ? "part" : "ok") : "wait"} title={st?.error ?? st?.partial ?? (LIVE.has(key) ? "hledá se naživo na webu zdroje" : "čte se ze staženého")}>
                      <Icon n={st ? (st.error ? "x" : "check") : "clock"} size={13} />
                      {label}
                      <small className="src-kind">{LIVE.has(key) ? "naživo" : "staženo"}</small>
                      {st && !st.error && <small> {st.count.toLocaleString("cs-CZ")}</small>}
                      {st?.error && <small className="src-err"> {st.error.slice(0, 80)}</small>}
                      {st && !st.error && st.partial && <small className="src-part"> částečně</small>}
                      {key === "Profily zadavatelů" && profily && !st && <small> {profily.toLocaleString("cs-CZ")} profilů</small>}
                    </li>
                  );
                })}
                {(() => {
                  const a = aiState(progress);
                  return (
                    <li className={a ? (a.done >= a.all ? "ok" : "run") : "wait"}>
                      <Icon n={a && a.done >= a.all ? "check" : "sparkle"} size={13} />
                      AI hodnocení
                      {a && (
                        <small>
                          {" "}
                          {a.all ? `${a.done}/${a.all} dávek, ${a.fresh} nových` : "nic nového"}
                          {a.cached ? `, ${a.cached} z minula` : ""}
                        </small>
                      )}
                    </li>
                  );
                })()}
              </ul>
            </div>
            <button onClick={() => abort.current?.abort()}>Zrušit</button>
          </div>
          <div className="search-pill" role="status" aria-live="polite">
            <span className="live" aria-hidden="true" />
            {progressTitle(progress)} {progressPct(progress)} %
          </div>
        </>
      ) : (
        <button className="primary big" onClick={search}>
          <Icon n="search" size={18} />
          {results.length ? "Hledat znovu" : "Najít zakázky"}
        </button>
      )}
      {error && <div className="warn">{error}</div>}
      {warnings.map((w) => (
        <div key={w} className="warn">
          {w}
        </div>
      ))}

      {bids.length > 0 && (
        <div className="card mine">
          <div className="mine-head">
            <b>Podáváš nabídku</b>
            <button className="link" onClick={() => setFilter("bid")}>
              Zobrazit vše
            </button>
          </div>
          {bids.map((t) => (
            <button key={t.id} className="mine-row" onClick={() => openDetail(t)}>
              <span>{t.title}</span>
              <Deadline d={t.deadline} short />
            </button>
          ))}
        </div>
      )}

      {stats && !loading && (
        <div className="summary">
          <div>
            <b>{stats.open.toLocaleString("cs-CZ")}</b>
            <span>aktuálních zakázek prošlo</span>
          </div>
          <div className="hl">
            <b>{results.length}</b>
            <span>vhodných pro tebe</span>
          </div>
          <div className={fresh.size ? "new" : ""}>
            <b>{fresh.size}</b>
            <span>nových od minula</span>
          </div>
          <div>
            <b>{usd(stats.cost)}</b>
            <span>
              {stats.cached > 0 ? `za AI, ${stats.cached.toLocaleString("cs-CZ")} skóre z paměti` : "útrata za AI"}
            </span>
          </div>
        </div>
      )}
      {(results.length > 0 || Object.keys(statuses).length > 0) && !loading && (
        <div className="filterbar">
          <div className="filterbar-top">
            <div className="filters">
              {(["all", "maybe", "bid", "no"] as const).map((f) => (
                <button key={f} className={filter === f ? "on" : ""} onClick={() => setFilter(f)}>
                  {f === "all" ? "Vše" : STATUS_LABEL[f]}
                  {f !== "all" && count(f) > 0 && <span className="count">{count(f)}</span>}
                </button>
              ))}
            </div>
            <div className="filterbar-tools">
              <button
                className={`ghost dense-toggle ${dense ? "on" : ""}`}
                onClick={() => {
                  setDense(!dense);
                  save("zr-dense", !dense);
                }}
                aria-pressed={dense}
                title={dense ? "Zobrazit karty s popisem" : "Zobrazit hustý seznam – víc zakázek najednou"}
              >
                {dense ? "Karty" : "Řádky"}
              </button>
              <button className="ghost" onClick={() => exportCsv(shown)} disabled={!shown.length} title="Stáhnout zobrazené zakázky pro Excel">
                <Icon n="download" /> Excel
              </button>
            </div>
          </div>
          <button className={`filter-btn ${active ? "on" : ""}`} onClick={() => setSheet(true)}>
            <Icon n="search" size={15} />
            Hledat a filtrovat{active ? ` (${active})` : ""}
            <span className="sort-now">{SORTS[sort]}</span>
          </button>
          {sheet && <div className="sheet-bg" onClick={() => setSheet(false)} />}
          <div className={`toolbar ${sheet ? "open" : ""}`}>
            <div className="sheet-head">
              <b>Hledat a filtrovat</b>
              {active > 0 && (
                <button className="link" onClick={clearFilter}>
                  Zrušit filtr
                </button>
              )}
            </div>
            <input
              type="search"
              className="find"
              placeholder="Hledat v názvu, zadavateli…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {sources.length > 1 && (
              <select value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="all">Všechny zdroje</option>
                {sources.map((s) => (
                  <option key={s} value={s}>
                    {s} ({results.filter((r) => r.source === s).length})
                  </option>
                ))}
              </select>
            )}
            {regions.length > 1 && (
              <select
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value);
                  save("zr-region", e.target.value);
                }}
                aria-label="Kraj"
              >
                <option value="all">Všechny kraje</option>
                {regions.map((x) => (
                  <option key={x} value={x}>
                    {regionLabel(x)} (
                    {results.filter((r) => (r.region ?? "neznámý") === x).length})
                  </option>
                ))}
              </select>
            )}
            <select
              value={value}
              onChange={(e) => {
                setValue(e.target.value as ValueRange);
                save("zr-value", e.target.value);
              }}
              aria-label="Hodnota"
            >
              {(Object.keys(VALUES) as ValueRange[]).map((v) => (
                <option key={v} value={v}>
                  {VALUES[v].label}
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => changeSort(e.target.value as Sort)} aria-label="Řazení">
              {(Object.keys(SORTS) as Sort[]).map((s) => (
                <option key={s} value={s}>
                  {SORTS[s]}
                </option>
              ))}
            </select>
            <button className="primary sheet-done" onClick={() => setSheet(false)}>
              Zobrazit {shown.length} {shown.length === 1 ? "zakázku" : shown.length < 5 && shown.length > 0 ? "zakázky" : "zakázek"}
            </button>
          </div>
        </div>
      )}
      {swipeHint && shown.length > 0 && !loading && (
        <button
          className="swipe-hint"
          onClick={() => {
            setSwipeHint(false);
            save("zr-swipe-hint", 1);
          }}
        >
          <span>
            Potáhni kartu <b>doprava = Zvažuji</b>, <b>doleva = Ne</b>. Ťuknutím otevřeš detail.
          </span>
          <b>Rozumím</b>
        </button>
      )}
      <div className={`list ${dense ? "dense" : ""}`}>
        {!loading && split && <div className="since-line fit">Sedí ({strong.length})</div>}
        {loading && [0, 1, 2].map((i) => <div key={i} className="card skeleton" />)}
        {!loading &&
          [newer, older].map((group, i) =>
            group.length ? (
              <Fragment key={i}>
                {newer.length > 0 && older.length > 0 && (
                  <div className={`since-line ${i ? "" : "new"}`}>
                    {i ? "Dříve" : `Nové od poslední návštěvy (${newer.length})`}
                  </div>
                )}
                {group.map(card)}
              </Fragment>
            ) : null,
          )}
        {!loading && verify.length > 0 && <><div className="since-line">Ověřit lhůtu ({verify.length})</div>{verify.map(card)}</>}
        {!loading && maybe.length > 0 && (
          <>
            <button
              className={`maybe-toggle ${maybeOpen ? "open" : ""}`}
              onClick={() => {
                setMaybeOpen(!maybeOpen);
                save("zr-maybe", !maybeOpen);
              }}
              aria-expanded={maybeOpen}
            >
              <span>
                <b>Možná sedí ({maybe.length})</b> skóre pod 75 – část plnění, nebo jen okrajově
              </span>
              <span>{maybeOpen ? "Sbalit" : "Zobrazit"}</span>
            </button>
            {maybeOpen && maybe.map(card)}
          </>
        )}
        {help && (
          <div className="drawer-bg" onClick={() => setHelp(false)}>
            <div className="card keys-help" role="dialog" aria-label="Klávesové zkratky" onClick={(e) => e.stopPropagation()}>
              <b>Klávesové zkratky</b>
              {KEYS.map(([k, l]) => (
                <div key={k}>
                  <kbd>{k}</kbd> <span>{l}</span>
                </div>
              ))}
              <button onClick={() => setHelp(false)}>Zavřít</button>
            </div>
          </div>
        )}
        {shown.length > 0 && !loading && (
          <p className="keys-hint">
            Tip: šipkami ↑↓ procházíš, Z / P / N mění stav, <button className="link" onClick={() => setHelp(true)}>všechny zkratky (?)</button>
          </p>
        )}
        {!shown.length && !loading && (
          <div className="empty">
            {narrowed ? (
              <>
                <b>Filtru nic neodpovídá</b>
                <button className="link" onClick={clearFilter}>
                  Zrušit filtr
                </button>
              </>
            ) : filter !== "all" ? (
              <>
                <b>Tady zatím nic není</b>
                <span>Zakázky sem přesuneš tlačítky u každé z nich.</span>
              </>
            ) : (
              <>
                <span className="empty-ic">
                  <Icon n="radar" size={28} />
                </span>
                <b>Zatím nic</b>
                <span>Vyber, co hledáš, a klikni na Najít zakázky. Hledání trvá asi minutu.</span>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}

const KEYS: [string, string][] = [
  ["↑ ↓ / J K", "předchozí a další zakázka"],
  ["Enter", "otevřít detail"],
  ["Z", "zvažuji"],
  ["P", "podám (připravuji)"],
  ["N", "ne, skrýt"],
  ["/", "hledat v seznamu"],
  ["Esc", "zavřít detail"],
  ["?", "tahle nápověda"],
];

// zakázka je „nová od minula“, když přibyla při posledním hledání nebo byla zveřejněna po poslední návštěvě
const isNewSince = (t: ScoredTender, since: string | null, fresh: Set<string>) =>
  fresh.has(t.id) || Boolean(since && t.published && t.published >= since.slice(0, 10));

// dny do lhůty podle kalendářních dní (dnes = 0, včera = -1)
const dayOf = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : new Date(d).toLocaleDateString("sv-SE"));
const daysLeft = (d: string | null) => (d ? Math.round((Date.parse(dayOf(d)) - Date.parse(today())) / 86400_000) : null);

// ---------- průběh hledání (z /api/search?stream=1) ----------
// průběh obou hledání (otevřené a připravované) zvlášť podle klíče „zdroj|režim“
type Progress = {
  src?: Record<string, { count: number; error?: string; partial?: string }>;
  ai?: Record<string, { fresh: number; cached: number; done: number; all: number }>;
};
const SEARCH_SOURCES: [string, string][] = [
  ["TED", "TED (EU)"],
  ["NEN", "NEN"],
  ["Hlídač státu", "Hlídač státu"],
  ["Profily zadavatelů", "Profily zadavatelů"],
  ["DNS", "Dynamické nákupní systémy"],
];
const MODES = ["open", "upcoming"];
// TED, NEN a Hlídač státu se ptají naživo, profily a DNS se čtou ze staženého
const LIVE = new Set(["TED", "NEN", "Hlídač státu"]);
function applyProgress(cur: Progress, mode: string, p: any): Progress {
  if (p.step === "source") return { ...cur, src: { ...cur.src, [`${p.name}|${mode}`]: { count: p.count ?? 0, error: p.error, partial: p.partial } } };
  const m = cur.ai?.[mode] ?? { fresh: 0, cached: 0, done: 0, all: 0 };
  const next = p.step === "ai" ? { ...m, fresh: p.fresh, cached: p.cached } : { ...m, done: p.done, all: p.all };
  return { ...cur, ai: { ...cur.ai, [mode]: next } };
}
// zdroj je hotový, až když doběhl v obou hledáních
function sourceState(p: Progress, name: string) {
  const parts = MODES.map((m) => p.src?.[`${name}|${m}`]);
  if (parts.some((x) => !x)) return null;
  return { count: parts.reduce((a, x) => a + x!.count, 0), error: parts.find((x) => x!.error)?.error, partial: parts.find((x) => x!.partial)?.partial };
}
function aiState(p: Progress) {
  const parts = MODES.map((m) => p.ai?.[m]);
  if (parts.some((x) => !x)) return null;
  const sum = (k: "fresh" | "cached" | "done" | "all") => parts.reduce((a, x) => a + x![k], 0);
  // dávky se ohlásí až s první hotovou – do té doby počítáme s jednou na režim, kde je co hodnotit
  const all = parts.reduce((a, x) => a + (x!.all || (x!.fresh ? 1 : 0)), 0);
  return { fresh: sum("fresh"), cached: sum("cached"), done: sum("done"), all };
}
function progressPct(p: Progress) {
  const src = SEARCH_SOURCES.filter(([k]) => sourceState(p, k)).length / SEARCH_SOURCES.length;
  const ai = aiState(p);
  return Math.min(99, Math.round(src * 40 + (ai ? 5 + (ai.all ? (ai.done / ai.all) * 54 : 54) : 0)));
}
function progressTitle(p: Progress) {
  const left = SEARCH_SOURCES.filter(([k]) => !sourceState(p, k)).map(([, l]) => l);
  if (left.length) return `Stahuji zakázky: ${left.slice(0, 2).join(", ")}${left.length > 2 ? "…" : ""}`;
  const ai = aiState(p);
  if (ai?.all && ai.done < ai.all) return `AI hodnotí ${ai.fresh} nových zakázek (${ai.done}/${ai.all})`;
  return "Dokončuji a třídím výsledky";
}

function Deadline({ d, short, icon }: { d: string | null; short?: boolean; icon?: boolean }) {
  const left = daysLeft(d);
  if (left === null)
    return (
      <span className="deadline none">
        {icon && <Icon n="clock" size={14} />}
        ověřit lhůtu
      </span>
    );
  return (
    <span className={`deadline ${left < 0 ? "over" : left <= 3 ? "urgent" : left <= 7 ? "soon" : ""}`}>
      {icon && <Icon n="clock" size={14} />}
      {left < 0 ? "lhůta uplynula" : left === 0 ? "končí dnes" : left === 1 ? "končí zítra" : `${short ? "" : "lhůta "}za ${left} ${left < 5 ? "dny" : "dní"}`}
      <small>{new Date(d!).toLocaleDateString("cs-CZ")}</small>
    </span>
  );
}

const SWIPE = 90; // px, od kolika se potažení počítá
// zakázka malého rozsahu: režim z profilu zadavatele, nebo hodnota do 2 mil. Kč
const isSmall = (t: ScoredTender) =>
  /malého rozsahu/i.test(t.description) || Boolean(t.value && (t.currency ?? "CZK") === "CZK" && t.value <= 2_000_000);
// klíčová slova aktuálního hledání – pro vysvětlení skóre na kartě
const KeywordsCtx = createContext("");
// oblasti, které účet smí hledat (null = všechny) – štítky oblastí na zakázkách ukazují jen ty
const AreasCtx = createContext<string[] | null>(null);

// štítky „do které oblasti zakázka patří“ (podle klíčových slov oblastí); bez shody „obecné IT“
function AreaTags({ t, max = 2 }: { t: ScoredTender; max?: number }) {
  const areas = areasOf(t, useContext(AreasCtx));
  if (!areas.length)
    return (
      <span className="tag area none" title="Zakázku našlo obecné IT heslo nebo CPV kód, ne klíčové slovo některé oblasti">
        obecné IT
      </span>
    );
  return (
    <>
      {areas.slice(0, max).map((a) => (
        <span key={a} className="tag area" title={`Oblast: ${a}`}>
          <Icon n={PRESET_ICON[a] ?? "search"} size={11} />
          {PRESET_SHORT[a] ?? a}
        </span>
      ))}
      {areas.length > max && (
        <span className="tag area" title={areas.slice(max).join(", ")}>
          +{areas.length - max}
        </span>
      )}
    </>
  );
}
// rozbory, posouzení a návrhy – karta z nich ukáže „další krok“
const KeptCtx = createContext<Kept>(EMPTY_KEPT);

// řádek „další krok“ na kartě: jen u zakázek, se kterými pracuješ, nebo které už AI posoudila
function NextLine({ t, status }: { t: ScoredTender; status: Status }) {
  const kept = useContext(KeptCtx);
  const a = kept.assess?.[t.id];
  if (!ACTIVE.includes(status) && !a) return null;
  const nk = nextKind(t, status, a, kept.drafts[t.id]);
  const q = ACTIVE.includes(status) && status !== "sent" ? questionsDeadline(t.deadline, kept.analysis[t.id]?.questionsDeadline) : null;
  const qSoon = q && q.date >= today() && q.date <= new Date(Date.now() + 14 * 86400_000).toLocaleDateString("sv-SE");
  if (!nk && !a && !qSoon) return null;
  const stops = a?.qualification.filter((x) => x.status === "nesplněno").length ?? 0;
  return (
    <p className="next-line">
      {a && (
        <span className={`pre-${VERDICT_CLS[a.verdict] ?? "mid"}`}>
          Posouzeno: {a.verdict}
          {stops > 0 && ` · ${stops}× nesplněno`}
          {a.price?.level === "ztráta" && " · cenově nevychází"}
        </span>
      )}
      {nk && (
        <span>
          <Icon n="arrow" size={13} /> {NEXT_TEXT[nk]}
        </span>
      )}
      {qSoon && <span>Dotazy do {new Date(q!.date).toLocaleDateString("cs-CZ")}{q!.estimated ? " (odhad)" : ""}</span>}
    </p>
  );
}

// „Proč 92?“: oblast, shoda slov s tím, co hledáš, a zdůvodnění AI
function ScoreWhy({ t, close }: { t: ScoredTender; close: () => void }) {
  const keywords = useContext(KeywordsCtx);
  const text = norm(`${t.title} ${t.description}`);
  // shoda i v jiném tvaru slova: porovnáváme bez posledních dvou písmen („portálu“ ~ „portál“)
  const stem = (k: string) => (k.length > 5 ? k.slice(0, -2) : k);
  const hits = keywords
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k && text.includes(stem(norm(k))));
  return (
    <div className="why" role="dialog" aria-label="Proč toto skóre" onClick={(e) => e.stopPropagation()}>
      <b>Proč {t.score < 0 ? "bez skóre" : t.score}?</b>
      {t.score < 0 ? (
        <p>AI tuto zakázku nehodnotila (vyčerpaný limit nebo chybí klíč).</p>
      ) : (
        <ul>
          <li>
            <span className="hint">Hodnocení:</span> {scoreLabel(t.score)} (
            {t.score >= 75 ? "75 a víc = sedí" : t.score >= 50 ? "50–74 = částečně" : "pod 50 = slabě"})
          </li>
          {t.product && t.product !== "–" && (
            <li>
              <span className="hint">Co z nabídky sedí:</span> {t.product}
            </li>
          )}
          <li>
            <span className="hint">Shoda slov:</span>{" "}
            {hits.length ? hits.slice(0, 6).join(", ") : "žádné z klíčových slov, AI soudila podle obsahu"}
          </li>
          {t.reason && (
            <li>
              <span className="hint">AI:</span> {t.reason}
            </li>
          )}
          {t.value ? (
            <li>
              <span className="hint">Hodnota:</span> {money(t.value, t.currency)}
            </li>
          ) : null}
        </ul>
      )}
      <button className="link" onClick={close}>
        Zavřít
      </button>
    </div>
  );
}

function TenderCard(props: {
  t: ScoredTender;
  fresh: boolean;
  status: Status;
  setStatus: (t: ScoredTender, s: Status) => void;
  openDetail: (t: ScoredTender) => void;
  selected?: boolean;
}) {
  const { t, fresh, status, setStatus, openDetail, selected } = props;
  const [why, setWhy] = useState(false);
  // potažení prstem: doprava = Zvažuji, doleva = Ne. Svislý pohyb nechá stránku rolovat.
  const [dx, setDx] = useState(0);
  const touch = useRef<{ x: number; y: number; lock?: "h" | "v" } | null>(null);
  const swiped = useRef(false);
  const onTouchStart = (e: React.TouchEvent) => {
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const t0 = touch.current;
    if (!t0) return;
    const x = e.touches[0].clientX - t0.x;
    const y = e.touches[0].clientY - t0.y;
    if (!t0.lock) {
      if (Math.abs(x) < 10 && Math.abs(y) < 10) return;
      t0.lock = Math.abs(x) > Math.abs(y) * 1.3 ? "h" : "v";
    }
    if (t0.lock === "h") setDx(x);
  };
  const onTouchEnd = () => {
    if (touch.current?.lock === "h") {
      swiped.current = true;
      if (dx > SWIPE) setStatus(t, status === "maybe" ? "new" : "maybe");
      else if (dx < -SWIPE) setStatus(t, "no");
    }
    touch.current = null;
    setDx(0);
  };
  return (
    <div className={`swipe ${dx > SWIPE ? "go-right" : dx < -SWIPE ? "go-left" : ""}`} id={`card-${t.id}`}>
      {dx !== 0 && (
        <div className="swipe-under" aria-hidden="true">
          <span className="right">
            <Icon n="star" size={16} /> {status === "maybe" ? "Zrušit" : "Zvažuji"}
          </span>
          <span className="left">
            Ne <Icon n="x" size={16} />
          </span>
        </div>
      )}
      <article
        className={`card tender ${status === "no" ? "dim" : ""} ${status !== "new" ? `is-${status}` : ""} ${selected ? "selected" : ""} ${dx ? "dragging" : ""}`}
        style={{ "--c-top": scoreColor(t.score), ...(dx ? { transform: `translateX(${dx}px)` } : {}) } as React.CSSProperties}
        onClick={() => {
          if (swiped.current) return void (swiped.current = false);
          openDetail(t);
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        <button
          className="score-col"
          title="Proč toto skóre?"
          aria-expanded={why}
          onClick={(e) => {
            e.stopPropagation();
            setWhy(!why);
          }}
        >
          <div className="score" style={{ "--c": scoreColor(t.score), "--p": Math.max(t.score, 0) } as React.CSSProperties}>
            <span>{t.score < 0 ? "–" : t.score}</span>
          </div>
          <small style={{ color: scoreColor(t.score) }}>{scoreLabel(t.score)}</small>
        </button>
        {why && <ScoreWhy t={t} close={() => setWhy(false)} />}
        <div className="tender-body">
          <div className="tender-top">
            <div className="tags">
              {fresh && <span className="tag fresh">nová</span>}
              <AreaTags t={t} />
              {t.related?.length ? (
                <span className="tag soon" title="Zadavatel má pod stejným názvem víc řízení (jiné evidenční číslo) – nejspíš znovu vyhlášená zakázka">
                  víc řízení
                </span>
              ) : null}
              {t.kind === "upcoming" && <span className="tag soon">připravovaná</span>}
              {isSmall(t) && <span className="tag small">malý rozsah</span>}
              {t.country === "SK" && <span className="tag sk">SK</span>}
              {["sent", "won", "lost"].includes(status) && <span className={`tag st-${status}`}>{STATUS_LABEL[status]}</span>}
              {t.product && t.product !== "–" && !productIsArea(t.product) && <span className="tag accent">{t.product}</span>}
            </div>
            {t.source === "DNS" ? (
              <span className="deadline open">
                <Icon n="clock" size={14} />
                přidat se lze kdykoli
              </span>
            ) : (
              <span><Deadline d={t.deadline} icon />{t.deadlines?.length ? <small className="hint"> {clockText(future(t)[0]?.time)} {t.deadlines.length > 1 && " · více lhůt"}</small> : null}</span>
            )}
          </div>
          <h3>
            <button className="title" onClick={() => openDetail(t)}>
              {t.title || "(bez názvu)"}
            </button>
          </h3>
          <div className="meta">
            <span>
              <Icon n="building" size={14} />
              {t.buyer}
            </span>
            {t.value ? (
              <span>
                <Icon n="money" size={14} />
                {money(t.value, t.currency)}
              </span>
            ) : null}
            {t.region && t.region !== "neznámý" && (
              <span>
                <Icon n="pin" size={14} />
                {regionLabel(t.region)}
              </span>
            )}
            <span className="src">{t.source === "DNS" ? "dynamický nákupní systém" : t.source}</span>
          </div>
          {t.reason && (
            <p className="reason">
              <Icon n="sparkle" size={14} />
              <span>{t.reason}</span>
            </p>
          )}
          <NextLine t={t} status={status} />
          <div className="tender-foot" onClick={(e) => e.stopPropagation()}>
            <button className="link more-link" onClick={() => openDetail(t)}>
              Detail a posouzení <Icon n="arrow" size={14} />
            </button>
            <div className="actions" role="group" aria-label="Co s zakázkou">
              {ACTIONS.map(({ s, label, icon }) => (
                <button
                  key={s}
                  className={`${s} ${status === s ? "on" : ""}`}
                  onClick={() => setStatus(t, status === s ? "new" : s)}
                  aria-pressed={status === s}
                >
                  <Icon n={icon} size={14} />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}

const CHANGE_LABEL: Record<Change["field"], string> = { deadline: "Lhůta", title: "Název", value: "Hodnota", description: "Popis" };

const changeValue = (c: Change, v: string) =>
  c.field === "deadline" && /^\d{4}-\d\d-\d\d$/.test(v)
    ? new Date(v).toLocaleDateString("cs-CZ")
    : c.field === "value" && Number(v)
      ? money(Number(v))
      : v;

const VERDICT: Record<Analysis["verdict"], { label: string; cls: string }> = {
  go: { label: "Podat nabídku", cls: "good" },
  consider: { label: "Zvážit", cls: "mid" },
  skip: { label: "Nechat být", cls: "bad" },
};
// pořadí stavů v detailu i na nástěnce
const FLOW: Status[] = ["maybe", "bid", "sent", "won", "lost", "no"];

function Detail(props: {
  t: ScoredTender;
  profile: string;
  keywords: string;
  status: Status;
  setStatus: (t: ScoredTender, s: Status) => void;
  kept: Kept;
  keep: Keep;
  ai: Ai;
  openCompetitor: (name: string) => void;
  watching: boolean;
  toggleBuyer: (name: string) => void;
  split: boolean;
  marked: Record<string, ScoredTender>;
  close: () => void;
}) {
  const { t, profile, keywords, status, setStatus, kept, keep, ai, openCompetitor, watching, toggleBuyer, split, marked, close } = props;
  // firemní profil a reference pro vyplněné dokumenty nabídky
  const [company, setCompany] = useState<{ company: Company; references: Reference[] } | null>(null);
  useEffect(() => {
    fetch("/api/company")
      .then((r) => r.json())
      .then((d) => d.company && setCompany(d))
      .catch(() => {});
  }, []);
  const qd = questionsDeadline(t.deadline, kept.analysis[t.id]?.questionsDeadline);
  const analysis = kept.analysis[t.id] ?? null;
  const draft = kept.drafts[t.id] ?? null;
  const assessed = kept.assess?.[t.id] ?? null;
  // souhrn pro telefon: nejspolehlivější verdikt, který máme (posouzení > rozbor > jen skóre)
  const left = daysLeft(t.deadline);

  const short = (v: number, cur: string | null) =>
    (cur ?? "CZK") === "CZK" && v >= 1_000_000 ? `${(Math.round(v / 100_000) / 10).toLocaleString("cs-CZ")} mil. Kč` : money(v, cur);
  const ana = kept.analysis[t.id];
  const decide = assessed
    ? {
        cls: VERDICT_CLS[assessed.verdict] ?? "mid",
        label: assessed.verdict === "podat" ? "Podat" : assessed.verdict === "podat s partnerem" ? "Podat s partnerem" : assessed.verdict === "nepodávat" ? "Nepodávat" : "Nejasné",
        from: `Posouzení zakázky${assessed.qualification.filter((q) => q.status === "nesplněno").length ? ` · ${assessed.qualification.filter((q) => q.status === "nesplněno").length}× nesplněno` : ""}`,
      }
    : ana
      ? { cls: VERDICT[ana.verdict]?.cls ?? "mid", label: VERDICT[ana.verdict]?.label ?? "Zvážit", from: "dřívější rozbor · kvalifikace neposouzena" }
      : {
          cls: t.score >= 75 ? "good" : t.score >= 50 ? "mid" : "bad",
          label: t.score < 0 ? "Nehodnoceno" : t.score >= 75 ? "Sedí na tvoji nabídku" : t.score >= 50 ? "Sedí zčásti" : "Spíš nesedí",
          from: "jen AI skóre – spusť Rychlé posouzení",
        };
  const changes = kept.changes[t.id] ?? [];
  const [busy, setBusy] = useState<"analysis" | "draft" | null>(null);
  // zadávací podklady nahrané jednou pro celou zakázku: text se vytáhne v prohlížeči (i velké soubory)
  const [files, setFiles] = useState<File[]>([]);
  const [docs, setDocs] = useState<{ name: string; chars: number; pages?: number; note?: string }[] | null>(null);
  const [texts, setTexts] = useState<{ name: string; text: string }[] | null>(null);
  const [reading, setReading] = useState<string | null>(null);
  async function pickFiles(list: File[]) {
    setFiles(list);
    setDocs(null);
    setTexts(null);
    if (!list.length) return;
    setReading("Čtu podklady…");
    try {
      const { extractFiles } = await import("@/lib/extract");
      const out = await extractFiles(list, (name, i, all) => setReading(`Čtu ${i + 1}/${all}: ${name}`));
      setDocs(out.map((d) => ({ name: d.name, chars: d.text.length, pages: d.pages, note: d.note })));
      const ok = out.filter((d) => d.text.trim()).map((d) => ({ name: d.name, text: d.text }));
      setTexts(ok.length ? ok : null);
      if (!ok.length) setError("Z nahraných souborů jsem nevytáhl žádný text (naskenované PDF nebo nepodporovaný formát).");
    } catch (e: any) {
      setError(`Podklady nejdou přečíst: ${e.message}`);
    } finally {
      setReading(null);
    }
  }
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setNote(kept.notes[t.id] ?? "");
    setError("");
    setFiles([]);
    setDocs(null);
    setTexts(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    if (!split) document.body.style.overflow = "hidden";
    document.querySelector(".drawer")?.scrollTo({ top: 0 });
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [t.id, split]);

  // poznámka se uloží až po chvíli bez psaní, ať se databáze nevolá po každém písmenu
  useEffect(() => {
    if (note === (kept.notes[t.id] ?? "")) return;
    const id = setTimeout(() => keep("notes", t.id, note.trim() ? note : null), 700);
    return () => clearTimeout(id);
  }, [note]);

  // rozbor (co chtějí, rizika, co přiložit) dělá Posouzení zakázky z jednoho čtení dokumentace; tady už jen návrh nabídky
  async function runAi(kind: "draft") {
    setBusy(kind);
    setError("");
    try {
      const res = await post("/api/analyze", { kind, profile, tender: t, analysis, model: ai.model });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? `Chyba ${res.status}`);
      ai.onCost(d.cost ?? 0);
      keep("drafts", t.id, d.data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }
  const nk = nextKind(t, status, assessed, draft);
  const next: { label: string; run: () => void; ai?: boolean } | null =
    nk === "date" ? { label: NEXT_TEXT.date, run: () => goTo("d-top") }
      : nk === "assess" || nk === "verify"
      ? { label: NEXT_TEXT[nk], run: () => goTo("d-assess") }
      : nk === "draft"
        ? { label: NEXT_TEXT.draft, run: () => (goTo("d-draft"), runAi("draft")), ai: true }
        : nk === "word"
          ? { label: NEXT_TEXT.word, run: () => exportWord() }
          : nk === "sent"
            ? { label: NEXT_TEXT.sent, run: () => goTo("d-top") }
            : null;

  function saveDocx(name: string, blocks: Block[]) {
    const url = URL.createObjectURL(makeDocx(blocks));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name}-${(t.title || "zakazka").slice(0, 30).replace(/[^\p{L}\p{N}]+/gu, "-")}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  // reference: ty, které vybrala AI v návrhu nabídky, jinak nejvíc podobné podle slov z názvu
  function chosenRefs(): Reference[] {
    const refs = company?.references ?? [];
    const picked = (draft?.references ?? []).map((id) => refs.find((r) => r.id === id)).filter(Boolean) as Reference[];
    if (picked.length) return picked;
    const words = norm(`${t.title} ${t.description}`).split(/\W+/).filter((w) => w.length > 4);
    return refs
      .map((r) => ({ r, hits: words.filter((w) => norm(`${r.title} ${r.description}`).includes(w.slice(0, 6))).length }))
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 3)
      .map((x) => x.r);
  }

  // všechny podklady k nabídce v jednom Wordu
  function exportWord() {
    const checks = kept.checks[t.id];
    const items = [...(analysis?.checklist ?? []), ...(checks?.extra ?? [])];
    const blocks: Block[] = [
      { h1: t.title || "(bez názvu)" },
      {
        p: [
          `Zadavatel: ${t.buyer}`,
          `Lhůta: ${schedule(t).map(cutoffText).join(" | ") || "neuvedena"}`,
          `Předpokládaná hodnota: ${money(t.value, t.currency)}`,
          `Odkaz: ${t.url}`,
        ].join("\n"),
        muted: true,
      },
    ];
    const as = kept.assess?.[t.id];
    if (as) {
      blocks.push(
        { h2: `Posouzení zakázky: ${as.verdict}` },
        { p: as.verdictReason },
        { h2: "Kvalifikace" },
        { bullets: as.qualification.map((q) => `[${q.status}] ${q.requirement}${q.where ? ` (${q.where})` : ""}${q.how ? ` – ${q.how}` : ""}`) },
        { h2: `Realizace: ${as.delivery.feasible}, odhad ${Math.round(as.delivery.totalMd)} člověkodní` },
        { p: as.delivery.summary },
        { bullets: as.delivery.parts.map((x) => `${x.item}: ${x.how} (${x.effortMd} MD, riziko ${x.risk})`) },
      );
      if (as.gaps.length) blocks.push({ h2: "Co chybí" }, { bullets: as.gaps });
      if (as.questions.length) blocks.push({ h2: "Dotazy na zadavatele" }, { bullets: as.questions });
    }
    if (analysis) {
      blocks.push({ h2: "Rozbor" }, { p: analysis.summary });
      if (!as && analysis.requirements.length) blocks.push({ h2: "Podmínky a kvalifikace" }, { bullets: analysis.requirements });
      if (analysis.criteria?.length) blocks.push({ h2: "Hodnoticí kritéria" }, { bullets: analysis.criteria });
      if (analysis.risks.length) blocks.push({ h2: "Rizika" }, { bullets: analysis.risks });
      blocks.push({ h2: "Co nabídnout" }, { p: analysis.offer });
      if (!as && analysis.questions.length) blocks.push({ h2: "Dotazy na zadavatele" }, { bullets: analysis.questions });
    }
    if (items.length) blocks.push({ h2: "Co připravit do nabídky" }, { checks: items.map((i) => ({ text: i, done: Boolean(checks?.done[i]) })) });
    if (draft) {
      blocks.push({ h2: "Osnova nabídky" });
      for (const o of draft.outline) blocks.push({ p: o.heading }, { bullets: o.points });
      blocks.push({ h2: "Průvodní dopis" }, { p: draft.coverLetter });
    }
    if (kept.notes[t.id]) blocks.push({ h2: "Poznámky" }, { p: kept.notes[t.id] });
    if (!analysis && !draft) blocks.push({ p: "Tip: udělej nejdřív posouzení zakázky a návrh nabídky, podklady budou úplnější.", muted: true });
    const url = URL.createObjectURL(makeDocx(blocks));
    const a = document.createElement("a");
    a.href = url;
    a.download = `podklady-${(t.title || "zakazka").slice(0, 40).replace(/[^\p{L}\p{N}]+/gu, "-")}.docx`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const draftText = (d: Draft) =>
    [
      `Osnova nabídky: ${t.title}`,
      ...d.outline.flatMap((o, i) => [``, `${i + 1}. ${o.heading}`, ...o.points.map((p) => `   - ${p}`)]),
      ``,
      `Průvodní dopis`,
      ``,
      d.coverLetter,
    ].join("\n");

  return (
    <div className={`drawer-bg ${split ? "split" : ""}`} onClick={close}>
      <aside
        className="drawer"
        role="dialog"
        aria-modal={!split}
        aria-label={t.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="drawer-head">
          <button className="back" onClick={close}>
            ← Zpět
          </button>
          <div className="tags">
            <span className="tag">{t.source}</span>
            <AreaTags t={t} max={5} />
            {t.kind === "upcoming" && <span className="tag soon">připravovaná</span>}
            {t.product && t.product !== "–" && !productIsArea(t.product) && <span className="tag accent">{t.product}</span>}
          </div>
          <button className="icon" onClick={close} aria-label="Zavřít">
            ×
          </button>
        </div>
        {/* telefon: rozhodnutí pořád u palce, ať se pro něj nemusí rolovat zpátky nahoru */}
        <div className="detail-bar" role="group" aria-label="Co s zakázkou">
          {ACTIONS.map(({ s, label, icon }) => (
            <button key={s} className={`${s} ${status === s ? "on" : ""}`} onClick={() => setStatus(t, status === s ? "new" : s)} aria-pressed={status === s}>
              <Icon n={icon} size={16} />
              {label}
            </button>
          ))}
          <a className="open" href={t.url} target="_blank" rel="noreferrer" aria-label="Otevřít zakázku u zadavatele" title="Otevřít zakázku">
            ↗
          </a>
        </div>
        <h2 className="drawer-title" id="d-top">
          {t.title || "(bez názvu)"}
        </h2>
        <div className="drawer-buyer">
          <span>{t.buyer}</span>
          {t.buyer && (
            <button className={`ghost follow ${watching ? "on" : ""}`} onClick={() => toggleBuyer(t.buyer)}>
              <Icon n={watching ? "check" : "eye"} size={14} />
              {watching ? "Sleduješ" : "Sledovat zadavatele"}
            </button>
          )}
        </div>
        {t.related?.length ? (
          <p className="related-note">
            <Icon n="file" size={14} />
            <span>
              Stejný název má u zadavatele i jiné řízení:{" "}
              {t.related.map((r) => `${r.code}${r.published ? ` (zveřejněno ${new Date(r.published).toLocaleDateString("cs-CZ")})` : ""}`).join(", ")}. Nejspíš jde o
              znovu vyhlášenou zakázku – ověř na profilu, které řízení platí.
            </span>
          </p>
        ) : null}
        <nav className="jump" aria-label="Části detailu">
          {JUMPS.map(([id, label]) => (
            <button key={id} onClick={() => goTo(id)}>
              {label}
            </button>
          ))}
          {next && (
            <button className="primary next-step" onClick={next.run} disabled={busy !== null || (next.ai && ai.noAi)} title="Další krok u této zakázky">
              {next.label} →
            </button>
          )}
        </nav>

        {/* telefon: rozhodnutí na první pohled – verdikt a tři čísla */}
        <div className={`decide ${decide.cls}`}>
          <div className="decide-verdict">
            <b>{decide.label}</b>
            <span>{decide.from}</span>
          </div>
          <div className="decide-nums">
            <div>
              <small>Lhůta</small>
              <b className={left !== null && left <= 3 ? "bad" : left !== null && left <= 7 ? "mid" : ""}>
                {left === null ? "neuvedena" : left < 0 ? "uplynula" : left === 0 ? "dnes" : left === 1 ? "zítra" : `${left} dní`}
              </b>
            </div>
            <div>
              <small>Hodnota</small>
              <b>{t.value ? short(t.value, t.currency) : "neuvedena"}</b>
            </div>
            <div>
              <small>Shoda s nabídkou</small>
              <b>{t.score >= 0 ? t.score + " / 100" : "bez skóre"}</b>
            </div>
          </div>
        </div>
        <dl className="facts">
          <div>
            <dt>{t.deadlines?.length && t.deadlines.length > 1 ? "Lhůty částí" : "Lhůta"}</dt>
            <dd>
              {isOpen(t) ? <Deadline d={t.deadline} short /> : "Lhůta uplynula"}
              {t.deadlines?.map((d,i) => <div key={i} className={isOpen({ deadline: d.date, deadlines: [d] }) ? "cutoff" : "hint cutoff"}>{cutoffText(d)}</div>)}
            </dd>
          </div>
          <div>
            <dt>Hodnota</dt>
            <dd>{money(t.value, t.currency)}</dd>
          </div>
          <div>
            <dt>Zveřejněno</dt>
            <dd>{t.published ? new Date(t.published).toLocaleDateString("cs-CZ") : "neuvedeno"}</dd>
          </div>
          <div>
            <dt>AI skóre</dt>
            <dd style={{ color: scoreColor(t.score) }}>
              {t.score < 0 ? "–" : `${t.score} – ${scoreLabel(t.score)}`}
            </dd>
          </div>
          <div>
            <dt>Posouzení</dt>
            <dd className={assessed ? `pre-${VERDICT_CLS[assessed.verdict] ?? "mid"}` : "hint"}>{assessed ? assessed.verdict : "neposouzeno"}</dd>
          </div>
          {qd && qd.date >= today() && (
            <div>
              <dt>Dotazy na zadavatele do</dt>
              <dd>
                {new Date(qd.date).toLocaleDateString("cs-CZ")}
                {qd.estimated && <small className="hint"> odhad</small>}
              </dd>
            </div>
          )}
        </dl>
        {t.reason && <p className="reason">{t.reason}</p>}

        {changes.length > 0 && (
          <div className="changes">
            <div className="mine-head">
              <b>Změny od uložení</b>
              <button className="link" onClick={() => keep("changes", t.id, null)}>
                Beru na vědomí
              </button>
            </div>
            {changes.map((c, i) => (
              <div key={i} className="change">
                <span>{new Date(c.at).toLocaleDateString("cs-CZ")}</span>
                <span>
                  {CHANGE_LABEL[c.field]}: <s>{changeValue(c, c.from) || "–"}</s> → <b>{changeValue(c, c.to)}</b>
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="drawer-links">
          <a className="btn secondary" href={t.url} target="_blank" rel="noreferrer">
            Otevřít zakázku ↗
          </a>
          {t.deadline && <button onClick={() => exportIcs(t)}>Lhůta do kalendáře</button>}
        </div>

        <div className="flow status-row" aria-label="Stav zakázky">
          {FLOW.map((s) => (
            <button key={s} className={`${s} ${status === s ? "on" : ""}`} onClick={() => setStatus(t, status === s ? "new" : s)}>
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>

        {(status === "won" || status === "lost") && (
          <OutcomeForm
            key={`o-${t.id}`}
            won={status === "won"}
            value={kept.results[t.id] ?? null}
            save={(v) => keep("results", t.id, v)}
          />
        )}

        <h2 className="phase" id="d-decide">
          <span>1</span> Rozhodnout
        </h2>
        <h3 className="sec" id="d-docs">
          Zadávací podklady
        </h3>
        <div className="assess-up">
          <label className="assess-drop">
            <input type="file" multiple accept=".pdf,.docx,.xlsx,.odt,.ods,.zip,.txt,.csv" onChange={(e) => pickFiles([...(e.target.files ?? [])])} />
            <Icon n="file" size={20} />
            <span>
              <b>
                {files.length
                  ? `${files.length} ${files.length === 1 ? "soubor" : files.length < 5 ? "soubory" : "souborů"}, ${mb(files.reduce((n, f) => n + f.size, 0))}`
                  : "Nahraj zadávací podklady (nepovinné)"}
              </b>
              <br />
              <span className="hint">
                Jednou pro celou zakázku – použije je Posouzení zakázky i Zeptej se dokumentace. PDF, Word, Excel, ZIP, i velké;
                text se vytáhne v prohlížeči, soubory se nikam neukládají. Bez nahrání si AI dokumentaci najde sama.
              </span>
            </span>
          </label>
          {reading && <span className="hint">{reading}</span>}
          {docs && (
            <ul className="assess-files">
              {docs.map((d, i) => (
                <li key={i} className={d.note && !d.chars ? "err" : ""}>
                  {d.chars ? "✓" : "✕"} {d.name}{" "}
                  <small>
                    {d.pages ? `${d.pages} str., ` : ""}
                    {Math.round(d.chars / 1000)} tis. znaků{d.note ? ` – ${d.note}` : ""}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Assess
          t={t}
          profile={profile}
          ai={ai}
          texts={texts}
          saved={kept.assess?.[t.id] ?? null}
          keep={(v) => keep("assess", t.id, v)}
          analysis={analysis}
          keepAnalysis={(v) => keep("analysis", t.id, v)}
          changes={changes}
          openCompetitor={openCompetitor}
          addChecks={(items) => {
            // co je potřeba doložit, jde rovnou do seznamu „Co připravit do nabídky“
            const cur = kept.checks[t.id] ?? { done: {}, extra: [] };
            const extra = [...new Set([...cur.extra, ...items])].slice(0, 60);
            if (extra.length !== cur.extra.length) keep("checks", t.id, { ...cur, extra });
          }}
        />

        <AskDocs t={t} ai={ai} texts={texts} />

        <PriceHelper t={t} results={kept.results} marked={marked} openCompetitor={openCompetitor} />


        <h2 className="phase" id="d-prepare">
          <span>2</span> Připravit nabídku
        </h2>
        {analysis?.checklist?.length || kept.checks[t.id]?.extra.length ? (
          <Checklist
            items={analysis?.checklist ?? []}
            value={kept.checks[t.id] ?? { done: {}, extra: [] }}
            save={(v) => keep("checks", t.id, v)}
          />
        ) : null}

        <h3 className="sec">Dokumenty nabídky</h3>
        {company?.company.name ? (
          <>
            <p className="note">Vyplněné z firemního profilu. Když zadavatel přiložil vlastní formuláře, použij jeho.</p>
            <div className="row-btns">
              <button onClick={() => saveDocx("kryci-list", coverSheet(t, company.company, null))}>
                <Icon n="download" size={15} /> Krycí list
              </button>
              <button onClick={() => saveDocx("cestne-prohlaseni", eligibility(t, company.company))}>
                <Icon n="download" size={15} /> Čestné prohlášení (§ 74)
              </button>
              <button onClick={() => saveDocx("reference", referenceList(t, company.company, chosenRefs()))}>
                <Icon n="download" size={15} /> Seznam referencí
              </button>
            </div>
          </>
        ) : (
          <p className="note">Vyplň v Nastavení → Firma a reference IČO firmy a radar ti připraví krycí list, čestné prohlášení a seznam referencí.</p>
        )}

        <h3 className="sec" id="d-draft">
          Návrh nabídky
        </h3>
        {error && <div className="warn">{error}</div>}
        {!draft && busy !== "draft" && (
          <div className="ai-cta">
            <span>Osnova nabídky na míru této zakázce a průvodní dopis. Použije i posouzení zakázky, pokud je hotové.</span>
            <button className={nk === "draft" ? "primary" : ""} onClick={() => runAi("draft")} disabled={ai.noAi || busy !== null}>
              Navrhnout
            </button>
          </div>
        )}
        {busy === "draft" && (
          <div className="ai-cta">
            <div className="radar" aria-hidden="true" />
            <span>Píšu osnovu a dopis, asi 30 vteřin…</span>
          </div>
        )}
        {draft && (
          <div className="analysis">
            <ol className="outline">
              {draft.outline.map((o) => (
                <li key={o.heading}>
                  <b>{o.heading}</b>
                  <ul>
                    {o.points.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            {draft.references?.length ? (
              <>
                <h4>Vybrané reference</h4>
                <ul>
                  {chosenRefs().map((r) => (
                    <li key={r.id}>
                      {r.title} – {r.client} ({r.year})
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <h4>Průvodní dopis</h4>
            <p className="letter">{draft.coverLetter}</p>
            <div className="drawer-links">
              <button
                onClick={() =>
                  navigator.clipboard.writeText(draftText(draft)).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                }
              >
                {copied ? "Zkopírováno" : "Kopírovat celé"}
              </button>
              {busy !== "draft" && !ai.noAi && (
                <button className="link" onClick={() => runAi("draft")}>
                  Navrhnout znovu
                </button>
              )}
            </div>
          </div>
        )}

        <div className="export">
          <button onClick={exportWord}>
            <Icon n="download" size={16} /> Stáhnout podklady do Wordu
          </button>
          <span className="hint">Posouzení zakázky, checklist, osnova, průvodní dopis a poznámky v jednom souboru</span>
        </div>

        <h2 className="phase" id="d-context">
          <span>3</span> Souvislosti
        </h2>
        <BuyerSection
          key={t.id}
          t={t}
          profile={profile}
          keywords={keywords}
          ai={ai}
          saved={kept.history[t.id] ?? null}
          keep={keep}
          openCompetitor={openCompetitor}
        />

        {t.description && (
          <>
            <h3 className="sec">Popis zakázky</h3>
            <p className="desc">{t.description}</p>
          </>
        )}

        <h3 className="sec" id="d-notes">
          Poznámky
        </h3>
        <textarea
          className="notes"
          placeholder="Kontakt na zadavatele, cena, kdo pomůže s nabídkou…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

      </aside>
    </div>
  );
}

// co přiložit k nabídce: body z AI rozboru + vlastní, odškrtávání se ukládá (i na mobil)
function Checklist({ items, value, save }: { items: string[]; value: Checks; save: (v: Checks) => void }) {
  const [add, setAdd] = useState("");
  const all = [...items, ...value.extra];
  const done = all.filter((i) => value.done[i]).length;
  const toggle = (i: string) => save({ ...value, done: { ...value.done, [i]: !value.done[i] } });
  return (
    <>
      <h3 className="sec">
        Co připravit do nabídky{" "}
        <span className={`count ${done === all.length ? "all" : ""}`}>
          {done}/{all.length}
        </span>
      </h3>
      <div className="meter">
        <span style={{ width: `${(done / Math.max(1, all.length)) * 100}%`, background: "var(--good)" }} />
      </div>
      <ul className="checklist">
        {all.map((i) => (
          <li key={i} className={value.done[i] ? "done" : ""}>
            <label>
              <input type="checkbox" checked={Boolean(value.done[i])} onChange={() => toggle(i)} />
              <span>{i}</span>
            </label>
            {value.extra.includes(i) && (
              <button className="link" onClick={() => save({ ...value, extra: value.extra.filter((x) => x !== i) })}>
                odebrat
              </button>
            )}
          </li>
        ))}
      </ul>
      <form
        className="add-item"
        onSubmit={(e) => {
          e.preventDefault();
          if (add.trim() && !all.includes(add.trim())) save({ ...value, extra: [...value.extra, add.trim()] });
          setAdd("");
        }}
      >
        <input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Přidat vlastní položku…" />
        <button disabled={!add.trim()}>Přidat</button>
      </form>
    </>
  );
}

// doporučená cena bez AI: předpokládaná hodnota, ceny podobných zakázek (ISVZ, TED, Registr smluv) a tvoje výsledky
function PriceHelper({
  t,
  results,
  marked,
  openCompetitor,
}: {
  t: ScoredTender;
  results: Record<string, Outcome>;
  marked: Record<string, ScoredTender>;
  openCompetitor: (name: string) => void;
}) {
  const [m, setM] = useState<Market | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => setM(null), [t.id]);

  // jak blízko odhadu se v minulosti vyhrávalo (vítězná cena / předpokládaná hodnota)
  const ratios = Object.entries(results)
    .map(([id, r]) => ({ r, est: marked[id]?.value }))
    .filter(({ r, est }) => r.price && est)
    .map(({ r, est }) => r.price! / est!);
  const ownRatio = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : null;

  async function load() {
    setBusy(true);
    try {
      const res = await post("/api/market", {
        cpv: t.cpv.slice(0, 4).join(" "),
        keywords: t.cpv.length ? "" : t.title,
        days: 1095,
      });
      if (res.ok) setM(await res.json());
    } finally {
      setBusy(false);
    }
  }

  const est = t.value && (t.currency ?? "CZK") === "CZK" ? t.value : null;
  const p = m?.prices;
  // odhad: u známé hodnoty 85–95 % (s vlastní zkušeností její poměr ±5 %), jinak běžné rozpětí podobných
  const range: [number, number] | null = p?.count && p.count >= 5 && p.p25 && p.p75 ? [p.p25,p.p75] : est
    ? ownRatio
      ? [est * Math.max(0, ownRatio - 0.05), est * (ownRatio + 0.05)]
      : [est * 0.85, est * 0.95]
    : null;

  return (
    <>
      <h3 className="sec">Cena, šance a konkurence</h3>
      {!m && !est ? (
        <button onClick={load} disabled={busy}>
          {busy ? "Počítám…" : "Porovnat s podobnými zakázkami – cena, šance, kdo vyhrával (zdarma)"}
        </button>
      ) : (
        <div className="price">
          {range && <small className="hint">{p && p.count >= 5 ? "Prostředních 50 % cen ve vzorku" : "Modelové rozpětí podle předpokládané hodnoty"}</small>}
          {range ? (
            <p className="price-range">
              <b>
                {moneyShort(range[0])} – {moneyShort(range[1])}
              </b>{" "}
              <span className="hint">bez DPH</span>
            </p>
          ) : (
            <p className="note">Bez předpokládané hodnoty a bez podobných zakázek se cena odhadnout nedá.</p>
          )}
          <ul className="price-why">
            {est && <li>Předpokládaná hodnota zakázky: {money(est)}.</li>}
            {ownRatio && (
              <li>
                Tvoje uzavřené zakázky: vítězná cena byla v průměru {Math.round(ownRatio * 100)} % předpokládané hodnoty
                ({ratios.length}×).
              </li>
            )}
            {!ownRatio && est && (!p || p.count < 5) && <li>Scénář 85–95 % předpokládané hodnoty. Pro srovnání potřebujeme alespoň 5 cen.</li>}
            {m && <li>Vzorek {m.period.from ?? "?"} až {m.period.to ?? "?"} · stav k {m.period.asOf}.</li>}
            {p?.median ? (
              <li>
                Podobné zakázky ({p.count}): medián {money(p.median)}, běžně {money(p.p25, "")}– {money(p.p75)}.
              </li>
            ) : m ? (
              <li>Podobné zakázky s cenou jsme nenašli.</li>
            ) : null}
            {m?.offers ? <li>Průměrně {m.offers.avg.toFixed(1).replace(".", ",")} nabídky na zakázku.</li> : null}
          </ul>
          {m && <Chance t={t} sampleSize={m.offers?.count ?? 0} offersAvg={m.offers?.avg ?? null} results={results} />}
          {m && m.topWinners.length > 0 && (
            <div className="similar">
              <h4>Kdo vyhrával podobné (3 roky)</h4>
              {m.topWinners.slice(0, 5).map((w) => (
                <button key={w.name} className="mine-row" onClick={() => openCompetitor(w.name)} title="Profil konkurenta">
                  <span>{w.name}</span>
                  <span className="note">
                    {w.wins}× výhra{w.avg ? `, průměr ${moneyShort(w.avg)}` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!m && (
            <button className="link" onClick={load} disabled={busy}>
              {busy ? "Načítám…" : "Porovnat s podobnými zakázkami – šance a kdo vyhrával"}
            </button>
          )}
        </div>
      )}
    </>
  );
}

// hrubý odhad šance na výhru (lib/bidmath.ts)
function Chance({ t, offersAvg, results, sampleSize }: { sampleSize: number; t: ScoredTender; offersAvg: number | null; results: Record<string, Outcome> }) {
  const decided = Object.values(results);
  const c = winChance({
    sampleSize, score: t.score,
    offersAvg,
    small: isSmall(t),
    ownWins: decided.filter((r) => r.winner === "my").length,
    ownDecided: decided.length,
  });
  if (!c) return <p className="note">Pro modelový odhad chybí dost výsledků s počtem nabídek ({sampleSize} z 10).</p>;
  return (
    <div className={`chance ${c.level === "vysoká" ? "hi" : c.level === "střední" ? "mid" : "lo"}`}>
      <b>
        Modelový scénář · {c.level} šance, asi {c.pct} %
      </b>
      <ul className="price-why">
        {c.why.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <span className="hint">Orientační výpočet ze vzorku {sampleSize} řízení. Skutečná úspěšnost se může lišit.</span>
    </div>
  );
}

// Posouzení zakázky – nahrané podklady (text se vytáhne v prohlížeči) → kvalifikace vs. firma a reference + odhad realizace
const mb = (b: number) => (b < 100_000 ? `${Math.max(1, Math.round(b / 1000))} kB` : `${(b / 1_000_000).toLocaleString("cs-CZ", { maximumFractionDigits: 1 })} MB`);
const Q_STATUS: Record<string, string> = { splněno: "ok", doložit: "doc", nesplněno: "no", nejasné: "q" };
const VERDICT_CLS: Record<string, string> = { podat: "good", "podat s partnerem": "mid", nepodávat: "bad", nejasné: "mid" };
function Assess({
  t,
  profile,
  ai,
  texts,
  saved,
  keep,
  analysis,
  keepAnalysis,
  changes,
  openCompetitor,
  addChecks,
}: {
  t: ScoredTender;
  profile: string;
  ai: Ai;
  texts: { name: string; text: string }[] | null;
  saved: Assessment | null;
  keep: (v: Assessment | null) => void;
  analysis: Analysis | null;
  keepAnalysis: (v: Analysis) => void;
  changes: Change[];
  openCompetitor: (name: string) => void;
  addChecks: (items: string[]) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  useEffect(() => {
    fetch("/api/company")
      .then((r) => r.json())
      .then((d) => setHasProfile(Boolean(d.company?.capabilities?.trim() || Object.values(d.company?.turnover ?? {}).some(Boolean))))
      .catch(() => {});
  }, []);
  useEffect(() => setError(""), [t.id]);

  async function run(model: Model) {
    setError("");
    try {
      const list = texts ?? [];
      setBusy(model === "opus" ? "Důkladná kontrola před podáním (Opus), obvykle 2–4 minuty…" : "Rychlé posouzení (Haiku), obvykle do minuty…");
      const res = await post("/api/assess", { tender: t, profile, model, texts: list });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? `Chyba ${res.status}`);
      ai.onCost(d.cost ?? 0);
      keep(d.data);
      if (d.analysis) keepAnalysis(d.analysis);
      addChecks((d.data as Assessment).qualification.filter((q) => q.status === "doložit").map((q) => `Doložit: ${q.requirement}`));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  const a = saved;
  // zakázka se od posouzení změnila (lhůta, popis, hodnota) – posouzení už nemusí platit
  const stale = a?.at ? changes.filter((c) => c.at > a.at!) : [];
  return (
    <>
      <h3 className="sec" id="d-assess">
        Posouzení zakázky <span className="hint">kvalifikace, realizace, cena, smlouva</span>
      </h3>
      {hasProfile === false && (
        <div className="warn">
          Vyplň v Nastavení → Firma a reference čísla pro kvalifikaci (obrat, pojištění, certifikace, tým) a reference – bez nich
          většina požadavků vyjde jako nejasná.
        </div>
      )}
      <div className="assess-up">
        <span className="hint">
          {texts ? `Použije nahrané podklady (${texts.length}).` : "Podklady nahoře nejsou nahrané – AI vezme dokumentaci, kterou najde sama."}
        </span>
        <div className="assess-modes">
          <button className="assess-mode" disabled={busy !== null || ai.noAi} onClick={() => run("haiku")}>
            <b>
              <Icon n="search" size={15} /> Rychlé posouzení
            </b>
            <span>Na každou zajímavou zakázku: co chtějí, kvalifikace, odhad práce, cena a verdikt.</span>
            <small>Haiku, asi 1–10 centů, do minuty</small>
          </button>
          <button
            className={`assess-mode deep ${a && a.model !== "opus" && (a.verdict === "podat" || a.verdict === "podat s partnerem") ? "recommended" : ""}`}
            disabled={busy !== null || ai.noAi}
            onClick={() => run("opus")}
          >
            <b>
              <Icon n="shield" size={15} /> Důkladná kontrola před podáním
            </b>
            <span>Když zvažuješ podání: pečlivější čtení celé dokumentace, přesnější kvalifikace i odhad.</span>
            <small>Opus, asi 0,3–1,5 $, 2–4 minuty</small>
            {a && a.model !== "opus" && (a.verdict === "podat" || a.verdict === "podat s partnerem") && (
              <em className="assess-tip">Doporučeno – rychlé posouzení vyšlo kladně</em>
            )}
          </button>
        </div>
      </div>
      {busy && (
        <div className="ai-cta">
          <div className="radar" aria-hidden="true" />
          <span>{busy}</span>
        </div>
      )}
      {error && <div className="warn">{error}</div>}
      {!a && !busy && analysis && (
        <div className="analysis assess">
          <span className="assess-kind">Dřívější rozbor – kvalifikace ještě neposouzena</span>
          <p className="assess-summary">{analysis.summary}</p>
          <AnalysisList title="Rizika" items={analysis.risks} />
          <h4>Co nabídnout</h4>
          <p>{analysis.offer}</p>
          <AnalysisList title="Hodnoticí kritéria" items={analysis.criteria ?? []} />
        </div>
      )}
      {a && !busy && (
        <div className="analysis assess">
          <span className={`assess-kind ${a.model === "opus" ? "deep" : ""}`}>
            {a.model === "opus" ? "Důkladná kontrola před podáním" : "Rychlé posouzení"}
          </span>
          {stale.length > 0 && (
            <div className="warn stale">
              Zakázka se od posouzení změnila ({[...new Set(stale.map((c) => CHANGE_LABEL[c.field].toLowerCase()))].join(", ")}) – spusť
              posouzení znovu, ať sedí na aktuální zadání.
            </div>
          )}
          <div className={`verdict ${VERDICT_CLS[a.verdict] ?? "mid"}`}>
            <b>{a.verdict === "podat" ? "Podat" : a.verdict === "podat s partnerem" ? "Podat s partnerem / poddodavatelem" : a.verdict === "nepodávat" ? "Nepodávat" : "Nejasné – doplň podklady nebo profil"}</b>
            <span>{a.verdictReason}</span>
          </div>
          {analysis?.summary && <p className="assess-summary">{analysis.summary}</p>}
          <h4>
            Kvalifikace{" "}
            <span className="hint">
              {(["splněno", "doložit", "nesplněno", "nejasné"] as const)
                .map((st) => [st, a.qualification.filter((q) => q.status === st).length] as const)
                .filter(([, n]) => n)
                .map(([st, n]) => `${n}× ${st}`)
                .join(", ")}
            </span>
          </h4>
          <div className="qual-list">
            {a.qualification.map((q, i) => (
              <div key={i} id={`qual-${i}`} className={`qual ${Q_STATUS[q.status]}`}>
                <span className="qual-st">{q.status}</span>
                <div>
                  <b>{q.requirement}</b> <span className="hint">{q.area}{q.where ? `, ${q.where}` : ""}</span>
                  {q.evidenceUrl && /^https:\/\//.test(q.evidenceUrl) && <p><a href={q.evidenceUrl} target="_blank" rel="noreferrer">Otevřít podklad ↗</a></p>}
                  {q.how && <p>{q.how}</p>}
                  {q.calc && (
                    <p className="qual-calc">
                      <b>Výpočet z profilu:</b> {q.calc}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
          <h4>
            Realizace: {a.delivery.feasible === "ano" ? "zvládneme" : a.delivery.feasible === "částečně" ? "zčásti" : "nezvládneme"}
            {a.delivery.totalMd ? <span className="hint"> – odhad {Math.round(a.delivery.totalMd)} člověkodní</span> : null}
          </h4>
          <p>{a.delivery.summary}</p>
          {a.delivery.parts.length > 0 && (
            <div className="table-wrap">
              <table className="md-table">
                <thead>
                  <tr>
                    <th>Část</th>
                    <th>Jak</th>
                    <th>MD</th>
                    <th>Riziko</th>
                  </tr>
                </thead>
                <tbody>
                  {a.delivery.parts.map((p, i) => (
                    <tr key={i}>
                      <td>{p.item}</td>
                      <td>{p.how}</td>
                      <td>{Math.round(p.effortMd * 10) / 10}</td>
                      <td className={`risk ${p.risk === "vysoké" ? "hi" : p.risk === "střední" ? "mid" : ""}`}>{p.risk}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {a.delivery.stack && (
            <p>
              <b>Technologie:</b> {a.delivery.stack}
            </p>
          )}
          {a.delivery.timeline && (
            <p>
              <b>Termín:</b> {a.delivery.timeline}
            </p>
          )}
          {a.price ? (
            <p className={`price-check ${a.price.level === "ztráta" ? "bad" : a.price.level === "těsné" ? "mid" : a.price.level === "ok" ? "good" : ""}`}>
              <b>Vyjde to cenově? {a.price.level === "ztráta" ? "Ne" : a.price.level === "těsné" ? "Natěsno" : a.price.level === "ok" ? "Ano" : "Nelze porovnat"}</b>{" "}
              {a.price.text}
            </p>
          ) : (
            a.delivery.totalMd > 0 && (
              <p className="hint">Doplň v Nastavení → Firma denní sazbu a příští posouzení ukáže, jestli zakázka cenově vyjde.</p>
            )
          )}
          {a.contract && a.contract.length > 0 && (
            <>
              <h4>
                Smluvní rizika{" "}
                <span className="hint">
                  {a.contract.filter((x) => x.severity === "vysoké").length ? `${a.contract.filter((x) => x.severity === "vysoké").length}× vysoké` : "žádné vysoké"}
                </span>
              </h4>
              <div className="qual-list">
                {a.contract.map((x, i) => (
                  <div key={i} className={`qual ${x.severity === "vysoké" ? "no" : x.severity === "střední" ? "q" : "ok"}`}>
                    <span className="qual-st">{x.severity}</span>
                    <div>
                      <b>{x.risk}</b> {x.where && <span className="hint">{x.where}</span>}
                      {x.note && <p>{x.note}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {a.partners && a.partners.length > 0 && (
            <>
              <h4>
                Možní partneři <span className="hint">kdo podobné zakázky za poslední 3 roky vyhrává</span>
              </h4>
              <div className="partner-list">
                {a.partners.map((p) => (
                  <button key={p.name} className="partner" onClick={() => openCompetitor(p.name)}>
                    <b>{p.name}</b>
                    <span>
                      {p.wins}× vyhrál{p.total ? `, celkem ${money(p.total)}` : ""}
                    </span>
                    <small>{p.example}</small>
                  </button>
                ))}
              </div>
              <p className="hint">Ťuknutím uvidíš jejich zakázky. Společnou nabídku nebo poddodávku umožňuje § 82 a § 83 ZZVZ.</p>
            </>
          )}
          {analysis && (
            <>
              <AnalysisList title="Další rizika" items={analysis.risks} />
              {analysis.offer && (
                <>
                  <h4>Co nabídnout</h4>
                  <p>{analysis.offer}</p>
                </>
              )}
              <AnalysisList title="Hodnoticí kritéria" items={analysis.criteria ?? []} />
            </>
          )}
          <AnalysisList title="Co chybí a jak to vyřešit" items={a.gaps} />
          <AnalysisList title="Doplň do firemního profilu" items={a.missingInfo} />
          <AnalysisList title="Dotazy na zadavatele" items={a.questions} />
          <div className={`docs-read ${a.skipped?.length || !a.sources?.length ? "partial" : ""}`}>
            <b>
              {a.sources?.length
                ? `Přečteno ${a.sources.length} z ${a.sources.length + (a.skipped ?? []).filter((x) => !x.why.startsWith("přečten jen")).length} dokumentů`
                : "Dokumentace se nepodařila načíst – posouzení vychází jen ze stránky zakázky"}
            </b>
            {a.sources?.length ? <span>{a.sources.join(", ")}</span> : null}
            {a.skipped && a.skipped.length > 0 && (
              <>
                <b className="miss">Nepřečteno nebo jen zčásti</b>
                <ul>
                  {a.skipped.map((x, i) => (
                    <li key={i}>
                      {x.name} <span className="hint">– {x.why}</span>
                    </li>
                  ))}
                </ul>
                <span className="hint">Chybí mezi přečtenými kvalifikace nebo smlouva? Nahraj je nahoře v Zadávacích podkladech a spusť posouzení znovu.</span>
              </>
            )}
          </div>
          <p className="note sources">
            {a.model === "opus" ? "Důkladná kontrola (Opus)" : "Rychlé posouzení (Haiku)"}, {a.at ? new Date(a.at).toLocaleString("cs-CZ") : ""}.
            Čísla s označením „Výpočet z profilu“ jsou spočítaná, zbytek je odhad AI – před podáním ověř v dokumentaci.
          </p>
        </div>
      )}
    </>
  );
}

// otázky nad zadávací dokumentací, odpověď s odkazem na stranu
function AskDocs({ t, ai, texts }: { t: ScoredTender; ai: Ai; texts: { name: string; text: string }[] | null }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<{ q: string; a: string; cites: { doc: string; where: string }[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setList([]);
    setError("");
  }, [t.id]);
  async function ask(question: string) {
    setBusy(true);
    setError("");
    try {
      const res = await post("/api/ask", { tender: t, question, model: ai.model, texts: texts ?? undefined });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? `Chyba ${res.status}`);
      ai.onCost(d.cost ?? 0);
      setList((cur) => [{ q: question, a: d.text, cites: d.cites ?? [] }, ...cur]);
      setQ("");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const examples = ["Jaké reference požadují?", "Jaké jsou sankce a pokuty?", "Do kdy a jak se podává nabídka?"];
  return (
    <>
      <h3 className="sec">Zeptej se dokumentace</h3>
      <form
        className="add-item"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) ask(q.trim());
        }}
      >
        <input placeholder="Např. Jaké certifikace požadují?" value={q} onChange={(e) => setQ(e.target.value)} disabled={ai.noAi} />
        <button style={{ marginTop: 0 }} disabled={busy || !q.trim() || ai.noAi}>
          {busy ? "Čtu…" : "Zeptat se"}
        </button>
      </form>
      {!list.length && !busy && (
        <div className="chips" style={{ marginTop: 8 }}>
          {examples.map((x) => (
            <button key={x} onClick={() => ask(x)} disabled={ai.noAi}>
              {x}
            </button>
          ))}
        </div>
      )}
      {busy && <p className="note">Čtu dokumentaci, první otázka trvá do minuty, další jsou rychlejší…</p>}
      {error && <div className="warn">{error}</div>}
      {list.map((x, i) => (
        <div key={i} className="qa">
          <b>{x.q}</b>
          <p>{x.a}</p>
          {x.cites.length > 0 && <span className="hint">Zdroj: {x.cites.map((c) => `${c.doc} (${c.where})`).join("; ")}</span>}
        </div>
      ))}
    </>
  );
}

// firemní profil (z ARES podle IČO) a knihovna referencí pro dokumenty a návrh nabídky
function CompanyPanel() {
  const [c, setC] = useState<Company | null>(null);
  const [refs, setRefs] = useState<Reference[]>([]);
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<Reference | null>(null);
  useEffect(() => {
    fetch("/api/company")
      .then((r) => r.json())
      .then((d) => {
        if (d.company) setC(d.company);
        setRefs(d.references ?? []);
      })
      .catch(() => {});
  }, []);
  if (!c) return null;
  type TextKey = "name" | "address" | "dic" | "person" | "role" | "email" | "phone" | "bank";
  const field = (k: TextKey, label: string, ph = "") => (
    <div>
      <label>{label}</label>
      <input value={c[k]} placeholder={ph} onChange={(e) => setC({ ...c, [k]: e.target.value })} />
    </div>
  );
  // částka psaná s mezerami („2 400 000“) → číslo
  const amount = (v: string) => Number(v.replace(/[^\d]/g, "")) || null;
  const shown = (v: number | null | undefined) => (v ? v.toLocaleString("cs-CZ") : "");
  const years = Array.from({ length: 3 }, (_, i) => String(new Date().getFullYear() - 1 - i));
  const certs = c.certs ?? [];
  const team = c.team ?? [];
  async function save(body: object, done: string) {
    const res = await post("/api/company", body);
    const d = await res.json();
    if (!res.ok) return setMsg(d.error ?? "Nepodařilo se");
    if (d.company) setC(d.company);
    if (d.references) setRefs(d.references);
    setMsg(done);
    setTimeout(() => setMsg(""), 2500);
  }
  const blank: Reference = { id: "", title: "", client: "", year: String(new Date().getFullYear()), value: null, description: "", contact: "" };
  return (
    <>
      <h3 className="sec">Firma a reference</h3>
      <p className="note">Z toho radar vyplní krycí list, čestné prohlášení a seznam referencí a AI vybere reference do návrhu nabídky.</p>
      <div className="add-item">
        <input value={c.ico} placeholder="IČO" inputMode="numeric" onChange={(e) => setC({ ...c, ico: e.target.value })} />
        <button onClick={() => save({ ares: c.ico }, "Načteno z ARES – zkontroluj a ulož.")} disabled={!c.ico.trim()}>
          Načíst z ARES
        </button>
      </div>
      <div className="row">
        {field("name", "Obchodní firma / jméno")}
        {field("address", "Sídlo")}
        {field("dic", "DIČ")}
        {field("person", "Kdo podepisuje")}
        {field("role", "Funkce", "jednatel / podnikatel (OSVČ)")}
        {field("email", "E-mail")}
        {field("phone", "Telefon")}
        {field("bank", "Bankovní spojení")}
      </div>
      <h4 className="sub-h">Čísla pro kvalifikaci</h4>
      <p className="note">
        Posouzení zakázky je porovná s požadavky zadavatele výpočtem, ne odhadem – obrat, limit pojištění, platnost certifikátů. Co
        nevyplníš, vyjde jako nejasné.
      </p>
      <div className="row">
        {years.map((y) => (
          <div key={y}>
            <label>Obrat {y} (Kč bez DPH)</label>
            <input
              inputMode="numeric"
              value={shown(c.turnover?.[y])}
              placeholder="např. 2 400 000"
              onChange={(e) => setC({ ...c, turnover: { ...c.turnover, [y]: amount(e.target.value) } })}
            />
          </div>
        ))}
        <div>
          <label>Pojištění odpovědnosti – limit (Kč)</label>
          <input inputMode="numeric" value={shown(c.insurance)} placeholder="např. 5 000 000" onChange={(e) => setC({ ...c, insurance: amount(e.target.value) })} />
        </div>
        <div>
          <label>Denní sazba (Kč bez DPH za člověkoden)</label>
          <input inputMode="numeric" value={shown(c.dayRate)} placeholder="např. 8 000" onChange={(e) => setC({ ...c, dayRate: amount(e.target.value) })} />
        </div>
      </div>
      <label>Certifikace a oprávnění</label>
      {certs.map((x, i) => (
        <div key={i} className="add-item fact-row">
          <input value={x.name} placeholder="např. ISO 27001" onChange={(e) => setC({ ...c, certs: certs.map((y, j) => (j === i ? { ...y, name: e.target.value } : y)) })} />
          <input
            type="month"
            value={x.until}
            aria-label="Platí do"
            title="Platí do (nech prázdné, když platnost nekončí)"
            onChange={(e) => setC({ ...c, certs: certs.map((y, j) => (j === i ? { ...y, until: e.target.value } : y)) })}
          />
          <button className="ghost" onClick={() => setC({ ...c, certs: certs.filter((_, j) => j !== i) })} aria-label="Odebrat certifikát">
            ×
          </button>
        </div>
      ))}
      <button className="ghost add-fact" onClick={() => setC({ ...c, certs: [...certs, { name: "", until: "" }] })}>
        + Přidat certifikát
      </button>
      <label>Tým (role, ne jména)</label>
      {team.map((m, i) => (
        <div key={i} className="add-item fact-row">
          <input value={m.role} placeholder="např. vedoucí projektu" onChange={(e) => setC({ ...c, team: team.map((y, j) => (j === i ? { ...y, role: e.target.value } : y)) })} />
          <input
            className="narrow"
            inputMode="numeric"
            value={m.years ?? ""}
            placeholder="let praxe"
            onChange={(e) => setC({ ...c, team: team.map((y, j) => (j === i ? { ...y, years: amount(e.target.value) } : y)) })}
          />
          <input value={m.note} placeholder="vzdělání, certifikace, úvazek" onChange={(e) => setC({ ...c, team: team.map((y, j) => (j === i ? { ...y, note: e.target.value } : y)) })} />
          <button className="ghost" onClick={() => setC({ ...c, team: team.filter((_, j) => j !== i) })} aria-label="Odebrat člena týmu">
            ×
          </button>
        </div>
      ))}
      <button className="ghost add-fact" onClick={() => setC({ ...c, team: [...team, { role: "", years: null, note: "" }] })}>
        + Přidat člena týmu
      </button>
      <label>Co umíš a čím disponuješ (pro posouzení zakázky)</label>
      <textarea
        className="capabilities"
        value={c.capabilities ?? ""}
        onChange={(e) => setC({ ...c, capabilities: e.target.value })}
        placeholder={"Technologie: React, Node.js, PostgreSQL, Azure, vlastní CRM Kotva a LMS\nCo děláme nejčastěji: portály pro obce, evidence, e-learning\nPartneři: kyberbezpečnost – firma XY (ISO 27001)\nOstatní, co se nevešlo do polí výše"}
      />
      <div className="row-btns">
        <button className="primary" onClick={() => save({ company: c }, "Firma uložena.")}>
          Uložit firmu
        </button>
        {msg && <span className="saved">{msg}</span>}
      </div>

      <h4 className="sub-h">Reference ({refs.length})</h4>
      {refs.map((r) => (
        <div key={r.id} className="check ok">
          <span>
            <b>{r.title}</b>
            <br />
            <span className="hint">
              {r.client}, {r.year}
              {r.value ? `, ${money(r.value)}` : ""}
            </span>
          </span>
          <span className="state">
            <button className="link" onClick={() => setEdit(r)}>
              upravit
            </button>{" "}
            <button className="link" onClick={() => save({ removeReference: r.id }, "Smazáno.")}>
              smazat
            </button>
          </span>
        </div>
      ))}
      {edit ? (
        <div className="card ref-edit">
          <label>Název projektu</label>
          <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="např. Vzdělávací portál pro zaměstnance" />
          <div className="row">
            <div>
              <label>Objednatel</label>
              <input value={edit.client} onChange={(e) => setEdit({ ...edit, client: e.target.value })} />
            </div>
            <div>
              <label>Rok</label>
              <input value={edit.year} onChange={(e) => setEdit({ ...edit, year: e.target.value })} />
            </div>
            <div>
              <label>Cena bez DPH (Kč)</label>
              <input
                inputMode="decimal"
                value={edit.value ?? ""}
                onChange={(e) => setEdit({ ...edit, value: Number(e.target.value.replace(/\s/g, "")) || null })}
              />
            </div>
          </div>
          <label>Co jsi dodal</label>
          <textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
          <label>Kontakt pro ověření (volitelně)</label>
          <input value={edit.contact} onChange={(e) => setEdit({ ...edit, contact: e.target.value })} />
          <div className="row-btns">
            <button
              className="primary"
              disabled={!edit.title.trim()}
              onClick={() => {
                save({ reference: edit }, "Reference uložena.");
                setEdit(null);
              }}
            >
              Uložit referenci
            </button>
            <button className="ghost" onClick={() => setEdit(null)}>
              Zrušit
            </button>
          </div>
        </div>
      ) : (
        <button onClick={() => setEdit(blank)}>+ Přidat referenci</button>
      )}
    </>
  );
}

// výsledek po rozhodnutí: kdo vyhrál a za kolik – pro přehled úspěšnosti a příští odhad ceny
function OutcomeForm({ won, value, save }: { won: boolean; value: Outcome | null; save: (v: Outcome) => void }) {
  const [v, setV] = useState<Outcome>(value ?? { winner: won ? "my" : "", price: null, ourPrice: null, note: "", date: today() });
  const [saved, setSaved] = useState(false);
  const num = (s: string) => (s.trim() ? Number(s.replace(/\s/g, "").replace(",", ".")) || null : null);
  return (
    <form
      className="card outcome"
      onSubmit={(e) => {
        e.preventDefault();
        save(won ? { ...v, winner: "my", price: v.ourPrice } : v);
        setSaved(true);
      }}
    >
      <b>{won ? "Výhra – zapiš cenu" : "Kdo vyhrál?"}</b>
      <div className="row">
        {!won && (
          <div>
            <label>Vítěz</label>
            <input value={v.winner} onChange={(e) => setV({ ...v, winner: e.target.value })} placeholder="Název firmy" />
          </div>
        )}
        {!won && (
          <div>
            <label>Vítězná cena (Kč bez DPH)</label>
            <input inputMode="decimal" defaultValue={v.price ?? ""} onChange={(e) => setV({ ...v, price: num(e.target.value) })} />
          </div>
        )}
        <div>
          <label>{won ? "Naše cena (Kč bez DPH)" : "Naše nabídka (Kč bez DPH)"}</label>
          <input inputMode="decimal" defaultValue={v.ourPrice ?? ""} onChange={(e) => setV({ ...v, ourPrice: num(e.target.value) })} />
        </div>
      </div>
      <label>Poznámka (proč, co příště jinak)</label>
      <input value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
      <div className="row-btns">
        <button className="primary" style={{ marginTop: 10 }}>
          Uložit výsledek
        </button>
        {saved && <span className="saved">Uloženo</span>}
      </div>
    </form>
  );
}

// rychlé skoky v detailu zakázky (hlavně na mobilu, kde je detail dlouhý)
const JUMPS: [string, string][] = [
  ["d-top", "Přehled"],
  ["d-decide", "1 Rozhodnout"],
  ["d-prepare", "2 Připravit"],
  ["d-context", "3 Souvislosti"],
];
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });

// co je u zakázky další krok (jedno hlavní tlačítko v detailu, řádek na kartě)
type NextKind = "verify" | "date" | "assess" | "draft" | "word" | "sent" | null;
function nextKind(t: ScoredTender, status: Status, assess: Assessment | null | undefined, draft: Draft | null | undefined): NextKind {
  if (status === "no" || status === "won" || status === "lost") return null;
  if (status === "sent") return "sent";
  if (!isOpen(t)) return null;
  const d = decision(t, assess ?? undefined);
  if (d.verifyDate) return "date";
  if (!assess) return "assess";
  if (assess.verdict === "nepodávat") return null;
  if (!d.ready) return "verify";
  if (!draft) return "draft";
  return "word";
}
const NEXT_TEXT: Record<Exclude<NextKind, null>, string> = {
  date: "Ověřit lhůtu",
  verify: "Ověřit podmínky",
  assess: "Posoudit zakázku",
  draft: "Navrhnout nabídku",
  word: "Stáhnout podklady a podat",
  sent: "Podáno – zapsat výsledek",
};

// appka z plochy nemá obnovení stažením stránky dolů jako prohlížeč – doplníme ho
function PullToRefresh({ disabled }: { disabled: boolean }) {
  const [pull, setPull] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone;
    if (!standalone || disabled) return;
    let dist = 0;
    const down = (e: TouchEvent) => {
      start.current = window.scrollY <= 0 ? e.touches[0].clientY : null;
    };
    const move = (e: TouchEvent) => {
      if (start.current === null) return;
      dist = Math.max(0, Math.min(120, (e.touches[0].clientY - start.current) * 0.5));
      setPull(dist);
    };
    const up = () => {
      if (start.current !== null && dist >= 70) location.reload();
      start.current = null;
      dist = 0;
      setPull(0);
    };
    window.addEventListener("touchstart", down, { passive: true });
    window.addEventListener("touchmove", move, { passive: true });
    window.addEventListener("touchend", up);
    return () => {
      window.removeEventListener("touchstart", down);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", up);
    };
  }, [disabled]);
  if (!pull) return null;
  return (
    <div className="ptr" style={{ height: pull }} aria-hidden="true">
      <span style={{ transform: `rotate(${pull * 3}deg)`, opacity: Math.min(1, pull / 70) }}>
        <Icon n="radar" size={20} />
      </span>
      <small>{pull >= 70 ? "Pusť pro obnovení" : "Táhni dolů"}</small>
    </div>
  );
}

const TOP_SHOWN = 12;

// historie zadavatele: co za posledních 5 let podepsal, IT a související s touto zakázkou nahoře
// úvodní obrazovka: co je nové, co hoří a co doporučuje AI
function TodayTab(props: {
  morning: ScoredTender[];
  since: string | null;
  statuses: Record<string, Status>;
  marked: Record<string, ScoredTender>;
  kept: Kept;
  changes: Record<string, Change[]>;
  buyers: Buyers;
  setStatus: (t: ScoredTender, s: Status) => void;
  openDetail: (t: ScoredTender) => void;
  goSearch: () => void;
  goBoard: () => void;
}) {
  const { since, statuses, marked, kept, changes, buyers, setStatus, openDetail, goSearch, goBoard } = props;
  const [results, setResults] = useState<ScoredTender[]>([]);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    setResults(loadResults());
    setFresh(new Set(load<string[]>("zr-fresh", [])));
  }, []);

  const week = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
  const morning = props.morning.filter(t => !statuses[t.id] && isOpen(t)).map(t => current(t));
  const combined = [...new Map([...results.map(t=>current(t)),...morning].map(t=>[t.id,t])).values()].filter(t=>!statuses[t.id] && isOpen(t));
  const newOnes = combined.filter(t => isNewSince(t, since, fresh) || (t.watchAt && (!since || t.watchAt > since)));
  const dns = combined.filter(t=>t.source === "DNS").sort(CMP.score);
  const candidates = combined.filter(t=>t.source !== "DNS" && (t.score >= 70 || morning.some(x=>x.id===t.id))).sort(CMP.score);
  const tips = candidates.slice(0,3);
  const remaining = morning.filter(t=>t.source!=="DNS" && !tips.some(x=>x.id===t.id));
  const deadlines = Object.values(marked).map(t => current(t))
    .filter((t) => ["maybe", "bid"].includes(statuses[t.id]) && isOpen(t) && t.deadline && t.deadline <= week)
    .sort(CMP.deadline);
  const changed = Object.values(marked).filter((t) => changes[t.id]?.length && ACTIVE.includes(statuses[t.id]));
  const fromBuyers = buyers.tenders.filter((t) => !statuses[t.id]).slice(0, 5);
  const lastSearch = results.length ? null : "Ještě jsi nehledal.";

  // co dnes udělat: lhůty a dotazy na zadavatele do týdne, změny u rozpracovaných – seřazeno podle data
  type Todo = { t: ScoredTender; what: string; date: string | null; cls: string };
  const todo: Todo[] = [
    ...deadlines.flatMap(t => future(t).filter(d => d.date <= week).map(d => ({ t, what: "Lhůta pro nabídku " + [d.lot,clockText(d.time)].filter(Boolean).join(" · "), date: d.date, cls: "urgent" }))),
    ...Object.values(marked)
      .filter((t) => ["maybe", "bid"].includes(statuses[t.id]))
      .map((t) => ({ t, q: questionsDeadline(t.deadline, kept.analysis[t.id]?.questionsDeadline) }))
      .filter(({ q }) => q && q.date >= today() && q.date <= week)
      .map(({ t, q }) => ({ t, what: q!.estimated ? "Dotazy na zadavatele (odhad)" : "Dotazy na zadavatele", date: q!.date, cls: "soon" })),
    ...changed.map((t) => ({
      t,
      what: `Změna: ${[...new Set(changes[t.id].map((c) => CHANGE_LABEL[c.field].toLowerCase()))].join(", ")}`,
      date: null,
      cls: "changed",
    })),
  ].sort((a, b) => (a.date ?? "0").localeCompare(b.date ?? "0"));

  const dueCount = todo.filter(x=>x.cls === "urgent").length;
  const chips: { v: number; l: string; go?: () => void }[] = [
    { v: newOnes.length, l: "nových od minula", go: goSearch },
    { v: dueCount, l: dueCount === 1 ? "lhůta do týdne" : "lhůt do týdne", go: goBoard },
    { v: changed.length, l: "změn u sledovaných", go: goBoard },
    { v: fromBuyers.length, l: "od sledovaných zadavatelů" },
  ];

  return (
    <>
      <div className="today-chips">
        {chips.map((x) => (
          <button key={x.l} className={x.v ? "has" : "zero"} onClick={x.go} disabled={!x.go}>
            <b>{x.v}</b> {x.l}
          </button>
        ))}
      </div>

      <section className="todo">
        <h2>
          <Icon n="clock" size={16} /> Co dnes udělat
        </h2>
        {todo.length ? (
          <div className="card mine">
            {todo.map((x, i) => (
              <button key={i} className={`mine-row todo-row ${x.cls}`} onClick={() => openDetail(x.t)}>
                <span>
                  <small className="todo-what">{x.what}</small>
                  {x.t.title}
                </span>
                {x.date ? <Deadline d={x.date} short /> : <span className="tag changed">změna</span>}
              </button>
            ))}
          </div>
        ) : (
          <div className="card calm">
            <b>Klid</b>
            <span>Tento týden nehoří žádná lhůta, dotaz na zadavatele ani změna u rozpracovaných zakázek.</span>
          </div>
        )}
      </section>

      <div className="today-grid">
        <div className="today-main">
          <h2>
            <Icon n="sparkle" size={16} /> Nejlepší tipy
          </h2>
          {tips.length ? (
            <div className="list">
              {tips.map((t) => (
                <div key={t.id} className="decision-item">
                <TenderCard
                  key={t.id}
                  t={t}
                  fresh={fresh.has(t.id)}
                  status={statuses[t.id] ?? "new"}
                  setStatus={setStatus}
                  openDetail={openDetail}
                />
                <DecisionNotes t={t} assessment={kept.assess?.[t.id]} fromWatch={morning.some(x=>x.id===t.id)} open={openDetail} />
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">
              <span className="empty-ic">
                <Icon n="radar" size={28} />
              </span>
              <b>{lastSearch ?? "Žádný nový tip nad 70 bodů"}</b>
              <span>V záložce Zakázky klikni na Hledat – AI vybere, co sedí na tvou nabídku.</span>
            </div>
          )}
          {remaining.length > 0 && <details className="tip-group" open><summary>Další tipy z hlídání ({remaining.length})</summary>
            {remaining.map(t => <button key={t.id} className="mine-row" onClick={()=>openDetail(t)}><span>{t.title}</span><b>{t.score}</b></button>)}</details>}
          {dns.length > 0 && <details className="tip-group"><summary>Registrace do DNS ({dns.length})</summary>
            {dns.map(t => <button key={t.id} className="mine-row" onClick={()=>openDetail(t)}><span>{t.title}</span><small>{t.deadline ?? "Ověřit"}</small></button>)}</details>}
          <button className="primary big" onClick={goSearch}>
            <Icon n="search" size={18} />
            {results.length ? `Všechny vhodné zakázky (${results.length})` : "Najít zakázky"}
          </button>
        </div>
        <div className="today-side">
          <ReviewList samples={kept.samples} statuses={statuses} open={openDetail} setStatus={setStatus}/>
          <RecentContracts />
          {fromBuyers.length > 0 && (
            <>
              <h2>
                <Icon n="eye" size={16} /> Od sledovaných zadavatelů
              </h2>
              <div className="card mine">
                {fromBuyers.map((t) => (
                  <button key={t.id} className="mine-row" onClick={() => openDetail(t)}>
                    <span>
                      {t.title}
                      <small className="hint"> · {t.buyer}</small>
                    </span>
                    <Deadline d={t.deadline} short />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
function BuyerSection(props: {
  t: ScoredTender;
  profile: string;
  keywords: string;
  ai: Ai;
  saved: BuyerAi | null;
  keep: Keep;
  openCompetitor: (name: string) => void;
}) {
  const { t, profile, keywords, ai, saved, keep, openCompetitor } = props;
  const [hist, setHist] = useState<BuyerHistory | null>(null);
  const [busy, setBusy] = useState<"list" | "ai" | null>(null);
  const [error, setError] = useState("");
  const [all, setAll] = useState(false);

  async function load(kind: "list" | "ai") {
    setBusy(kind);
    setError("");
    try {
      const body =
        kind === "list"
          ? { kind, tender: t, keywords }
          : { kind, tender: t, profile, model: ai.model, items: hist!.items.filter((c) => c.it || c.related > 0) };
      const res = await post("/api/buyer", body);
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? `Chyba ${res.status}`);
      if (kind === "list") setHist(d);
      else {
        ai.onCost(d.cost ?? 0);
        keep("history", t.id, d.data);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  // po AI zhodnocení jdou nahoru smlouvy, které AI označila, podle její relevance
  const notes = new Map((saved?.items ?? []).map((x) => [x.id, x]));
  const items = hist?.items ?? [];
  const top = items
    .filter((c) => c.it || c.related > 0 || notes.has(c.id))
    .sort((a, b) => (notes.get(b.id)?.relevance ?? -1) - (notes.get(a.id)?.relevance ?? -1));
  const rest = items.filter((c) => !top.includes(c));

  return (
    <>
      <h3 className="sec" id="d-history">
        Historie zadavatele
      </h3>
      {!hist ? (
        <div className="ai-cta">
          {busy === "list" ? (
            <>
              <div className="radar" aria-hidden="true" />
              <span>Hledám smlouvy a zakázky zadavatele, asi 10–30 vteřin…</span>
            </>
          ) : (
            <>
              <span>
                Co všechno <b>{t.buyer}</b> za posledních 5 let podepsal a s kým. Nahoře IT a to, co souvisí s touto
                zakázkou. Zdarma.
              </span>
              <button onClick={() => load("list")}>
                Zobrazit historii
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="history">
          <p className="note">
            {hist.buyer.ico ? (
              <>
                {hist.buyer.name}, IČO{" "}
                <a href={`https://www.hlidacstatu.cz/subjekt/${hist.buyer.ico}`} target="_blank" rel="noreferrer">
                  {hist.buyer.ico}
                </a>
                {". "}
              </>
            ) : (
              <>IČO zadavatele se nepodařilo dohledat, hledám podle přesného názvu. </>
            )}
            {hist.full
              ? `Všechny smlouvy z Registru smluv za ${hist.years} let (Hlídač státu) a zakázky z ISVZ.`
              : hist.warnings.some((w) => w.includes("Hlídač"))
              ? "Jen IT smlouvy, které sbíráme sami (24 měsíců), a zakázky z ISVZ – celou historii za 5 let doplní Hlídač státu, až zase odpoví."
              : "Jen IT smlouvy, které sbíráme sami (24 měsíců), a zakázky z ISVZ. Celou historii za 5 let ukáže Hlídač státu – stačí přidat HLIDAC_TOKEN ve Vercelu."}
          </p>
          {hist.warnings.map((w) => (
            <div key={w} className="warn">
              {w}
            </div>
          ))}

          {top.length > 0 &&
            (saved ? (
              <div className="hist-ai">
                <b>
                  <Icon n="sparkle" size={14} /> AI zhodnocení
                </b>
                <p>{saved.summary}</p>
                <p>
                  <span className="hint">Současný dodavatel:</span> {saved.incumbent}
                </p>
                <p>
                  <span className="hint">Ceny:</span> {saved.prices}
                </p>
              </div>
            ) : (
              <div className="ai-cta">
                {busy === "ai" ? (
                  <>
                    <div className="radar" aria-hidden="true" />
                    <span>AI čte smlouvy zadavatele…</span>
                  </>
                ) : (
                  <>
                    <span>AI určí současného dodavatele, cenovou hladinu a ke každé související smlouvě napíše proč.</span>
                    <button onClick={() => load("ai")} disabled={ai.noAi || busy !== null}>
                      AI zhodnocení
                    </button>
                  </>
                )}
              </div>
            ))}
          {error && <div className="warn">{error}</div>}

          <h4>
            IT a související <span className="count">{top.length}</span>
          </h4>
          {top.length ? (
            (all ? top : top.slice(0, TOP_SHOWN)).map((c) => (
              <ContractRow key={c.id} c={c} note={notes.get(c.id)?.note} openCompetitor={openCompetitor} />
            ))
          ) : (
            <p className="note">Zadavatel za tu dobu nic z IT nepodepsal (nebo to v datech není).</p>
          )}
          {!all && top.length > TOP_SHOWN && (
            <button className="link" onClick={() => setAll(true)}>
              Zobrazit všech {top.length}
            </button>
          )}
          {rest.length > 0 && (
            <details>
              <summary>Ostatní smlouvy ({rest.length})</summary>
              {rest.map((c) => (
                <ContractRow key={c.id} c={c} openCompetitor={openCompetitor} />
              ))}
            </details>
          )}
        </div>
      )}
      {!hist && error && <div className="warn">{error}</div>}
    </>
  );
}

function ContractRow({ c, note, openCompetitor }: { c: Contract; note?: string; openCompetitor: (name: string) => void }) {
  return (
    <div className="hist-row">
      <div className="hist-main">
        <a href={c.url} target="_blank" rel="noreferrer">
          {c.title}
        </a>
        <div className="hist-meta">
          {c.suppliers[0] && (
            <button className="link name" onClick={() => openCompetitor(c.suppliers[0])} title="Profil dodavatele">
              {c.suppliers[0]}
            </button>
          )}
          {c.date && <span>{new Date(c.date).toLocaleDateString("cs-CZ")}</span>}
          <span>{c.source}</span>
          {c.offers ? <span>{c.offers} nabídek</span> : null}
        </div>
        {note && (
          <p className="hist-note">
            <Icon n="sparkle" size={12} /> {note}
          </p>
        )}
      </div>
      <div className="hist-side">
        <b>{c.value ? money(c.value) : "–"}</b>
        <span className="tags">
          {c.related > 0 && <span className="tag accent">souvisí</span>}
          {c.it && <span className="tag">IT</span>}
        </span>
      </div>
    </div>
  );
}

function AnalysisList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <ul>
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </>
  );
}

const COLUMNS: { s: Status | "top"; label: string }[] = [
  { s: "top", label: "Nové tipy" },
  { s: "maybe", label: "Zvažuji" },
  { s: "bid", label: "Připravuji" },
  { s: "sent", label: "Podáno" },
  { s: "won", label: "Vyhráno" },
  { s: "lost", label: "Nevyšlo" },
];

function BoardTab(props: {
  statuses: Record<string, Status>;
  marked: Record<string, ScoredTender>;
  changes: Record<string, Change[]>;
  setStatus: (t: ScoredTender, s: Status) => void;
  openDetail: (t: ScoredTender) => void;
}) {
  const { statuses, marked, changes, setStatus, openDetail } = props;
  const [results, setResults] = useState<ScoredTender[]>([]);
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => setResults(loadResults()), []);

  const all = new Map([...results, ...Object.values(marked)].map((t) => [t.id, t]));
  const items = (s: Status | "top") =>
    s === "top"
      ? results.filter((t) => !statuses[t.id] && t.score >= 60 && (!t.deadline || t.deadline >= today())).slice(0, 8)
      : [...all.values()].filter((t) => statuses[t.id] === s).sort(CMP.deadline);
  const move = (id: string, s: Status | "top") => {
    const t = all.get(id);
    if (t) setStatus(t, s === "top" ? "new" : s);
  };

  return (
    <>
      <Report results={results} statuses={statuses} all={all} openDetail={openDetail} />
      <h2 className="no-print">Nástěnka</h2>
      <div className="board no-print">
        {COLUMNS.map((c) => {
          const list = items(c.s);
          return (
            <section
              key={c.s}
              className={`col col-${c.s} ${over === c.s ? "over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(c.s);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                move(e.dataTransfer.getData("text/plain"), c.s);
              }}
            >
              <header>
                <b>
                  <i className="dot" aria-hidden="true" />
                  {c.label}
                </b>
                <span className="count">{list.length}</span>
              </header>
              {list.map((t) => (
                <div
                  key={t.id}
                  className="bcard"
                  draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                >
                  {changes[t.id]?.length ? (
                    <span className="tag changed">
                      změna: {[...new Set(changes[t.id].map((c) => CHANGE_LABEL[c.field].toLowerCase()))].join(", ")}
                    </span>
                  ) : null}
                  <button className="title" onClick={() => openDetail(t)}>
                    {t.title || "(bez názvu)"}
                  </button>
                  <span className="bcard-buyer">{t.buyer}</span>
                  <NextLine t={t} status={c.s === "top" ? "new" : (c.s as Status)} />
                  <div className="bcard-foot">
                    <Deadline d={t.deadline} short />
                    <select
                      aria-label="Přesunout do"
                      value={c.s}
                      onChange={(e) => move(t.id, e.target.value as Status | "top")}
                    >
                      {COLUMNS.map((o) => (
                        <option key={o.s} value={o.s}>
                          {o.s !== "top" ? o.label : c.s === "top" ? "Přesunout do…" : "Vrátit mezi nové"}
                        </option>
                      ))}
                      <option value="no">Skrýt</option>
                    </select>
                  </div>
                </div>
              ))}
              {!list.length && (
                <p className="col-empty">{c.s === "top" ? "Spusť hledání v záložce Zakázky." : "Přetáhni sem kartu."}</p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

function Report(props: {
  results: ScoredTender[];
  statuses: Record<string, Status>;
  all: Map<string, ScoredTender>;
  openDetail: (t: ScoredTender) => void;
}) {
  const { results, statuses, all, openDetail } = props;
  const [copied, setCopied] = useState(false);
  const week = new Date(Date.now() - 7 * 86400_000).toISOString().slice(0, 10);
  const in14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
  const withStatus = (s: Status) => [...all.values()].filter((t) => statuses[t.id] === s);

  const fresh = results.filter((t) => t.score >= 50 && (t.published ?? "") >= week).length;
  const n = Object.fromEntries(FLOW.map((s) => [s, withStatus(s).length])) as Record<Status, number>;
  const pipeline = [...withStatus("bid"), ...withStatus("sent")]
    .filter((t) => t.value && (t.currency ?? "CZK") === "CZK")
    .reduce((a, t) => a + t.value!, 0);
  const decided = n.won + n.lost;
  const deadlines = [...withStatus("maybe"), ...withStatus("bid")]
    .filter((t) => t.deadline && t.deadline >= today() && t.deadline <= in14)
    .sort(CMP.deadline);

  const kpis: [string, string][] = [
    [String(fresh), "nových vhodných za 7 dní"],
    [String(n.maybe), "zvažuješ"],
    [String(n.bid), "připravuješ"],
    [String(n.sent), "podáno, čeká na výsledek"],
    [pipeline ? moneyShort(pipeline) : "–", "hodnota rozpracovaných"],
    [decided ? `${Math.round((n.won / decided) * 100)} %` : "–", `úspěšnost (${n.won} z ${decided})`],
  ];

  const copy = () => {
    const text = [
      `Zakázky radar – přehled ${new Date().toLocaleDateString("cs-CZ")}`,
      ...kpis.map(([v, l]) => `${l}: ${v}`),
      "",
      "Lhůty v příštích 14 dnech:",
      ...(deadlines.length
        ? deadlines.map((t) => `- ${new Date(t.deadline!).toLocaleDateString("cs-CZ")} ${t.title} (${t.buyer}), ${STATUS_LABEL[statuses[t.id]]}`)
        : ["- žádné"]),
    ].join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <section className="report">
      <div className="report-head">
        <h2>Přehled</h2>
        <div className="report-actions no-print">
          <button onClick={copy}>{copied ? "Zkopírováno" : "Kopírovat jako text"}</button>
          <button onClick={() => window.print()}>Tisk / PDF</button>
        </div>
      </div>
      <div className="kpis">
        {kpis.map(([v, l]) => (
          <div key={l} className="card kpi">
            <div className="kpi-v">{v}</div>
            <div className="kpi-l">{l}</div>
          </div>
        ))}
      </div>
      <div className="card mine">
        <div className="mine-head">
          <b>Lhůty v příštích 14 dnech</b>
        </div>
        {deadlines.length ? (
          deadlines.map((t) => (
            <button key={t.id} className="mine-row" onClick={() => openDetail(t)}>
              <span>{t.title}</span>
              <Deadline d={t.deadline} short />
            </button>
          ))
        ) : (
          <p className="note">Žádná zvažovaná ani připravovaná zakázka nekončí v příštích 14 dnech.</p>
        )}
      </div>
    </section>
  );
}

type Market = {
  count: number;
  isvz: { months: string[]; count: number } | null;
  smlouvy: { count: number } | null;
  offers: { avg: number; single: number; count: number } | null;
  period: { from: string | null; to: string | null; asOf: string };
  prices: { count: number; p25: number | null; median: number | null; p75: number | null; min: number | null; max: number | null };
  topWinners: { name: string; wins: number; total: number; avg?: number | null }[];
  awards: Award[];
};

function MarketTab(props: { form: Form; slovakia: boolean; openCompetitor: (name: string) => void }) {
  const { form, slovakia, openCompetitor } = props;
  const [days, setDays] = useState(730);
  const [useKeywords, setUseKeywords] = useState(true);
  const [region, setRegion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<Market | null>(null);

  async function run() {
    setLoading(true);
    setError("");
    try {
      const res = await post("/api/market", { cpv: form.cpv, keywords: useKeywords ? form.keywords : "", days, slovakia, region });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setData(d);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <p className="note lead">
        Kdo a za kolik vyhrál podobné zakázky: výsledky řízení z otevřených dat ISVZ (i malé zakázky, cena smlouvy, počet
        nabídek), z TED a smlouvy z Registru smluv (i bez soutěže). Ukáže reálné ceny a konkurenci.
      </p>
      <div className="row" style={{ marginTop: 8 }}>
        <div>
          <label>Období</label>
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[365, 730, 1095, 1825].map((d) => (
              <option key={d} value={d}>
                posledních {d / 365} {d === 365 ? "rok" : d < 1825 ? "roky" : "let"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Kraj</label>
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">Celá ČR</option>
            {REGIONS.filter((r) => !["celostátní", "Slovensko", "neznámý"].includes(r)).map((r) => (
              <option key={r} value={r}>
                {regionLabel(r)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Hledat</label>
          <select value={useKeywords ? "kw" : "cpv"} onChange={(e) => setUseKeywords(e.target.value === "kw")}>
            <option value="kw">CPV + klíčová slova (přesnější)</option>
            <option value="cpv">jen CPV (širší)</option>
          </select>
        </div>
      </div>
      <button className="primary" onClick={run} disabled={loading}>
        {loading ? "Načítám…" : "Spustit průzkum"}
      </button>
      {error && <div className="warn">{error}</div>}

      {data && (
        <>
          <div className="kpis">
            <div className="card kpi">
              <div className="kpi-v">{data.count}</div>
              <div className="kpi-l">zadaných zakázek</div>
            </div>
            <div className="card kpi">
              <div className="kpi-v">{data.prices.median ? money(data.prices.median) : "–"}</div>
              <div className="kpi-l">medián ceny ({data.prices.count} s cenou)</div>
            </div>
            <div className="card kpi">
              <div className="kpi-v">
                {data.prices.p25 ? `${money(data.prices.p25, "")}– ${money(data.prices.p75)}` : "–"}
              </div>
              <div className="kpi-l">typické rozpětí (25.–75. percentil)</div>
            </div>
            {data.offers && (
              <div className="card kpi">
                <div className="kpi-v">{data.offers.avg.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })}</div>
                <div className="kpi-l">
                  nabídek průměrně, v {Math.round(data.offers.single * 100)} % jen jedna
                </div>
              </div>
            )}
          </div>
          {data.isvz && data.isvz.months.length > 0 && (
            <p className="note">
              Vzorek {data.period.from ?? "?"} až {data.period.to ?? "?"} · přepočteno {data.period.asOf}. ISVZ: {data.isvz.count.toLocaleString("cs-CZ")} smluv z IT, softwaru a vzdělávání, {data.isvz.months[0]} až{" "}
              {data.isvz.months.at(-1)}
              {data.smlouvy ? `, Registr smluv: ${data.smlouvy.count.toLocaleString("cs-CZ")} smluv z IT` : ""}. Ceny jsou bez DPH.
            </p>
          )}

          <h2>Nejčastější vítězové</h2>
          <div className="card">
            <table>
              <thead>
                <tr>
                  <th>Firma</th>
                  <th>Výher</th>
                  <th>Průměr (Kč)</th>
                  <th>Objem (Kč)</th>
                </tr>
              </thead>
              <tbody>
                {data.topWinners.map((w) => (
                  <tr key={w.name}>
                    <td>
                      <button className="link name" onClick={() => openCompetitor(w.name)} title="Profil konkurenta">
                        {w.name}
                      </button>
                      <div className="bar" style={{ width: `${(w.wins / data.topWinners[0].wins) * 100}%` }} />
                    </td>
                    <td>{w.wins}</td>
                    <td>{w.avg ? Math.round(w.avg).toLocaleString("cs-CZ") : "–"}</td>
                    <td>{w.total ? Math.round(w.total).toLocaleString("cs-CZ") : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2>Zadané zakázky</h2>
          <div className="list">
            {data.awards.map((a) => (
              <div key={a.id} className="card">
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  <a href={a.url} target="_blank" rel="noreferrer">
                    {a.title}
                  </a>
                </h3>
                <div className="meta">
                  <span>{a.buyer}</span>
                  <span>{money(a.value, a.currency)}</span>
                  <span>{a.published ? new Date(a.published).toLocaleDateString("cs-CZ") : ""}</span>
                  {typeof a.offers === "number" && a.offers > 0 && (
                    <span>
                      {a.offers} {a.offers === 1 ? "nabídka" : a.offers < 5 ? "nabídky" : "nabídek"}
                    </span>
                  )}
                  {a.source && <span className="tag">{a.source}</span>}
                </div>
                <p className="reason">
                  Vyhrál:{" "}
                  {a.winners.length
                    ? a.winners.map((w, i) => (
                        <span key={w}>
                          {i > 0 && ", "}
                          <button className="link name" onClick={() => openCompetitor(w)}>
                            {w}
                          </button>
                        </span>
                      ))
                    : "neuvedeno"}
                </p>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

type CompetitorData = {
  name: string;
  count: number;
  total: number;
  topBuyers: { buyer: string; wins: number }[];
  byYear: { year: string; wins: number }[];
  awards: Award[];
};

function Competitor(props: { name: string; slovakia: boolean; watching: boolean; toggle: () => void; close: () => void }) {
  const { name, slovakia, watching, toggle, close } = props;
  const [data, setData] = useState<CompetitorData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    post("/api/competitor", { name, slovakia })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        setData(d);
      })
      .catch((e) => setError(e.message));
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [name]);

  const maxYear = Math.max(1, ...(data?.byYear ?? []).map((y) => y.wins));
  return (
    <div className="drawer-bg" onClick={close}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={name} onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <span className="tag">Profil konkurenta</span>
          <button className="icon" onClick={close} aria-label="Zavřít">
            ×
          </button>
        </div>
        <h2 className="drawer-title">{name}</h2>
        <button className={`ghost follow ${watching ? "on" : ""}`} onClick={toggle}>
          <Icon n={watching ? "check" : "eye"} size={14} />
          {watching ? "Sleduješ – dám vědět, když vyhraje" : "Sledovat konkurenta"}
        </button>
        <p className="drawer-buyer">
          Výhry a smlouvy: ISVZ a Registr smluv (české zakázky a smlouvy z IT) a TED (
          {slovakia ? "Česko a Slovensko" : "Česko"}, nad evropským limitem)
        </p>
        {error && <div className="warn">{error}</div>}
        {!data && !error && (
          <div className="ai-cta">
            <div className="radar" aria-hidden="true" />
            <span>Hledám výhry v TED…</span>
          </div>
        )}
        {data && (
          <>
            <dl className="facts">
              <div>
                <dt>Vyhraných zakázek</dt>
                <dd>{data.count}</dd>
              </div>
              <div>
                <dt>Objem (podíl, Kč)</dt>
                <dd>{data.total ? moneyShort(data.total) : "–"}</dd>
              </div>
              <div>
                <dt>Zadavatelů</dt>
                <dd>{new Set(data.awards.map((a) => a.buyer)).size}</dd>
              </div>
            </dl>
            {data.byYear.length > 0 && (
              <>
                <h3 className="sec">Výhry po letech</h3>
                <div className="years">
                  {data.byYear.map((y) => (
                    <div key={y.year} className="year">
                      <span className="year-bar" style={{ height: `${(y.wins / maxYear) * 100}%` }} title={`${y.wins}×`} />
                      <small>
                        {y.year}
                        <br />
                        {y.wins}×
                      </small>
                    </div>
                  ))}
                </div>
              </>
            )}
            {data.topBuyers.length > 0 && (
              <>
                <h3 className="sec">Pro koho nejčastěji</h3>
                {data.topBuyers.map((b) => (
                  <div key={b.buyer} className="mine-row">
                    <span>{b.buyer}</span>
                    <span className="note">{b.wins}×</span>
                  </div>
                ))}
              </>
            )}
            <h3 className="sec">Poslední výhry</h3>
            {data.awards.length ? (
              data.awards.slice(0, 20).map((a) => (
                <a key={a.id} className="mine-row" href={a.url} target="_blank" rel="noreferrer">
                  <span>{a.title}</span>
                  <span className="note">{a.value ? moneyShort(a.value) : a.published}</span>
                </a>
              ))
            ) : (
              <p className="note">Žádná výhra ani smlouva. Zakázky malého rozsahu se do registrů hlásí jen zčásti.</p>
            )}
          </>
        )}
      </aside>
    </div>
  );
}

type WatchSub = "profiles" | "buyers" | "competitors" | "contracts";
const WATCH_TABS: [WatchSub, string][] = [
  ["profiles", "Profily"],
  ["buyers", "Zadavatelé"],
  ["competitors", "Konkurenti"],
  ["contracts", "Smlouvy"],
];

function WatchTab(props: {
  form: Form;
  server: ServerState;
  setServer: (s: ServerState) => void;
  buyers: Buyers;
  toggleBuyer: (name: string) => void;
  competitors: { name: string; added: string }[];
  toggleCompetitor: (name: string) => void;
  openCompetitor: (name: string) => void;
}) {
  const { form, server, setServer, buyers, toggleBuyer, competitors, toggleCompetitor, openCompetitor } = props;
  const profiles = server.profiles ?? [];
  const [msg, setMsg] = useState("");
  const [sub, setSub] = useState<WatchSub>(() => {
    try {
      return (localStorage.getItem("zr-watch-tab") as WatchSub) || "profiles";
    } catch {
      return "profiles";
    }
  });
  const pickSub = (k: WatchSub) => {
    setSub(k);
    try {
      localStorage.setItem("zr-watch-tab", k);
    } catch {}
  };
  const [contractCount, setContractCount] = useState<number | null>(null);
  useEffect(() => {
    fetch("/api/contracts")
      .then((r) => r.json())
      .then((d) => setContractCount(d.watched?.length ?? 0))
      .catch(() => {});
  }, [sub]);
  const counts: Record<WatchSub, string> = {
    profiles: String(profiles.filter((p) => p.watch).length),
    buyers: String(buyers.buyers.length),
    competitors: String(competitors.length),
    contracts: contractCount === null ? "" : String(contractCount),
  };

  const store = async (next: WatchedProfile[]) => {
    setServer({ ...server, profiles: next });
    await post("/api/state", { profiles: next });
    setMsg("Uloženo.");
  };

  const addCurrent = () => {
    const p: WatchedProfile = { name: form.name, profile: form.profile, keywords: form.keywords, cpv: form.cpv, minScore: 75, watch: true };
    store([...profiles.filter((x) => x.name !== p.name), p]);
  };

  return (
    <>
      <p className="note lead">
        Každé ráno (cca 6–7 h) se stáhnou nové otevřené i připravované zakázky, AI je ohodnotí a pošle e-mail jen s těmi nad
        zvoleným skóre, které ti ještě nepřišly.
      </p>
      {(!server.cron || !server.email || !server.db) && (
        <div className="warn">
          {!server.db
            ? "Bez databáze je dostupné ruční vyhledávání bez placeného hodnocení. Pro hlídání připoj Redis."
            : "Ranní e-mail teď nechodí – co chybí, uvidíš v Nastavení → E-mailová upozornění."}
        </div>
      )}

      {server.db && (
        <>
          <nav className="settings-tabs watch-tabs" aria-label="Co hlídám">
            {WATCH_TABS.map(([k, label]) => (
              <button key={k} className={sub === k ? "on" : ""} onClick={() => pickSub(k)}>
                {label}
                <small>{counts[k]}</small>
              </button>
            ))}
          </nav>
          {sub === "profiles" && (
            <>
          <p className="note">Každé ráno projdu nové zakázky podle uložených profilů a pošlu jen ty nad zvoleným skóre.</p>
          <div className="list" style={{ marginTop: 12 }}>
            {profiles.map((p) => (
              <div key={p.name} className="card watch">
                <b>{p.name}</b>
                <span className="note">{p.keywords}</span>
                <select
                  value={p.minScore}
                  onChange={(e) => store(profiles.map((x) => (x.name === p.name ? { ...x, minScore: Number(e.target.value) } : x)))}
                >
                  {[50, 60, 70, 75, 80, 90].map((s) => (
                    <option key={s} value={s}>
                      skóre {s}+
                    </option>
                  ))}
                </select>
                <button onClick={() => store(profiles.map((x) => (x.name === p.name ? { ...x, watch: !x.watch } : x)))}>
                  {p.watch ? "Pozastavit" : "Zapnout"}
                </button>
                <button onClick={() => store(profiles.filter((x) => x.name !== p.name))}>Smazat</button>
              </div>
            ))}
          </div>
          <div className="watch-add">
            <button className="primary" onClick={addCurrent}>
              Hlídat aktuální profil „{form.name}“
            </button>
            {msg && <span className="note"> {msg}</span>}
          </div>
            </>
          )}
          {sub === "buyers" && (
            <>
          <p className="note">
            Upozorním na každou novou zakázku od nich, i když nesedí na klíčová slova. Přidáš je v detailu zakázky tlačítkem
            „Sledovat zadavatele“.
          </p>
          <div className="card">
            {buyers.buyers.length ? (
              buyers.buyers.map((b) => (
                <div key={b.name} className="check ok">
                  <Icon n="eye" size={16} />
                  <span>
                    {b.name}
                    {b.ico && <span className="hint"> · IČO {b.ico}</span>}
                    <span className="hint"> · {buyers.tenders.filter((t) => t.buyer === b.name).length} otevřených</span>
                  </span>
                  <button className="link state" onClick={() => toggleBuyer(b.name)}>
                    Přestat sledovat
                  </button>
                </div>
              ))
            ) : (
              <p className="note">Zatím nikoho nesleduješ.</p>
            )}
          </div>
            </>
          )}
          {sub === "competitors" && (
            <>
          <p className="note">
            Ráno dám vědět, když vyhrají zakázku nebo podepíšou smlouvu (TED, Registr smluv, ISVZ). Přidáš je v profilu
            konkurenta – klikni na jméno dodavatele v Průzkumu trhu nebo v historii zadavatele.
          </p>
          <div className="card">
            {competitors.length ? (
              competitors.map((c) => (
                <div key={c.name} className="check ok">
                  <Icon n="eye" size={16} />
                  <button className="link name" onClick={() => openCompetitor(c.name)}>
                    {c.name}
                  </button>
                  <button className="link state" onClick={() => toggleCompetitor(c.name)}>
                    Přestat sledovat
                  </button>
                </div>
              ))
            ) : (
              <p className="note">Zatím nikoho nesleduješ.</p>
            )}
          </div>
            </>
          )}
          {sub === "contracts" && (
            <>
          <ContractWatch />

            </>
          )}
        </>
      )}
    </>
  );
}

// Smlouvy sledovaných subjektů v Registru smluv (lib/contracts.ts)
type SignedContract = {
  id: string;
  ico: string;
  subject: string;
  role: "objednatel" | "dodavatel";
  counterpart: string;
  title: string;
  value: number | null;
  signed: string | null;
  url: string;
  areas: string[];
  found: string;
};
type WatchedSubject = { ico: string; name: string; filter: "all" | string[]; added: string };
type ContractsState = {
  db: boolean;
  hlidac: boolean;
  areas: string[];
  all: boolean;
  watched: WatchedSubject[];
  feed: SignedContract[];
  days?: number; // zvolené období (dny podle data podpisu)
  periods?: number[];
  source?: "hlidac" | "local"; // odkud smlouvy jsou
  updated?: string | null; // kdy se vlastní data naposled doplnila
};

function ContractRowSigned({ c }: { c: SignedContract }) {
  return (
    <a className="hist-row contract" href={c.url} target="_blank" rel="noreferrer">
      <div className="hist-main">
        <span className="hist-title">{c.title}</span>
        <div className="hist-meta">
          <b>{c.subject}</b>
          <span>
            {c.role === "objednatel" ? "objednal od" : "dodal pro"} {c.counterpart || "–"}
          </span>
          {c.signed && <span>podepsáno {new Date(c.signed).toLocaleDateString("cs-CZ")}</span>}
        </div>
      </div>
      <div className="hist-side">
        <b>{c.value ? money(c.value) : "–"}</b>
        <span className="tags">
          {c.areas.slice(0, 2).map((a) => (
            <span key={a} className="tag accent">
              {PRESET_SHORT[a] ?? a}
            </span>
          ))}
        </span>
      </div>
    </a>
  );
}

function ContractWatch() {
  const [st, setSt] = useState<ContractsState | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"add" | "check" | null>(null);
  const [msg, setMsg] = useState("");
  const [all, setAll] = useState(false);
  const reload = (check = false) =>
    fetch(`/api/contracts${check ? "?check=1" : ""}`)
      .then((r) => r.json())
      .then((d) => d.watched && setSt(d))
      .catch(() => {});
  useEffect(() => {
    reload();
  }, []);

  // krok 1: vyhledat (nic se neukládá), krok 2: u nalezeného kliknout Sledovat
  const [found, setFound] = useState<{ query: string; options: { ico: string; name: string; address: string; watched: boolean }[] }[] | null>(null);
  async function lookup() {
    setBusy("add");
    setMsg("");
    const res = await post("/api/contracts", { lookup: text });
    const d = await res.json();
    setBusy(null);
    if (!res.ok) return setMsg(d.error ?? "Nepodařilo se");
    setFound(d.found);
  }
  async function follow(list: { ico: string; name: string }[]) {
    const res = await post("/api/contracts", { subjects: list });
    const d = await res.json();
    if (!res.ok) return setMsg(d.error ?? "Nepodařilo se");
    const icos = new Set(list.map((x) => x.ico));
    setFound((cur) => cur?.map((f) => ({ ...f, options: f.options.map((o) => (icos.has(o.ico) ? { ...o, watched: true } : o)) })) ?? cur);
    setMsg(d.added.length ? `Sleduješ: ${d.added.map((w: WatchedSubject) => w.name).join(", ")}.` : "Už sleduješ.");
    reload();
  }
  async function setFilter(w: WatchedSubject, filter: WatchedSubject["filter"] | null) {
    const res = await post("/api/contracts", filter === null ? { ico: w.ico, name: w.name, remove: true } : { ico: w.ico, name: w.name, filter });
    if (res.ok) {
      if (filter === null) setMsg(`Už nesleduješ ${w.name}.`);
      return reload();
    }
    const d = await res.json().catch(() => ({}));
    setMsg(d.error ?? "Nepodařilo se uložit – zkus to znovu.");
  }
  async function setPeriod(days: number) {
    setBusy("check");
    setMsg("");
    const res = await post("/api/contracts", { days });
    if (!res.ok) setMsg((await res.json().catch(() => ({}))).error ?? "Období se nepodařilo změnit.");
    await reload();
    setBusy(null);
  }
  const periodLabel = (d: number) => (d < 365 ? `${d} dní` : d === 365 ? "1 rok" : `${d / 365} roky`);

  if (!st) return null;
  const feed = all ? st.feed : st.feed.slice(0, 15);
  return (
    <>
      <h2>Smlouvy sledovaných subjektů</h2>
      <p className="note">
        Každé ráno zkontroluju Registr smluv: nové uzavřené smlouvy zadaných subjektů (jako objednatel i dodavatel) ti
        přijdou e-mailem a na telefon. U každého vybereš, jestli chceš všechny smlouvy, nebo jen tvoje oblasti.
      </p>
      {st.watched.length > 0 && st.source !== "hlidac" && (
        <p className="note source-note">
          <b>Jen IT smlouvy.</b> Hlídač státu teď neodpovídá (vyčerpaný nebo chybějící přístup k API), takže smlouvy beru
          z vlastních dat Registru smluv: IT smlouvy nad 50 tis. Kč{st.updated ? `, doplněno ${when(st.updated)}` : ""}. S platným
          přístupem k Hlídači státu se ukážou všechny smlouvy subjektu.
        </p>
      )}
      <div className="card contract-watch">
        <label htmlFor="cw">1. Najdi subjekt – IČO nebo název (víc oddělíš čárkou)</label>
        <div className="add-item">
          <input
            id="cw"
            placeholder="např. 00253014, Nemocnice Pardubického kraje"
            value={text}
            onChange={(e) => (setText(e.target.value), setFound(null))}
            onKeyDown={(e) => e.key === "Enter" && text.trim() && lookup()}
          />
          <button className="primary" style={{ marginTop: 0 }} disabled={!text.trim() || busy !== null} onClick={lookup}>
            <Icon n="search" size={15} /> {busy === "add" ? "Hledám…" : "Vyhledat"}
          </button>
        </div>
        {found && (
          <div className="cw-found">
            <span className="hint">2. Vyber, co chceš sledovat (z ARES):</span>
            {found.map((f) => (
              <div key={f.query} className="cw-group">
                {found.length > 1 && <b className="cw-q">„{f.query}“</b>}
                {!f.options.length && <span className="hint">Nic jsem nenašel – zkus IČO nebo přesnější název.</span>}
                {f.options.map((o) => (
                  <div key={o.ico} className="cw-option">
                    <span>
                      <b>{o.name}</b>
                      <br />
                      <span className="hint">
                        IČO {o.ico}
                        {o.address ? `, ${o.address}` : ""}
                      </span>
                    </span>
                    {o.watched ? (
                      <span className="saved">
                        <Icon n="check" size={14} /> sleduješ
                      </span>
                    ) : (
                      <button onClick={() => follow([{ ico: o.ico, name: o.name }])}>
                        <Icon n="eye" size={14} /> Sledovat
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ))}
            <button className="link" onClick={() => (setFound(null), setText(""))}>
              Hotovo, zavřít výsledky
            </button>
          </div>
        )}
        {msg && <p className="note">{msg}</p>}

        {st.watched.map((w) => {
          const sel = w.filter === "all" ? [] : w.filter;
          const toggle = (a: string) => {
            const next = sel.includes(a) ? sel.filter((x) => x !== a) : [...sel, a];
            setFilter(w, next.length ? next : st.all ? "all" : st.areas);
          };
          return (
            <div key={w.ico || w.name} className="watched-subject">
              <div className="ws-head">
                <b>{w.name}</b>
                <span className="hint">{w.ico ? `IČO ${w.ico}` : "bez IČO – smlouvy nejdou dohledat; odeber a přidej znovu přes vyhledání"}</span>
                <button className="link state" onClick={() => setFilter(w, null)}>
                  Přestat sledovat
                </button>
              </div>
              <div className="chips">
                {st.all && (
                  <button className={w.filter === "all" ? "on" : ""} onClick={() => setFilter(w, "all")}>
                    Vše
                  </button>
                )}
                {st.areas.map((a) => (
                  <button key={a} className={sel.includes(a) ? "on" : ""} onClick={() => toggle(a)}>
                    {PRESET_SHORT[a] ?? a}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {st.watched.length > 0 && (
        <>
          <div className="report-head">
            <h4 className="sub-h">
              Nalezené smlouvy za{" "}
              <select className="period" value={st.days ?? 45} disabled={busy !== null} onChange={(e) => setPeriod(Number(e.target.value))} aria-label="Období">
                {(st.periods ?? [45]).map((d) => (
                  <option key={d} value={d}>
                    {periodLabel(d)}
                  </option>
                ))}
              </select>
            </h4>
            <button
              className="ghost"
              disabled={busy !== null}
              onClick={async () => {
                setBusy("check");
                await reload(true);
                setBusy(null);
              }}
            >
              {busy === "check" ? "Kontroluji…" : "Zkontrolovat teď"}
            </button>
          </div>
          {feed.length ? feed.map((c) => <ContractRowSigned key={`${c.ico}:${c.id}`} c={c} />) : <p className="note">Zatím žádné.</p>}
          {!all && st.feed.length > 15 && (
            <button className="link" onClick={() => setAll(true)}>
              Zobrazit všech {st.feed.length}
            </button>
          )}
        </>
      )}
    </>
  );
}

// Dnes: nové smlouvy sledovaných subjektů za týden
function RecentContracts() {
  const [feed, setFeed] = useState<SignedContract[]>([]);
  useEffect(() => {
    fetch("/api/contracts")
      .then((r) => r.json())
      .then((d) => d.feed && setFeed(d.feed))
      .catch(() => {});
  }, []);
  const week = new Date(Date.now() - 7 * 86400_000).toISOString();
  const recent = feed.filter((c) => c.found >= week).slice(0, 5);
  if (!recent.length) return null;
  return (
    <>
      <h2>
        <Icon n="eye" size={16} /> Nové smlouvy sledovaných
      </h2>
      <div className="card mine">
        {recent.map((c) => (
          <ContractRowSigned key={`${c.ico}:${c.id}`} c={c} />
        ))}
      </div>
    </>
  );
}

// Citlivé kroky (vypnutí 2FA, odhlášení zařízení, správa účtů) chtějí ověření do 10 minut od přihlášení.
// Když vypršelo, ukáže se okno na heslo (a kód) a požadavek se zopakuje.
const ReauthCtx = createContext<() => Promise<boolean>>(async () => false);
async function postSensitive(url: string, body: object, ask: () => Promise<boolean>) {
  let res = await post(url, body);
  let d = await res.json();
  if (res.status === 401 && d.reauth && (await ask())) {
    res = await post(url, body);
    d = await res.json();
  }
  return { ok: res.ok, d };
}

function ReauthDialog({ done }: { done: (ok: boolean) => void }) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="drawer-bg reauth-bg" onClick={() => done(false)}>
      <form
        className="card keys-help"
        role="dialog"
        aria-label="Ověření"
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const res = await post("/api/account", { action: "reauth", password, code });
          const d = await res.json();
          setBusy(false);
          if (res.ok) done(true);
          else setError(d.error ?? "Nepodařilo se");
        }}
      >
        <b>Ověř se pro tento krok</b>
        <p className="note">Kvůli bezpečnosti potřebujeme znovu tvoje heslo (a kód z aplikace, máš-li 2FA).</p>
        <input type="password" autoComplete="current-password" placeholder="Heslo" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        <input inputMode="numeric" autoComplete="one-time-code" placeholder="Kód z aplikace (máš-li 2FA)" value={code} onChange={(e) => setCode(e.target.value)} />
        {error && <div className="warn">{error}</div>}
        <div className="row-btns">
          <button className="primary" style={{ marginTop: 0 }} disabled={busy || !password}>
            Ověřit
          </button>
          <button type="button" className="ghost" onClick={() => done(false)}>
            Zrušit
          </button>
        </div>
      </form>
    </div>
  );
}

// Zabezpečení vlastního účtu: dvoufázové ověření (aplikace s kódy) a přihlášená zařízení
type Account = {
  twoFa: boolean;
  recoveryLeft: number;
  sessions: { sid: string; created: string; seen: string; device: string; current: boolean }[];
  events: { at: string; event: string; detail?: string; device?: string; ip?: string }[];
};
function SecurityPanel({ onEnabled, compact }: { onEnabled?: () => void; compact?: boolean } = {}) {
  const ask = useContext(ReauthCtx);
  const [acc, setAcc] = useState<Account | null>(null);
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState<string[] | null>(null);
  const [error, setError] = useState("");
  const reload = () =>
    fetch("/api/account")
      .then((r) => r.json())
      .then(setAcc)
      .catch(() => {});
  useEffect(() => {
    reload();
  }, []);

  async function call(action: string, extra: object = {}) {
    setError("");
    const { ok, d } = await postSensitive("/api/account", { action, ...extra }, ask);
    if (!ok) {
      setError(d.error ?? "Nepodařilo se");
      return null;
    }
    return d;
  }
  const qr = (uri: string) => {
    const q = qrcode(0, "M");
    q.addData(uri);
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  };
  const when = (iso: string) => new Date(iso).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      {!compact && <h3 className="sec">Zabezpečení</h3>}
      {error && <div className="warn">{error}</div>}

      {!compact && <h4 className="sub-h">Dvoufázové ověření</h4>}
      {recovery ? (
        <div className="card twofa">
          <b>Zapnuto. Ulož si záložní kódy</b>
          <p className="note">
            Když ztratíš telefon, přihlásíš se jedním z nich (každý platí jednou). Ukazují se jen teď – ulož je do
            správce hesel nebo vytiskni.
          </p>
          <pre className="codes">{recovery.join("\n")}</pre>
          <div className="row-btns">
            <button onClick={() => navigator.clipboard.writeText(recovery.join("\n"))}>Kopírovat</button>
            <button
              className="primary"
              onClick={() => {
                setRecovery(null);
                if (onEnabled) onEnabled();
                else reload();
              }}
            >
              Uloženo
            </button>
          </div>
        </div>
      ) : acc?.twoFa ? (
        <div className="twofa">
          <p className="note">
            <span className="saved">
              <Icon n="check" size={14} /> Zapnuto
            </span>{" "}
            · záložních kódů zbývá {acc.recoveryLeft}
          </p>
          <div className="add-item">
            <input inputMode="numeric" placeholder="Kód z aplikace" value={code} onChange={(e) => setCode(e.target.value)} />
            <button
              className="ghost"
              disabled={!code}
              onClick={async () => {
                if (await call("2fa-disable", { code })) {
                  setCode("");
                  reload();
                }
              }}
            >
              Vypnout
            </button>
          </div>
        </div>
      ) : setup ? (
        <div className="card twofa">
          <b>1. Naskenuj kód v ověřovací aplikaci</b>
          <p className="note">Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden…</p>
          <div className="qr" dangerouslySetInnerHTML={{ __html: qr(setup.uri) }} />
          <p className="note">
            Na telefonu můžeš ťuknout: <a href={setup.uri}>otevřít v aplikaci</a>. Nebo opiš klíč:{" "}
            <code className="secret">{setup.secret.replace(/(.{4})/g, "$1 ").trim()}</code>
          </p>
          <b>2. Zadej šestimístný kód z aplikace</b>
          <div className="add-item">
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="123 456"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button
              className="primary"
              style={{ marginTop: 0 }}
              disabled={!code}
              onClick={async () => {
                const d = await call("2fa-confirm", { code });
                if (d) {
                  setRecovery(d.recovery);
                  setSetup(null);
                  setCode("");
                }
              }}
            >
              Zapnout
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="note">Při přihlášení bude kromě hesla potřeba i kód z aplikace v telefonu.</p>
          <button
            onClick={async () => {
              const d = await call("2fa-begin");
              if (d) setSetup(d);
            }}
          >
            <Icon n="shield" size={16} /> Zapnout dvoufázové ověření
          </button>
        </>
      )}

      {!compact && (
        <>
      <h4 className="sub-h">Přihlášená zařízení</h4>
      {acc?.sessions.map((x) => (
        <div key={x.sid} className="check ok">
          <span>
            {x.device}
            {x.current && <b className="saved"> · toto zařízení</b>}
            <br />
            <span className="hint">
              přihlášeno {when(x.created)}, naposledy {when(x.seen)}
            </span>
          </span>
          {!x.current && (
            <button
              className="link state"
              onClick={async () => {
                if (await call("revoke", { sid: x.sid })) reload();
              }}
            >
              Odhlásit
            </button>
          )}
        </div>
      ))}
      {(acc?.sessions.length ?? 0) > 1 && (
        <button
          className="ghost"
          onClick={async () => {
            if (await call("revoke-others")) reload();
          }}
        >
          Odhlásit všechna ostatní zařízení
        </button>
      )}

      <h4 className="sub-h">Poslední události</h4>
      <EventList events={acc?.events ?? []} />
        </>
      )}
    </>
  );
}

// historie přihlášení a změn zabezpečení
function EventList({ events, who }: { events: { at: string; user?: string; event: string; detail?: string; device?: string; ip?: string }[]; who?: boolean }) {
  if (!events.length) return <p className="note">Zatím nic.</p>;
  return (
    <ul className="events">
      {events.map((e, i) => (
        <li key={i} className={/chybn|zamč/.test(e.event) ? "bad" : ""}>
          <span className="hint">
            {new Date(e.at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}
          </span>{" "}
          {who && e.user ? <b>{e.user}: </b> : null}
          {e.event}
          {e.detail ? ` (${e.detail})` : ""}
          {e.device || e.ip ? <span className="hint"> · {[e.device, e.ip].filter(Boolean).join(", ")}</span> : null}
        </li>
      ))}
    </ul>
  );
}

// Správa účtů (jen vlastník): které oblasti smí ostatní hledat a jestli smí upravovat klíčová slova
// ---------- stav stažených dat a e-mailů ----------
type DataSet = { id: string; name: string; what: string; count: string; updated: string | null; where: string; next: string | null; done?: number; pending?: string; late?: boolean };
type MailRun = { at: string; extra?: boolean; batch?: import("@/lib/batches").Snapshot; accepted?: boolean; duplicateIds?: number; lagMinutes?: number | null; log: string[]; sent?: { title: string; score: number; profile: string }[]; partial?: string[] };
// jeden ranní běh: co se stalo, které zakázky šly do e-mailu a které zdroje byly neúplné
function MailRunView({ run }: { run: MailRun }) {
  return (
    <>
      {run.batch && <p className="hint run-stamp">{run.extra ? "Doplnění" : "Ráno"} · {run.batch.id} · profily {when(run.batch.profiles)} · RSS {when(run.batch.feed)}
        <br/>První načtení {when(run.batch.availableAt)} · sloučené duplicity {run.duplicateIds ?? 0}
        {run.lagMinutes != null ? " · Resend přijal zprávu za " + run.lagMinutes + " min od načtení" : " · bez potvrzení odeslání"}
      </p>}
      <ul className="mail-log">
        {run.log.map((l, i) => (
          <li key={i} className={/selhal|chyba/i.test(l) ? "err" : ""}>
            {l}
          </li>
        ))}
      </ul>
      {run.partial?.length ? (
        <p className="warn-text" style={{ margin: "6px 0 0" }}>
          Neúplné zdroje: {run.partial.join(" · ")}. Co ráno chybělo, doplní další běh nebo noční sběr profilů.
        </p>
      ) : null}
      {run.sent?.length ? (
        <ul className="mail-sent">
          {run.sent.map((s, i) => (
            <li key={i}>
              <b>{s.score}</b> {s.title} <span className="hint">({s.profile})</span>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
type DataStatusRes = {
  datasets: DataSet[];
  batch?: import("@/lib/batches").Snapshot;
  running: { name: string; started: string; url: string }[];
  mail: { to: string | null; from: string; testSender: boolean; ready: boolean; cron: boolean; last: MailRun | null; history?: MailRun[] };
  refresh: { ready: boolean; request: { id: string } | null; done: { id: string; at: string } | null } | null;
};
const when = (iso: string | null) => {
  if (!iso) return "–";
  const d = new Date(iso);
  const h = (Date.now() - d.getTime()) / 3600_000;
  if (h >= 0 && h < 1) return `před ${Math.max(1, Math.round(h * 60))} min`;
  if (h >= 0 && h < 24) return `před ${Math.round(h)} h`;
  return d.toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
};
const until = (iso: string) => {
  const h = (Date.parse(iso) - Date.now()) / 3600_000;
  if (h < 0) return "už by měl proběhnout";
  if (h < 1) return `za ${Math.max(1, Math.round(h * 60))} min`;
  if (h < 36) return `za ${Math.round(h)} h`;
  return new Date(iso).toLocaleDateString("cs-CZ");
};

function DataStatus({ part }: { part: "data" | "mail" }) {
  const [d, setD] = useState<DataStatusRes | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () =>
    fetch("/api/datastatus")
      .then((r) => r.json())
      .then((x) => x.datasets && setD(x))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  // když se právě něco stahuje, obnovovat každých 30 s
  useEffect(() => {
    if (!d?.running.length) return;
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, [d?.running.length]);
  async function test() {
    setBusy(true);
    const res = await post("/api/datastatus", {});
    const x = await res.json().catch(() => ({}));
    setBusy(false);
    setMsg(res.ok ? `Odesláno na ${x.to}. Když nedorazí do pár minut, mrkni do spamu.` : (x.error ?? "Nepodařilo se"));
  }
  if (!d) return null;
  const m = d.mail;
  if (part === "data")
    return d.refresh ? (
      <>
        <h3 className="sec">Stažená data</h3>
        <p className="note">Co je stažené, co se právě stahuje a kdy příště, vidíš na obrazovce Dnes.</p>
        <RefreshAll r={d.refresh} running={d.running.length} reload={load} />
      </>
    ) : null;
  return (
    <>
      <h3 className="sec">E-mailová upozornění</h3>
      <div className="data-list">
        <div className="data-row">
          <div className="data-head">
            <b>Chodí na</b>
          </div>
          <span>{m.to ?? "žádná adresa – doplň ji ve Vercelu za dvojtečku: OWNER_JMENO=otisk:e-mail"}</span>
          <span className="hint">
            Odesílatel {m.from}, každé ráno kolem 6:00 (v létě 7:00), jen když je něco nového. Po sběru může přijít doplnění. V pondělí navíc týdenní přehled.
          </span>
          {m.testSender && (
            <span className="hint">
              Posílá se přes zkušební adresu Resendu – ta doručí jen na e-mail, se kterým je založený účet v Resendu. Pro další
              účty (Michal) je potřeba ověřit vlastní doménu a nastavit ALERT_FROM.
            </span>
          )}
          {!m.ready && <span className="warn-text">E-maily nejsou zapnuté (chybí RESEND_API_KEY nebo adresa).</span>}
          {m.ready && !m.cron && <span className="warn-text">Chybí CRON_SECRET ve Vercelu – ranní běh se nespustí.</span>}
        </div>
        <div className="data-row">
          <div className="data-head">
            <b>Poslední kontrola upozornění</b>
            <span className="hint">{m.last ? when(m.last.at) : "zatím žádný záznam"}</span>
          </div>
          {m.last && <MailRunView run={m.last} />}
          {m.history?.length ? (
            <details className="mail-hist">
              <summary>Předchozí běhy za 14 dní ({m.history.length}) – proč zakázka přišla nebo nepřišla</summary>
              {m.history.map((r) => (
                <div key={r.at} className="run">
                  <b>{new Date(r.at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</b>
                  <MailRunView run={r} />
                </div>
              ))}
            </details>
          ) : null}
        </div>
      </div>
      <div className="row-btns">
        <button onClick={test} disabled={busy || !m.ready}>
          {busy ? "Posílám…" : "Poslat zkušební e-mail"}
        </button>
        {msg && <span className="note">{msg}</span>}
      </div>
    </>
  );
}

// stažené zdroje: co právě běží (s ukazatelem), kolik je staženo, co zbývá, kdy příště
function DataDetails({ d, grid }: { d: DataStatusRes; grid?: boolean }) {
  const macBusy = d.refresh?.request && d.refresh.request.id !== d.refresh.done?.id;
  return (
    <div className={grid ? "data-grid" : ""}>
        {(d.running.length > 0 || macBusy) && (
          <div className="data-running">
            {d.running.map((r) => (
              <div key={r.url}>
                <span className="live" aria-hidden="true" />
                <b>Právě se stahuje:</b> {r.name} <span className="hint">(běží {when(r.started).replace("před ", "")})</span>
                <div className="meter indeterminate">
                  <span />
                </div>
              </div>
            ))}
            {macBusy && (
              <div>
                <span className="live" aria-hidden="true" />
                <b>Mac:</b> celé stažení Vhodného uveřejnění a ISVZ čeká nebo běží (asi 2,5 h, Mac musí být zapnutý)
                <div className="meter indeterminate">
                  <span />
                </div>
              </div>
            )}
          </div>
        )}
        <div className="data-list">
          {d.datasets.map((x) => (
            <div key={x.id} className={`data-row ${x.late ? "late" : ""}`}>
              <div className="data-head">
                <b>{x.name}</b>
                <span className="hint">aktualizováno {when(x.updated)}</span>
              </div>
              <span>{x.count}</span>
              {x.done !== undefined && x.done < 1 && (
                <div className="meter" title={`${Math.round(x.done * 100)} %`}>
                  <span style={{ width: `${Math.round(x.done * 100)}%` }} />
                </div>
              )}
              {x.pending && <span className="hint">⏳ {x.pending}</span>}
              <span className="hint">
                {x.where}
                {x.next ? `, příště ${until(x.next)}` : ""}
              </span>
              {x.late && (
                <span className="warn-text">
                  {x.id === "vhodne" || x.id === "isvz" ? "Dlouho se nedoplnilo – je Mac zapnutý a připojený?" : "Poslední noční běh se asi nepovedl."}
                </span>
              )}
            </div>
          ))}
        </div>
    </div>
  );
}

// krátký přehled stavu dat na obrazovce Dnes
const SHORT_NAME: Record<string, string> = { profily: "Profily", vhodne: "Vhodné uveřejnění", isvz: "ISVZ", dns: "DNS", smlouvy: "Registr smluv" };
function DataStrip({ open }: { open: () => void }) {
  const [d, setD] = useState<DataStatusRes | null>(null);
  const load = () =>
    fetch("/api/datastatus")
      .then((r) => r.json())
      .then((x) => x.datasets && setD(x))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);
  const busy = Boolean(d && (d.running.length || (d.refresh?.request && d.refresh.request.id !== d.refresh.done?.id)));
  useEffect(() => {
    if (!busy) return;
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [busy]);
  const [show, setShow] = useState(false);
  if (!d) return null;
  // Nahoře jen jeden řádek: v pořádku / právě se stahuje / pozor, data jsou stará. Celý přehled až po ťuknutí.
  const stale = d.datasets.filter((x) => x.late);
  const late = stale.length > 0;
  const newest = d.datasets.map((x) => x.updated).filter(Boolean).sort().pop() ?? null;
  const profily = d.datasets.find((x) => x.id === "profily");
  const text = late
    ? `Pozor, stará data: ${stale.map((x) => `${x.name} (${when(x.updated)})`).join(", ")}`
    : busy
      ? `Právě se stahují nová data${d.running.length ? ` – ${d.running.map((r) => r.name).join(", ")}` : ""}`
      : `Data jsou čerstvá${profily?.updated ? ` – profily zadavatelů ${when(profily.updated)}` : newest ? ` – poslední doplnění ${when(newest)}` : ""}`;
  return (
    <section className={`data-today ${late ? "late" : ""}`}>
      <button className="data-line" onClick={() => setShow((v) => !v)} aria-expanded={show}>
        <span className={`live ${busy ? "" : late ? "bad" : "idle"}`} aria-hidden="true" />
        <span className="data-line-text">{text}</span>
        <span className="data-line-more">{show ? "Sbalit" : "Stav dat"}</span>
      </button>
      {show && (
        <>
          {d.batch && <p className="hint run-stamp">Verze {d.batch.id} · začátek sběru {when(d.batch.startedAt)} · dokončení {when(d.batch.finishedAt)} · první načtení {when(d.batch.availableAt)}</p>}
          <DataDetails d={d} grid />
          <p className="data-line-foot">
            <button className="link" onClick={open}>
              Stáhnout všechno znovu
            </button>
          </p>
        </>
      )}
    </section>
  );
}

// „Stáhnout všechno znovu“ – jen správce, dvojí potvrzení a nové ověření heslem
function RefreshAll({ r, running, reload }: { r: NonNullable<DataStatusRes["refresh"]>; running: number; reload: () => void }) {
  const ask = useContext(ReauthCtx);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [agree, setAgree] = useState(false);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ name: string; ok: boolean; error?: string }[] | null>(null);
  const [error, setError] = useState("");
  const macWaiting = r.request && r.request.id !== r.done?.id;
  const reset = () => (setStep(0), setAgree(false), setWord(""), setError(""));
  async function go() {
    setBusy(true);
    setError("");
    const { ok, d } = await postSensitive("/api/refresh", { confirm: word.trim().toUpperCase() }, ask);
    setBusy(false);
    if (d.steps) setResult(d.steps);
    if (!ok) return setError(d.error ?? "Nepodařilo se spustit");
    reset();
    setTimeout(reload, 4000);
  }
  return (
    <div className="refresh-box">
      <div className="data-head">
        <b>Stáhnout všechno znovu</b>
        {r.request && <span className="hint">naposledy spuštěno {when(r.request.id)}</span>}
      </div>
      {macWaiting && (
        <span className="hint">
          ⏳ Mac ještě nevyřídil poslední požadavek – vezme si ho při dalším běhu (každé 3 h, Mac musí být zapnutý a připojený).
        </span>
      )}
      {r.done && !macWaiting && <span className="hint">✓ Mac poslední požadavek vyřídil {when(r.done.at)}.</span>}
      {result && (
        <ul className="mail-log">
          {result.map((x) => (
            <li key={x.name} className={x.ok ? "" : "err"}>
              {x.ok ? "✓" : "✕"} {x.name}
              {x.error ? ` – ${x.error}` : x.ok ? " – spuštěno" : ""}
            </li>
          ))}
        </ul>
      )}
      {!r.ready ? (
        <p className="note">
          Ještě nejde: appka potřebuje ve Vercelu proměnnou <b>GH_DISPATCH_TOKEN</b> (GitHub → Settings → Developer settings →
          Fine-grained tokens, jen repo zakazky-radar, Actions a Contents: Read and write). Token vkládáš jen do Vercelu, nikomu
          ho neposílej.
        </p>
      ) : step === 0 ? (
        <button className="danger-ghost" onClick={() => setStep(1)} disabled={running > 0}>
          {running > 0 ? "Právě se stahuje – počkej na dokončení" : "Stáhnout všechno znovu…"}
        </button>
      ) : step === 1 ? (
        <div className="refresh-confirm">
          <b>1/2 – Co se stane</b>
          <ul>
            <li>GitHub projde znovu všech ~10 000 profilů zadavatelů za 120 dní – trvá to až 5 hodin.</li>
            <li>GitHub obnoví Registr smluv za poslední 3 měsíce – do 2 hodin.</li>
            <li>Mac při dalším běhu (do 3 h) projde celé Vhodné uveřejnění za 35 dní a ISVZ za 3 měsíce – asi 2,5 hodiny.</li>
            <li>Appka mezitím jede dál se současnými daty, nic se nesmaže. Nová data se ukážou postupně, jak se nasadí.</li>
            <li>Jde to jednou za 6 hodin. TED, NEN a Hlídač státu se stahovat nemusí – čtou se naživo při hledání.</li>
          </ul>
          <label className="check-line">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> Rozumím, trvá to hodiny
          </label>
          <div className="row-btns">
            <button className="primary" style={{ marginTop: 0 }} disabled={!agree} onClick={() => setStep(2)}>
              Pokračovat
            </button>
            <button className="ghost" onClick={reset}>
              Zrušit
            </button>
          </div>
        </div>
      ) : (
        <div className="refresh-confirm">
          <b>2/2 – Potvrď</b>
          <label htmlFor="rf-word">
            Napiš <b>STÁHNOUT</b>. Pak se ještě ověříš heslem.
          </label>
          <input id="rf-word" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" placeholder="STÁHNOUT" />
          {error && <div className="warn">{error}</div>}
          <div className="row-btns">
            <button className="primary" style={{ marginTop: 0 }} disabled={busy || word.trim().toUpperCase() !== "STÁHNOUT"} onClick={go}>
              {busy ? "Spouštím…" : "Spustit celé stažení"}
            </button>
            <button className="ghost" onClick={reset}>
              Zrušit
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- obrázkové návody (jen správce) ----------
const stepMs = (text: string) => 4500 + text.length * 45;

function GuideList() {
  const [chapters, setChapters] = useState<GuideChapter[] | null>(null);
  const [open, setOpen] = useState<{ ci: number; all: boolean } | null>(null);
  useEffect(() => {
    fetch("/api/guide")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d?.chapters && setChapters(d.chapters))
      .catch(() => {});
  }, []);
  if (!chapters) return null;
  const total = chapters.reduce((a, c) => a + c.steps.reduce((b, st) => b + stepMs(st.text), 0), 0);
  return (
    <>
      <h3 className="sec">Návody k funkcím</h3>
      <p className="note">
        Krátká obrázková videa krok za krokem. Vidíš je jen ty jako správce. Doporučené pořadí je shora, celé to trvá asi{" "}
        {Math.round(total / 60000)} minut.
      </p>
      <button className="primary guide-all" onClick={() => setOpen({ ci: 0, all: true })}>
        <Icon n="play" size={15} /> Přehrát všechno
      </button>
      <div className="guide-grid">
        {chapters.map((c, i) => (
          <button key={c.id} className="guide-tile" onClick={() => setOpen({ ci: i, all: false })}>
            <span className="guide-ic">
              <Icon n={(c.icon in ICONS ? c.icon : "sparkle") as IconName} size={18} />
            </span>
            <span>
              <b>
                {i + 1}. {c.title}
              </b>
              <span className="hint">
                {c.intro} {c.steps.length} {c.steps.length === 1 ? "krok" : c.steps.length < 5 ? "kroky" : "kroků"}, asi{" "}
                {Math.max(1, Math.round(c.steps.reduce((a, st) => a + stepMs(st.text), 0) / 1000 / 10) * 10)} s
              </span>
            </span>
          </button>
        ))}
      </div>
      {open && <GuidePlayer chapters={chapters} start={open.ci} all={open.all} close={() => setOpen(null)} />}
    </>
  );
}

function GuidePlayer({ chapters, start, all, close }: { chapters: GuideChapter[]; start: number; all: boolean; close: () => void }) {
  const [ci, setCi] = useState(start);
  const [si, setSi] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [done, setDone] = useState(false);
  const [zoom, setZoom] = useState(false);
  const [run, setRun] = useState(0); // nové spuštění animace kroku
  const ch = chapters[ci];
  const step = ch.steps[si];

  useEffect(() => {
    setZoom(false);
    const id = setTimeout(() => setZoom(true), 350);
    // další obrázek načíst dopředu
    const nx = ch.steps[si + 1] ?? chapters[ci + 1]?.steps[0];
    if (nx) new Image().src = `/api/guide/${nx.img}.jpg`;
    return () => clearTimeout(id);
  }, [ci, si, run]);

  function go(c: number, st: number) {
    setDone(false);
    setCi(c);
    setSi(st);
    setRun((r) => r + 1);
  }
  function next() {
    if (si + 1 < ch.steps.length) return go(ci, si + 1);
    if (all && ci + 1 < chapters.length) return go(ci + 1, 0);
    setDone(true);
    setPlaying(false);
  }
  function prev() {
    if (si > 0) return go(ci, si - 1);
    if (ci > 0) return go(ci - 1, chapters[ci - 1].steps.length - 1);
    go(ci, 0);
  }
  // klávesy: šipky, mezerník, Esc (zachytit dřív, než zavřou Nastavení)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (!["Escape", "ArrowLeft", "ArrowRight", " "].includes(k)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (k === "Escape") close();
      else if (k === "ArrowRight") next();
      else if (k === "ArrowLeft") prev();
      else setPlaying((p) => !p);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  const b = step.box;
  // přiblížení na zvýrazněné místo (jako kamera ve videu)
  const scale = b ? Math.min(1.7, Math.max(1, 0.6 / Math.max(b[2] / 100, (b[3] / 100) * 0.8))) : 1;
  const ox = b ? b[0] + b[2] / 2 : 50;
  const oy = b ? b[1] + b[3] / 2 : 50;
  const ms = stepMs(step.text);

  return createPortal(
    <div className="guide-bg" onClick={(e) => (e.stopPropagation(), close())}>
      <div className="guide-player" role="dialog" aria-modal="true" aria-label={`Návod: ${ch.title}`} onClick={(e) => e.stopPropagation()}>
        <div className="guide-bars" aria-hidden="true">
          {ch.steps.map((_, i) => (
            <span key={i}>
              <i
                key={`${ci}-${i}-${run}`}
                className={i < si || (i === si && done) ? "full" : i === si ? "run" : ""}
                style={i === si && !done ? { animationDuration: `${ms}ms`, animationPlayState: playing ? "running" : "paused" } : undefined}
                onAnimationEnd={i === si ? next : undefined}
              />
            </span>
          ))}
        </div>
        <div className="guide-stage" onClick={() => setPlaying((p) => !p)}>
          <div
            key={`${ci}-${si}`}
            className="guide-cam"
            style={{ transformOrigin: `${ox}% ${oy}%`, transform: zoom ? `scale(${scale})` : "scale(1)" }}
          >
            <img src={`/api/guide/${step.img}.jpg`} alt={step.title} draggable={false} />
            {b && (
              <span
                className={`guide-spot ${zoom ? "on" : ""}`}
                style={{ left: `${b[0]}%`, top: `${b[1]}%`, width: `${b[2]}%`, height: `${b[3]}%` }}
              />
            )}
            {b && zoom && (
              <span className="guide-cursor" style={{ left: `${Math.min(b[0] + b[2] * 0.5, 96)}%`, top: `${Math.min(b[1] + Math.min(b[3] * 0.5, 6), 96)}%` }}>
                <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
                  <path d="M4 2l16 9-7 1.6L9.6 20z" fill="#fff" stroke="#111" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
              </span>
            )}
          </div>
          {!playing && !done && (
            <span className="guide-paused" aria-hidden="true">
              <Icon n="play" size={30} />
            </span>
          )}
          {done && (
            <div className="guide-end" onClick={(e) => e.stopPropagation()}>
              <b>Hotovo: {ch.title}</b>
              <div className="row-btns">
                <button onClick={() => (go(ci, 0), setPlaying(true))}>Znovu</button>
                {ci + 1 < chapters.length && (
                  <button className="primary" style={{ marginTop: 0 }} onClick={() => (go(ci + 1, 0), setPlaying(true))}>
                    Další: {chapters[ci + 1].title}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
        <div className="guide-cap">
          <span className="hint">
            {ci + 1}. {ch.title}, krok {si + 1} z {ch.steps.length}
          </span>
          <b>{step.title}</b>
          <p>{step.text}</p>
        </div>
        <div className="guide-ctl">
          <button className="icon" onClick={prev} aria-label="Předchozí krok">
            <Icon n="prev" size={16} />
          </button>
          <button className="icon play" onClick={() => (done ? (go(ci, 0), setPlaying(true)) : setPlaying((p) => !p))} aria-label={playing ? "Pozastavit" : "Přehrát"}>
            <Icon n={playing ? "pause" : "play"} size={18} />
          </button>
          <button className="icon" onClick={next} aria-label="Další krok">
            <Icon n="next" size={16} />
          </button>
          <select value={ci} onChange={(e) => go(Number(e.target.value), 0)} aria-label="Návod">
            {chapters.map((c, i) => (
              <option key={c.id} value={i}>
                {i + 1}. {c.title}
              </option>
            ))}
          </select>
          <button className="icon" onClick={close} aria-label="Zavřít">
            ×
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function AdminPanel() {
  const ask = useContext(ReauthCtx);
  const [list, setList] = useState<{ name: string; email: boolean; access: Access; twoFa: boolean; hashed: boolean }[] | null>(null);
  const [plain, setPlain] = useState<string[]>([]);
  const [events, setEvents] = useState<{ at: string; user: string; event: string; detail?: string; device?: string; ip?: string }[]>([]);
  const [authKey, setAuthKey] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  useEffect(() => {
    fetch("/api/admin")
      .then((r) => r.json())
      .then((d) => {
        if (!d.users) return setError(d.error ?? "Nepodařilo se načíst účty");
        setList(d.users);
        setPlain(d.plain ?? []);
        setEvents(d.events ?? []);
        setAuthKey(Boolean(d.authKey));
      })
      .catch(() => setError("Nepodařilo se načíst účty"));
  }, []);

  async function act(name: string, what: { reset2fa?: boolean; logoutAll?: boolean }, done: string) {
    const { ok, d } = await postSensitive("/api/admin", { name, ...what }, ask);
    if (!ok) return setError(d.error ?? "Nepodařilo se");
    setError("");
    if (what.reset2fa) setList((cur) => cur?.map((u) => (u.name === name ? { ...u, twoFa: false } : u)) ?? cur);
    setSaved(`${name}: ${done}`);
    setTimeout(() => setSaved(""), 2500);
  }

  async function change(name: string, access: Access) {
    setList((cur) => cur?.map((u) => (u.name === name ? { ...u, access } : u)) ?? cur);
    const { ok, d } = await postSensitive("/api/admin", { name, access }, ask);
    if (!ok) setError(d.error ?? "Uložení selhalo");
    else {
      setError("");
      setSaved(name);
      setTimeout(() => setSaved(""), 1500);
    }
  }

  return (
    <>
      <h3 className="sec">Správa účtů</h3>
      <p className="note">
        Co smí ostatní hledat. Platí hned (po obnovení stránky) a kontroluje se i na serveru. Účet přidáš ve Vercelu
        proměnnou USER_JMENO (hodnotu vyrobíš na /heslo).
      </p>
      {error && <div className="warn">{error}</div>}
      {plain.length > 0 && (
        <div className="warn">
          Hesla účtů {plain.join(", ")} jsou ve Vercelu v čitelné podobě. Vyrob jejich odtlačky na stránce{" "}
          <a href="/heslo" target="_blank" rel="noreferrer">
            /heslo
          </a>{" "}
          a vlož je do proměnných účtů ve Vercelu (OWNER_… / USER_…) místo hesel.
        </div>
      )}
      {!authKey && (
        <p className="note">
          Tip: přidej ve Vercelu proměnnou AUTH_KEY (dlouhý náhodný řetězec). Zašifruje klíče 2FA v databázi a podpis
          přihlášení nebude záviset na databázi.
        </p>
      )}
      {saved.includes(":") && <p className="note saved">{saved}</p>}
      {list?.length === 0 && <p className="note">Kromě tebe tu zatím nikdo není.</p>}
      {list?.map((u) => {
        const names = u.access.presets ?? PRESETS.map((p) => p.name);
        const toggle = (p: string) => {
          const next = names.includes(p) ? names.filter((n) => n !== p) : [...names, p];
          if (!next.length) return; // aspoň jedna oblast
          change(u.name, { ...u.access, presets: next.length === PRESETS.length ? null : next });
        };
        return (
          <div key={u.name} className="card admin-user">
            <b>
              {u.name} {saved === u.name && <span className="saved">uloženo</span>}
            </b>
            <span className="hint">Smí hledat:</span>
            {PRESETS.map((p) => (
              <label key={p.name} className="check-row">
                <input type="checkbox" checked={names.includes(p.name)} onChange={() => toggle(p.name)} />
                <span>{p.name}</span>
              </label>
            ))}
            <label className="check-row">
              <input
                type="checkbox"
                checked={u.access.edit}
                onChange={() => change(u.name, { ...u.access, edit: !u.access.edit })}
              />
              <span>Smí upravovat klíčová slova a popis nabídky</span>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={Boolean(u.access.require2fa)}
                onChange={() => change(u.name, { ...u.access, require2fa: !u.access.require2fa })}
              />
              <span>Vyžadovat dvoufázové ověření</span>
            </label>
            {!u.email && <span className="hint">Ranní e-mail nemá (jen upozornění na telefon).</span>}
            <span className="hint">
              Dvoufázové ověření: {u.twoFa ? "zapnuté" : "vypnuté"}
              {u.hashed ? "" : " · heslo v čitelné podobě"}
            </span>
            <div className="row-btns">
              {u.twoFa && (
                <button className="ghost" onClick={() => act(u.name, { reset2fa: true }, "dvoufázové ověření vypnuto")}>
                  Vypnout 2FA (ztracený telefon)
                </button>
              )}
              <button className="ghost" onClick={() => act(u.name, { logoutAll: true }, "odhlášen ze všech zařízení")}>
                Odhlásit ze všech zařízení
              </button>
            </div>
          </div>
        );
      })}
      <h4 className="sub-h">Záznam událostí (všechny účty)</h4>
      <EventList events={events.slice(0, 30)} who />
    </>
  );
}

// upozornění na telefon: přihlášení zařízení přes service worker a Web Push
function PushSettings({ db }: { db: boolean }) {
  const [state, setState] = useState<"unknown" | "unsupported" | "off" | "on" | "denied">("unknown");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const ios = typeof navigator !== "undefined" && /iPhone|iPad/.test(navigator.userAgent);
  const standalone = typeof window !== "undefined" && window.matchMedia("(display-mode: standalone)").matches;

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setState("unsupported");
    if (Notification.permission === "denied") return setState("denied");
    navigator.serviceWorker.getRegistration().then((r) =>
      r?.pushManager.getSubscription().then((s) => setState(s ? "on" : "off")) ?? setState("off"),
    );
  }, []);

  const key = (b64: string) => {
    const s = atob((b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  };

  async function enable() {
    setBusy(true);
    setMsg("");
    try {
      if ((await Notification.requestPermission()) !== "granted") {
        setState("denied");
        return;
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
      await navigator.serviceWorker.ready;
      const res = await fetch("/api/push");
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key(d.publicKey) });
      await post("/api/push", { subscribe: sub.toJSON() });
      setState("on");
      setMsg("Zapnuto. Pošli si zkušební upozornění.");
    } catch (e: any) {
      setMsg(`Nepodařilo se: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }
  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await post("/api/push", { unsubscribe: sub.endpoint });
      await sub.unsubscribe();
    }
    setState("off");
    setMsg("");
  }
  async function test() {
    const d = await (await post("/api/push", { test: true })).json();
    setMsg(d.sent ? `Odesláno na ${d.sent} ${d.sent === 1 ? "zařízení" : "zařízení"}.` : "Žádné zařízení nepřijalo upozornění.");
  }

  return (
    <>
      <h3 className="sec">Upozornění na telefon</h3>
      <p className="note">
        Ráno ti dám vědět o nových zakázkách nad hlídaným skóre, 3 dny předem o lhůtě a o každé nové zakázce sledovaného
        zadavatele.
      </p>
      {!db ? (
        <p className="note">Upozornění potřebují databázi (Upstash).</p>
      ) : state === "unsupported" ? (
        <p className="note">
          {ios && !standalone
            ? "Na iPhonu fungují upozornění jen v appce z plochy: Sdílet → Přidat na plochu, pak to zapni tam."
            : "Tento prohlížeč upozornění nepodporuje."}
        </p>
      ) : state === "denied" ? (
        <p className="note">Upozornění máš v prohlížeči zakázaná. Povol je v nastavení prohlížeče u této stránky.</p>
      ) : state === "on" ? (
        <div className="row-btns">
          <span className="saved">
            <Icon n="check" size={14} /> Zapnuto na tomto zařízení
          </span>
          <button onClick={test}>Zkušební upozornění</button>
          <button className="ghost" onClick={disable}>
            Vypnout
          </button>
        </div>
      ) : (
        <button className="primary" onClick={enable} disabled={busy || state === "unknown"}>
          <Icon n="bell" size={16} /> Zapnout upozornění
        </button>
      )}
      {msg && <p className="note">{msg}</p>}
    </>
  );
}

function CalendarLink({ k }: { k: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof location !== "undefined" ? `${location.origin}/api/calendar/${k}.ics` : "";
  return (
    <>
      <p className="note">
        Lhůty zakázek, které zvažuješ, připravuješ nebo jsi podal, se samy objeví v tvém kalendáři, s připomenutím 3 dny
        předem.
      </p>
      <div className="row-btns">
        <button
          onClick={() =>
            navigator.clipboard.writeText(url).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            })
          }
        >
          <Icon n="calendar" size={16} /> {copied ? "Odkaz zkopírován" : "Kopírovat odkaz kalendáře"}
        </button>
        <a className="btn ghost-link" href={url.replace(/^https?:/, "webcal:")}>
          Přidat do Apple Kalendáře
        </a>
      </div>
      <p className="note">
        Google Kalendář: vlevo „Další kalendáře“ → + → „Z adresy URL“ → vlož odkaz. Odkaz je tajný, nikomu ho
        neposílej.
      </p>
    </>
  );
}

function Check({ ok, label }: { ok?: boolean; label: string }) {
  return (
    <div className={`check ${ok ? "ok" : ""}`}>
      <span className="dot" aria-hidden="true">{ok ? "✓" : ""}</span>
      <span>{label}</span>
      <span className="state">{ok ? "nastaveno" : "nenastaveno"}</span>
    </div>
  );
}
