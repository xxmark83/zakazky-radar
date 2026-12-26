import { sql, context } from "@/lib/team";
import { z } from "zod";
const bad = (status: number) => Response.json({ error: "Soubor není dostupný nebo nemáš oprávnění." }, { status });
export async function GET(req: Request) {
  const c = await context(true);
  if (!c.vault || !sql) return bad(403);
  const id = z.uuid().safeParse(new URL(req.url).searchParams.get("id"));
  if (!id.success) {
    if (new URL(req.url).searchParams.has("id")) return bad(400);
    const files =
      await sql`select id,name,author,created_at from radar_file where org=${c.org} order by created_at desc limit 200`;
    return Response.json({ files }, { headers: { "Cache-Control": "no-store" } });
  }
  const [file] = await sql`select name,content from radar_file where org=${c.org} and id=${id.data}`;
  if (!file) return bad(404);
  return new Response(new Uint8Array(file.content), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(file.name),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
export async function POST(req: Request) {
  const c = await context(true);
  if (
    !c.vault ||
    !sql ||
    c.role === "read" ||
    req.headers.get("x-pro-action") !== "file" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return bad(403);
  const id = new URL(req.url).searchParams.get("remove");
  if (id) {
    if (c.role !== "admin" || !z.uuid().safeParse(id).success) return bad(403);
    await sql`delete from radar_file where org=${c.org} and id=${id}`;
  } else {
    if (Number(req.headers.get("content-length")) > 3500000) return bad(413);
    const file = (await req.formData()).get("file");
    if (
      !(file instanceof File) ||
      !file.size ||
      file.size > 3000000 ||
      file.name.length > 240 ||
      !/\.(pdf|docx|xlsx|txt)$/i.test(file.name)
    )
      return bad(400);
    const content = Buffer.from(await file.arrayBuffer());
    await sql`insert into radar_file(org,id,name,content,author) values (${c.org},${crypto.randomUUID()},${file.name},${content},${c.user})`;
  }
  return Response.json({ ok: true });
}
