import { sql as q } from "drizzle-orm"; import { z } from "zod"; import { db, schema as s } from "@/db"; import { ApiError, route } from "@/lib/api"; import { timeZone } from "@/lib/auth"; import { refreshProposals, weekStats } from "@/lib/data"; import { day } from "@/lib/forms"; import { addDays, monday, todayIn } from "@/lib/format";
export const POST = route({ body: z.object({ weekStart: day, techniqueDone: z.boolean().nullable(), wentWell: z.string().trim().max(600), priority: z.string().trim().min(1, "Choose one priority for next week.").max(200) }) }, async ({ user, body }) => {
  const today = todayIn(await timeZone()); if (monday(body.weekStart) !== body.weekStart || body.weekStart > today || body.weekStart < addDays(today, -28)) throw new ApiError(422, "Choose a recent week.");
  const w = await weekStats(user.id, body.weekStart), row = { ...body, userId: user.id, planned: w.planned, completed: w.completed, distanceM: w.distanceM };
  await db.insert(s.weeklyReview).values(row).onConflictDoUpdate({ target: [s.weeklyReview.userId, s.weeklyReview.weekStart], set: { ...row, planned: w.planned || q`${s.weeklyReview.planned}` } }); await refreshProposals(user.id, today);
});
