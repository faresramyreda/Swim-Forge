import { PGlite } from "@electric-sql/pglite"; import { drizzle } from "drizzle-orm/pglite"; import { migrations } from "offline:migrations";
import * as schema from "../db/schema"; import { DRILLS } from "../lib/drills"; import { asset } from "./assets";
type Db = ReturnType<typeof drizzle<typeof schema>>;
export let pg: PGlite; export let db: Db; export const sql = null;
export async function openDb(load?: Blob) {
  const [w, i, fs] = await Promise.all([asset("pglite.wasm"), asset("initdb.wasm"), asset("pglite.data")]), [pgliteWasmModule, initdbWasmModule] = await Promise.all([WebAssembly.compile(w as BufferSource), WebAssembly.compile(i as BufferSource)]);
  pg = await PGlite.create({ dataDir: "idb://swimforge", pgliteWasmModule, initdbWasmModule, fsBundle: new Blob([fs as BlobPart]), relaxedDurability: false, ...(load ? { loadDataDir: load } : {}) });
  await pg.exec("create table if not exists offline_migration (n int primary key)"); const done = (await pg.query<{ n: number }>("select n from offline_migration")).rows.map((r) => r.n);
  for (const [n, text] of migrations.entries()) if (!done.includes(n)) await pg.transaction(async (t) => { for (const q of text.split("--> statement-breakpoint")) await t.exec(q); await t.query("insert into offline_migration values ($1)", [n]); });
  holdSaves(); db = drizzle(pg, { schema }); const raw = db.execute.bind(db); (db as { execute: unknown }).execute = async (q: never) => ((await raw(q)) as { rows: unknown[] }).rows;      // same shape as the server's driver
  await grouped(async () => { for (const d of DRILLS) await db.insert(schema.drill).values({ ...d, safety: d.safety ?? null }).onConflictDoUpdate({ target: schema.drill.key, set: { name: d.name, purpose: d.purpose, steps: d.steps, safety: d.safety ?? null } }); });
}
let held = 0, owed = false;
/**
 * Saves are strict: each statement reaches the browser's storage before the next one starts. Inside grouped() they are held
 * back and made once at the end. If the window closes part way through, storage still has the last complete save.
 */
export async function grouped<T>(f: () => Promise<T>, wait = true): Promise<T> {
  held++; try { return await f(); } finally { if (--held === 0 && owed) { owed = false; const saved = pg.query("select 1"); if (wait) await saved; else saved.catch(console.error); } }
}
function holdSaves() { const real = pg.syncToFs.bind(pg); pg.syncToFs = async () => { if (held) owed = true; else await real(); }; }
export { schema };
