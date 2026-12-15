import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";
import { ApiError, route } from "@/lib/api";
import { VALID_EVENTS } from "@/lib/format";
import { ensureEvent } from "@/lib/data";

const day = z.array(z.int().min(0).max(6)).max(7), opt = (min: number, max: number, what: string) => z.number().min(min, `${what} looks too low.`).max(max, `${what} looks too high.`).nullable();
const Body = z.object({
  displayName: z.string().trim().min(1, "Enter a name or nickname.").max(40), ageBand: z.enum(["under13", "13to17", "18plus"], "Choose an age range."), level: z.enum(["beginner", "developing", "club", "advanced"]).nullable(),
  yearsSwimming: opt(0, 80, "Years"), strokes: z.array(z.enum(["freestyle", "backstroke", "breaststroke", "butterfly", "im"])), events: z.array(z.object({ distance: z.int(), stroke: z.string() })).max(20),
  weeklySessions: opt(0, 14, "Sessions per week"), sessionMinutes: opt(15, 240, "Session length"), sessionDistanceM: opt(100, 12000, "Distance"),
  hasPool: z.boolean().nullable(), hasGym: z.boolean().nullable(), hasCoach: z.boolean().nullable(), equipment: z.array(z.string().max(30)).max(12), availableDays: day, restDays: day,
  commitments: z.string().trim().max(400).nullable(), aims: z.array(z.string().max(40)).max(8), heightCm: opt(60, 250, "Height"), weightKg: opt(15, 250, "Weight"),
  accessibility: z.object({ largeText: z.boolean().optional(), reduceMotion: z.boolean().optional() }), videoRetentionDays: z.union([z.literal(30), z.literal(90), z.literal(365)]).nullable(), finish: z.boolean(),
}).partial();
export const PATCH = route({ body: Body }, async ({ user, body }) => {
  const { events, finish, ...rest } = body;
  if (finish && !(rest.displayName ?? user.profile.displayName)) throw new ApiError(422, "Enter a name or nickname first.");
  if (finish && !(rest.ageBand ?? user.profile.ageBand)) throw new ApiError(422, "Choose an age range first.");
  for (const e of events ?? []) if (!VALID_EVENTS[e.stroke]?.includes(e.distance)) throw new ApiError(422, "One of the events is not recognised.");
  for (const k of ["weeklySessions", "sessionMinutes", "sessionDistanceM", "yearsSwimming"] as const) if (rest[k] != null) rest[k] = Math.round(rest[k]!);
  await db.transaction(async (tx) => {
    if (Object.keys(rest).length || finish) await tx.update(s.swimmerProfile).set({ ...rest, ...(finish ? { onboardedAt: new Date() } : {}) }).where(eq(s.swimmerProfile.userId, user.id));
    for (const e of events ?? []) await ensureEvent(tx, user.id, e.distance, e.stroke);
  });
});
