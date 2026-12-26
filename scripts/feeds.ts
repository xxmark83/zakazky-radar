import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { sql } from "../lib/feeds";

async function run() {
  if (!sql) throw Error("Chybí PRO_DATABASE_URL");
  const [action, ...feeds] = process.argv.slice(2);
  if (action === "init") {
    await sql.file("scripts/pro.sql");
    return;
  }
  for (const name of feeds) {
    if (
      !["profily", "uvo", "crz", "vhodne", "isvz-vysledky", "isvz-dns", "attachments", "signals", "smlouvy-it"].includes(
        name,
      )
    )
      throw Error("Neznámý zdroj");
    const file = "data/" + name + ".json";
    if (action === "pull") {
      const [row] = await sql`select body from radar_feed where name=${name}`;
      if (row) {
        writeFileSync(file + ".tmp", row.body);
        renameSync(file + ".tmp", file);
      }
    } else if (action === "push" && existsSync(file)) {
      const raw = readFileSync(file, "utf8");
      const data = JSON.parse(raw);
      if (!data.updated) throw Error("Chybí čas aktualizace");
      await sql`insert into radar_feed(name,body) values (${name},${raw}) on conflict(name) do update set body=excluded.body, revision=radar_feed.revision+1`;
    } else throw Error("Chybí data nebo akce");
  }
}
run()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => sql?.end());
