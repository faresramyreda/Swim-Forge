import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { ensureEvent, times } from "@/lib/data"; import { parseCsv } from "@/lib/forms";
export const POST = route({ body: z.object({ csv: z.string().min(1, "Choose a CSV file.").max(500_000, "That file is too large."), commit: z.boolean() }), limit: ["import", 30, 600] }, async ({ user, body }) => {
  const { rows, errors } = parseCsv(body.csv);
  if (!body.commit) return { rows: rows.slice(0, 8), total: rows.length, errors };
  if (!rows.length) throw new ApiError(422, "There are no valid rows to import.");
  const have = new Set((await times(user.id)).map((t) => `${t.event.distance}|${t.event.stroke}|${t.course}|${t.timeMs}|${t.swumOn}`));
  const fresh = rows.filter((r) => { const k = `${r.distance}|${r.stroke}|${r.course}|${r.time}|${r.swumOn}`; if (have.has(k)) return false; have.add(k); return true; });
  await db.transaction(async (tx) => { const ids = new Map<string, string>(); for (const r of fresh) { const k = `${r.distance}${r.stroke}`; if (!ids.has(k)) ids.set(k, (await ensureEvent(tx, user.id, r.distance, r.stroke)).id); }
    if (fresh.length) await tx.insert(s.personalBest).values(fresh.map((r) => ({ userId: user.id, eventId: ids.get(`${r.distance}${r.stroke}`)!, course: r.course, timeMs: r.time, swumOn: r.swumOn, meetName: r.meetName || null, source: "csv" as const }))); });
  return { imported: fresh.length, duplicates: rows.length - fresh.length, errors };
});
