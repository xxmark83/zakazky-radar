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

// Slova z frází jako „ochrana koncových zariadení“ samostatně vyhledávají i stavební zakázky.
const phrases = new Set(concepts.flat().filter((s) => s.includes(" ")).map((s) => s.toLowerCase()));
// Penetrační testy používají pravidlo NEEDS_NEXT, které zahrne i „penetrační testování“.
export const conceptPhrase = (s: string) => phrases.has(s.trim().toLowerCase()) && !/^penetračn[íé] testy$/i.test(s.trim());
