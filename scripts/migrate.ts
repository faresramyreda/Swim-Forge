import { sql as q } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js"; import { migrate } from "drizzle-orm/postgres-js/migrator"; import postgres from "postgres";
import { drill } from "../src/db/schema"; import { DRILLS } from "../src/lib/drills";
if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL");
const c = postgres(process.env.DATABASE_URL, { max: 1, onnotice: () => {} }), db = drizzle(c);
await migrate(db, { migrationsFolder: "./drizzle" });
await db.insert(drill).values(DRILLS.map((d) => ({ ...d, safety: d.safety ?? null }))).onConflictDoUpdate({ target: drill.key, set: { name: q`excluded.name`, purpose: q`excluded.purpose`, steps: q`excluded.steps`, safety: q`excluded.safety` } });
await c.end(); console.log("Database is up to date.");
