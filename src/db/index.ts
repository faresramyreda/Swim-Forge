import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Client = ReturnType<typeof postgres>;
const g = globalThis as unknown as { __sql?: Client };
const url = process.env.DATABASE_URL ?? "postgres://unset:unset@127.0.0.1:1/unset";
/** One pool per process, reused across dev reloads. */
export const sql = (g.__sql ??= postgres(url, { max: Number(process.env.DATABASE_POOL ?? 10), idle_timeout: 30 }));
export const db = drizzle(sql, { schema });
export { schema };
