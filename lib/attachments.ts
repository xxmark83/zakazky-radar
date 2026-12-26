import { feed } from "./feeds";
import { bare } from "./match";
export type Page = { id: string; version?: number; name: string; page: number; text: string; url: string };
let cache: { rev: string; items: Map<string, Page[]> } | undefined;
const empty = new Map<string, Page[]>();
export async function attachments() {
  try {
    const f = await feed("attachments");
    if (f.revision !== cache?.rev) {
      const items = new Map<string, Page[]>();
      for (const p of JSON.parse(f.raw).rows as Page[]) items.set(p.id, [...(items.get(p.id) ?? []), p]);
      cache = { rev: f.revision, items };
    }
    return cache.items;
  } catch {
    return empty;
  }
}
export function findInPages(pages: Page[] | undefined, words: string[]) {
  if (!pages?.length) return "";
  const terms = words.map(bare).filter((w) => w.length >= 3);
  for (const p of pages) {
    const text = bare(p.text);
    const term = terms.find((w) => (" " + text + " ").includes(" " + w + " "));
    if (term) {
      const i = text.indexOf(term);
      return p.name + " · str. " + p.page + " · " + term + " · " + p.text.slice(Math.max(0, i - 120), i + 240);
    }
  }
  return "";
}
