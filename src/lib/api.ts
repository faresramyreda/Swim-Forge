import { sql as q } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { offline } from "./platform";
import { currentUser, type CurrentUser } from "./auth";

export class ApiError extends Error { constructor(public status: number, message: string, public fields?: Record<string, string>) { super(message); } }
export const notFound = () => new ApiError(404, "That item was not found.");
type Opts<B extends z.ZodType> = { body?: B; limit?: [name: string, max: number, seconds: number]; public?: boolean };
type Args<B extends z.ZodType> = { user: CurrentUser; body: z.output<B>; params: Record<string, string>; req: Request };

export async function rateLimit(key: string, max: number, seconds: number) {
  if (offline) return;
  const [row] = await db.execute<{ count: number }>(q`insert into rate_limit (key, window_start, count) values (${key}, now(), 1)
    on conflict (key) do update set count = case when rate_limit.window_start < now() - make_interval(secs => ${seconds}) then 1 else rate_limit.count + 1 end,
    window_start = case when rate_limit.window_start < now() - make_interval(secs => ${seconds}) then now() else rate_limit.window_start end returning count`);
  if (Number(row!.count) > max) throw new ApiError(429, "Too many requests. Wait a moment, then try again.");
}
/** Only trust the forwarded address when a proxy we control sets it. */
export const clientIp = (req: Request) => (process.env.TRUST_PROXY === "true" ? req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : null) ?? "direct";

/** Every API handler goes through here: same-origin check, sign-in, rate limit, validation, one error shape. */
export function route<B extends z.ZodType = z.ZodUndefined>(o: Opts<B>, fn: (a: Args<B>) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<Record<string, string>> }) => {
    try {
      if (req.method !== "GET") {
        const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        if (origin && new URL(origin).host !== host && origin !== process.env.APP_URL) throw new ApiError(403, "This request came from another site.");
        if (!origin && req.headers.get("sec-fetch-site") === "cross-site") throw new ApiError(403, "This request came from another site.");
      }
      const user = await currentUser();
      if (!user && !o.public) throw new ApiError(401, "Sign in to continue.");
      if (o.limit) await rateLimit(`${o.limit[0]}:${user?.id ?? clientIp(req)}`, o.limit[1], o.limit[2]);
      else if (user && req.method !== "GET") await rateLimit(`write:${user.id}`, 240, 60);
      let body: unknown;
      if (o.body) {
        if (Number(req.headers.get("content-length") ?? 0) > 2_000_000) throw new ApiError(413, "That request is too large.");
        const p = o.body.safeParse(await req.json().catch(() => null));
        if (!p.success) { const fields: Record<string, string> = {}; for (const i of p.error.issues) fields[i.path.join(".") || "form"] ??= i.message; throw new ApiError(422, Object.values(fields)[0] ?? "Check the form and try again.", fields); }
        body = p.data;
      }
      const data = await fn({ user: user as CurrentUser, body: body as z.output<B>, params: (await ctx.params) ?? {}, req });
      return data instanceof Response ? data : NextResponse.json(data ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof ApiError) return NextResponse.json({ error: e.message, fields: e.fields }, { status: e.status });
      if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
      console.error("[api]", req.method, new URL(req.url).pathname, e);
      return NextResponse.json({ error: "Something went wrong on our side. Nothing was lost. Try again." }, { status: 500 });
    }
  };
}
export const uuid = (v: string | undefined) => { if (!v || !z.uuid().safeParse(v).success) throw notFound(); return v; };
