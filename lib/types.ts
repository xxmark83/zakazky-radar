export type Tender = {
  id: string;
  source: "TED" | "NEN" | "Hlídač státu" | "Profily zadavatelů" | "DNS";
  country?: "CZ" | "SK"; // chybí = Česko
  region?: string; // kraj z oficiálních dat (TED); jinak ho určí AI
  kind: "open" | "upcoming"; // otevřená výzva / připravovaná (PIN, tržní konzultace)
  title: string;
  buyer: string;
  published: string | null;
  deadline: string | null;
  deadlines?: import("./deadlines").Cutoff[];
  profileId?: string; // původní id z profilu při spojení s jiným zdrojem
  value: number | null;
  currency: string | null;
  cpv: string[];
  description: string;
  url: string;
  // jiná řízení téhož zadavatele se stejným názvem (jiné evidenční číslo) – nejspíš znovu vyhlášená zakázka
  related?: { code: string; published: string | null }[];
};

export type ScoredTender = Tender & {
  watchAt?: string;
  score: number; // 0–100
  reason: string;
  product: string; // který z mých produktů sedí
};

export type Award = {
  id: string;
  title: string;
  buyer: string;
  published: string | null;
  winners: string[];
  value: number | null;
  currency: string | null;
  cpv: string[];
  url: string;
  source?: "TED" | "ISVZ" | "Smlouvy";
  offers?: number | null; // počet podaných nabídek (jen ISVZ)
};

export type Profile = {
  name: string;
  profile: string; // volný popis, co nabízím
  keywords: string; // slova oddělená čárkou
  cpv: string; // CPV kódy oddělené čárkou/mezerou
};

// r = kolik údajů měla AI při hodnocení k dispozici (lib/profile-key.ts: richness) – když zakázka později
// dostane bohatší popis, ohodnotí se znovu
export type Score = Pick<ScoredTender, "score" | "product" | "reason" | "region"> & { r?: number };

export type SearchRequest = Profile & {
  mode: "open" | "upcoming";
  days: number; // jak staré zveřejnění brát
  minScore: number;
  known?: Record<string, Score>; // skóre z minulých hledání se stejným profilem – AI je nehodnotí znovu
  model?: "opus" | "haiku";
  noAi?: boolean; // měsíční limit vyčerpán – jen nové zakázky bez hodnocení
  slovakia?: boolean; // přidat slovenské zakázky (zatím TED)
  nenBudgetMs?: number; // kolik času smí zabrat hledání na NEN naživo (ranní běh ho zkracuje)
};

export type WatchedProfile = Profile & { minScore: number; watch: boolean };

// maybe = zvažuji, bid = připravuji nabídku, sent = podáno, won/lost = výsledek
export type Status = "new" | "maybe" | "bid" | "sent" | "won" | "lost" | "no";

export type Analysis = {
  summary: string;
  requirements: string[];
  risks: string[];
  verdict: "go" | "consider" | "skip";
  verdictReason: string;
  offer: string;
  questions: string[];
  checklist?: string[]; // co připravit do nabídky (doklady, přílohy, kroky)
  criteria?: string[]; // hodnoticí kritéria a jejich váhy
  sources?: string[]; // přečtené dokumenty (doplní server)
  questionsDeadline?: string; // poslední den na dotazy, je-li v dokumentaci
};

export type Checks = { done: Record<string, boolean>; extra: string[] };
export type Outcome = { winner: string; price: number | null; ourPrice: number | null; note: string; date: string };

export type Draft = { outline: { heading: string; points: string[] }[]; coverLetter: string; references?: string[] };

export type Change = { field: "deadline" | "title" | "value" | "description"; from: string; to: string; at: string };

// historie zadavatele v detailu zakázky (lib/buyer.ts)
export type Contract = {
  id: string;
  title: string;
  suppliers: string[];
  value: number | null; // Kč bez DPH
  date: string | null; // podpis smlouvy / zadání zakázky
  url: string;
  source: "Hlídač státu" | "Registr smluv" | "ISVZ";
  it: boolean;
  related: number; // kolik slov se shoduje s otevřenou zakázkou (slova z názvu váží dvojnásob)
  matched: string[];
  offers?: number | null;
};

export type BuyerHistory = {
  buyer: { ico: string | null; name: string; via: string; query: string };
  full: boolean; // celý Registr smluv přes Hlídač státu (s tokenem), jinak jen naše IT smlouvy
  years: number;
  warnings: string[];
  items: Contract[];
};

export type BuyerAi = {
  summary: string;
  incumbent: string;
  prices: string;
  items: { id: string; relevance: number; note: string }[];
};

// Posouzení Posouzení zakázky: kvalifikace proti firemnímu profilu a referencím a odhad realizace
export type QualItem = {
  area: "základní" | "profesní" | "ekonomická" | "technická" | "jiné";
  requirement: string;
  evidenceUrl?: string;
  where: string; // článek / strana / příloha
  status: "splněno" | "doložit" | "nesplněno" | "nejasné";
  how: string; // čím doložit, nebo jak vyřešit (subdodavatel, partner, certifikace…)
  // co přesně zadavatel chce – z toho se počítá proti profilu (lib/qualify.ts); u starších posouzení chybí
  kind?: "obrat" | "pojištění" | "reference" | "certifikát" | "tým" | "jiné";
  amount?: number; // Kč: min. roční obrat / limit pojištění / min. hodnota jedné reference; 0 = neuvedeno
  count?: number; // počet požadovaných referencí; 0 = neuvedeno
  years?: number; // reference za posledních N let / obrat za N účetních období; 0 = neuvedeno
  refs?: number[]; // čísla referencí z knihovny, které obsahem sedí
  calc?: string; // výsledek výpočtu proti profilu (doplní server)
  refNames?: string[]; // reference, které prošly i čísly (doplní server)
};
// smluvní riziko z návrhu smlouvy / obchodních podmínek
export type ContractRisk = { risk: string; where: string; severity: "nízké" | "střední" | "vysoké"; note: string };
// vyjde zakázka cenově? odhad pracnosti × denní sazba proti předpokladané hodnotě (lib/qualify.ts)
export type PriceCheck = { md: number; dayRate: number; cost: number; value: number | null; level: "ok" | "těsné" | "ztráta" | "bez hodnoty"; text: string };
// kdo podobné zakázky vyhrává – možný partner nebo poddodavatel (lib/partners.ts)
export type Partner = { name: string; wins: number; total: number | null; example: string };
export type DeliveryPart = { item: string; how: string; effortMd: number; risk: "nízké" | "střední" | "vysoké" };
export type Assessment = {
  verdict: "podat" | "podat s partnerem" | "nepodávat" | "nejasné";
  verdictReason: string;
  qualification: QualItem[];
  delivery: { feasible: "ano" | "částečně" | "ne"; summary: string; parts: DeliveryPart[]; totalMd: number; stack: string; timeline: string };
  gaps: string[];
  missingInfo: string[];
  questions: string[];
  sources?: string[];
  skipped?: { name: string; why: string }[]; // dokumenty, které se nepřečetly, a proč
  contract?: ContractRisk[];
  price?: PriceCheck | null;
  partners?: Partner[];
  model?: string;
  at?: string;
};
