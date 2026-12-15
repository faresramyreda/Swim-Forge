import { sql as q } from "drizzle-orm"; import { db } from "@/db"; import { route } from "@/lib/api";
export const GET = route({ public: true }, async () => { await db.execute(q`select 1`); return { ok: true }; });
