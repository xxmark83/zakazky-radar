import { bare } from "./match";
import type { Profile, Tender } from "./types";

export const concepts = [
  [
    "antivirus",
    "antivir",
    "endpoint",
    "EDR",
    "XDR",
    "ESET",
    "Bitdefender",
    "Sophos",
    "CrowdStrike",
    "SentinelOne",
    "Kaspersky",
    "WithSecure",
    "Trellix",
    "Defender for Endpoint",
    "ochrana koncových stanic",
    "ochrana koncových zariadení",
  ],
  ["firewall", "FortiGate", "Fortinet", "Palo Alto", "Check Point", "Cisco ASA", "síťová bezpečnost", "sieťová bezpečnosť"],
  ["Microsoft 365", "Office 365", "M365", "O365", "Microsoft 365 Business", "Microsoft 365 E3"],
  ["zálohování", "zálohovanie", "backup", "Veeam", "obnova dat", "obnova dát"],
  ["virtualizace", "virtualizácia", "VMware", "vSphere", "Hyper-V", "Proxmox"],
  [
    "CRM",
    "helpdesk",
    "service desk",
    "správa kontaktů",
    "evidence podnětů",
    "evidencia podnetov",
    "klientská zóna",
    "kontaktní centrum",
    "správa požiadaviek",
  ],
  [
    "LMS",
    "Moodle",
    "SCORM",
    "e-learning",
    "elearning",
    "vzdělávací portál",
    "vzdelávací portál",
    "evidence školení",
    "evidencia školení",
  ],
  ["NIS2", "ISMS", "ISO 27001", "kybernetická bezpečnost", "kybernetická bezpečnosť", "řízení rizik"],
  ["portál pro občany", "portál občana", "elektronické formuláře", "elektronické formuláre", "digitální služby občanům"],
  ["penetrační testy", "penetračné testy", "bezpečnostní testování", "bezpečnostný audit aplikácie"],
];
export const phrases = (value: string) =>
  value
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 100);
const groups = concepts.map((group) => group.map(bare));
export const expand = (words: string[]) => {
  const wanted = new Set(words.map(bare));
  return [...new Set([...words, ...concepts.flatMap((c, i) => (groups[i].some((w) => wanted.has(w)) ? c : []))])];
};
export function matches(text: string, term: string) {
  const b = bare(term);
  return !!b && (" " + bare(text) + " ").includes(" " + b + " ");
}
export function fits(t: Tender, p: Profile) {
  if (phrases(p.exclude ?? "").some((x) => matches(t.title + " " + t.description, x))) return false;
  if (t.value == null || t.currency !== "CZK") return true;
  return (!p.floor || t.value >= p.floor) && (!p.ceiling || t.value <= p.ceiling);
}
export function scoreInput(p: Profile) {
  return [
    p.profile,
    p.strategy && "Konkrétní firemní zadání má přednost před vzorem: " + p.strategy,
    p.floor && "Od " + p.floor + " Kč",
    p.ceiling && "Do " + p.ceiling + " Kč",
  ]
    .filter(Boolean)
    .join("\n");
}
export function signature(t: Tender) {
  const words = bare(t.title + " " + t.description.slice(0, 900));
  return new Set([
    ...words
      .split(" ")
      .filter((w) => w.length >= 5 && !/^(verej|zakaz|dodav|poriz|sluz|smlou|ramco|predm|zajist)/.test(w))
      .map((w) => w.slice(0, 7)),
    ...groups.flatMap((g, i) => (g.some((w) => (" " + words + " ").includes(" " + w + " ")) ? ["topic" + i] : [])),
    ...t.cpv.filter((c) => !c.endsWith("000000")).map((c) => "cpv" + c.slice(0, 5)),
  ]);
}
export function similarity(a: Set<string>, b: Set<string>) {
  let score = 0;
  for (const w of a) if (b.has(w)) score += w.startsWith("topic") ? 4 : w.startsWith("cpv") ? 2 : 1;
  return score / Math.sqrt(Math.max(1, a.size * b.size));
}
export function queryMatch(text: string, q: string) {
  const hay = bare(text);
  return (
    q.match(/-?"[^"]+"|\S+/g)?.every((part) => {
      const term = bare(part);
      if (!term) return true;
      if (part.startsWith("-")) return !matches(text, term);
      if (part.startsWith('"')) return matches(text, term);
      return term.length <= 4 ? matches(text, term) : hay.includes(term);
    }) ?? true
  );
}

// Volitelné lokální přerovnání. Skóre AI ani práh pro ranní e-mail neměníme.
export function feedback(history: { t: Tender; status: string }[]) {
  const examples = history
    .filter((x) => ["won", "bid", "no"].includes(x.status))
    .slice(-100)
    .map((x) => ({ id: x.t.id, sig: signature(x.t), weight: x.status === "no" ? -1 : x.status === "won" ? 2 : 1 }));
  return (t: Tender) => {
    const sig = signature(t);
    const votes = examples
      .filter((x) => x.id !== t.id)
      .map((x) => ({ sim: similarity(sig, x.sig), weight: x.weight }))
      .filter((x) => x.sim > 0.15)
      .sort((a, b) => b.sim - a.sim)
      .slice(0, 5);
    return Math.max(
      -12,
      Math.min(
        12,
        votes.reduce((sum, v) => sum + v.weight * Math.min(1, v.sim) * 4, 0),
      ),
    );
  };
}
