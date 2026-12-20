import { BudgetError, costUsd, reserve } from "./budget";
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Opus je přesnější, Haiku asi 40× levnější. Volí se v Nastavení, výchozí je AI_MODEL nebo haiku
// (do limitu 5 $ měsíčně se Opus při denním hledání sotva vejde).
export type ModelChoice = "opus" | "haiku";
const MODELS = { opus: { id: "claude-opus-5-5" }, haiku: { id: "claude-haiku-5-5" } };
export const pickModel = (m?: string): ModelChoice =>
  m === "haiku" || m === "opus" ? m : process.env.AI_MODEL === "opus" ? "opus" : "haiku";

export type AiResult<T> = { data: T; cost: number };

// Počítání vstupu je odhad. Rezerva počítá s 10 % navíc, režií formátu a plným výstupem.
// Při nejasném výsledku (např. přerušený stream) držíme rezervaci, abychom neúčtovali nulu.
async function metered(model: ModelChoice, params: any) {
  const { max_tokens, ...request } = params;
  let input;
  try {
    input = (await client.messages.countTokens(request, { timeout: 20000 })).input_tokens;
  } catch {
    throw new BudgetError("Nelze ověřit cenu vstupu. Placené volání se nespustilo.");
  }
  const ceiling = Math.ceil(input * 1.1) + 1024;
  const settle = await reserve(costUsd(model, ceiling * 1.25, max_tokens, ceiling));
  let response;
  try {
    const options = { maxRetries: 0 };
    response = max_tokens > 20000
      ? await client.messages.stream(params, options).finalMessage()
      : await client.messages.create(params, options);
  } catch (e) {
    if (e instanceof Anthropic.APIError && e.status && e.status >= 400 && e.status < 500 && e.status !== 408) await settle(0);
    throw e;
  }
  const u = response.usage;
  if (!u || !Number.isFinite(u.input_tokens) || !Number.isFinite(u.output_tokens)) throw new BudgetError("Chybí vyúčtování AI, rezervace zůstala v limitu.");
  const write = u.cache_creation_input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0;
  const cost = costUsd(model, u.input_tokens + write * 1.25 + read * 0.1, u.output_tokens, u.input_tokens + write + read);
  await settle(cost);
  return { response, cost };
}

export async function askJson<T>(opts: {
  model: ModelChoice;
  system: string;
  content: string | object[]; // text, nebo bloky (text + PDF dokumenty)
  schema: object;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<AiResult<T>> {
  const m = MODELS[opts.model];
  const params = {
    model: m.id,
    max_tokens: opts.maxTokens ?? 16000,
    output_config: { effort: opts.effort ?? "low", format: { type: "json_schema", schema: opts.schema } },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  };
  const { response, cost } = await metered(opts.model, params);
  if (response.stop_reason === "refusal") throw new Error("AI odmítla dotaz zpracovat");
  if (response.stop_reason === "max_tokens") throw new Error("AI odpověď se nevešla do limitu");
  const text = response.content.flatMap((b: any) => (b.type === "text" ? [b.text] : [])).join("");
  return { data: JSON.parse(text) as T, cost };
}

export type Cited = { text: string; cites: { doc: string; where: string }[] };

/** Odpověď volným textem s citacemi z přiložených dokumentů (otázky nad zadávací dokumentací). */
export async function askCited(opts: { model: ModelChoice; system: string; content: object[]; texts?: string[] }): Promise<AiResult<Cited>> {
  const m = MODELS[opts.model];
  const { response, cost } = await metered(opts.model, {
    model: m.id,
    max_tokens: 4000,
    output_config: { effort: "low" },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI odmítla dotaz zpracovat");
  const cites: Cited["cites"] = [];
  let text = "";
  for (const b of response.content ?? []) {
    if (b.type !== "text") continue;
    text += b.text;
    for (const c of b.citations ?? []) {
      if (!("document_index" in c)) continue;
      // u textu z prohlížeče je strana ve značce „[str. N]“ před citovaným místem
      const fromText = () => {
        if (c.type !== "char_location") return "text";
        const src = opts.texts?.[c.document_index] ?? "";
        const before = src.slice(0, c.start_char_index ?? 0);
        const m = [...before.matchAll(/\[str\. (\d+)\]/g)].pop();
        return m ? `str. ${m[1]}` : "text";
      };
      const where =
        c.type === "page_location"
          ? `str. ${c.start_page_number}${c.end_page_number - 1 > c.start_page_number ? `–${c.end_page_number - 1}` : ""}`
          : c.type === "char_location"
            ? fromText()
            : "text";
      const doc = c.document_title ?? `dokument ${c.document_index + 1}`;
      if (!cites.some((x) => x.doc === doc && x.where === where)) cites.push({ doc, where });
    }
  }
  return { data: { text: text.trim(), cites }, cost };
}
