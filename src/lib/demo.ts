import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, lt } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { CONSENT_VERSION, hashPassword, newToken, type CurrentUser } from "./auth";
import { createPlan, ensureEvent } from "./data";
import { addDays, monday, parseTime } from "./format";
import { writeObject } from "./storage";
import type { ChecklistAnswers, ClipEvent, ClipMeta } from "./video/types";

const clip = async (n: string) => ({ bytes: await readFile(path.join(process.cwd(), "samples", `${n}.mp4`)), truth: JSON.parse(await readFile(path.join(process.cwd(), "samples", `${n}.json`), "utf8")) });
/** A private, disposable account filled with invented data. The worker deletes it after seven days. */
export async function createDemo(today: string) {
  const [u] = await db.insert(s.user).values({ email: `sample-${randomUUID()}@example.invalid`, passwordHash: await hashPassword(newToken()), isDemo: true }).returning();
  const userId = u!.id, mon = monday(today);
  await db.insert(s.swimmerProfile).values({ userId, displayName: "Sam", ageBand: "18plus", level: "club", yearsSwimming: 7, strokes: ["freestyle", "butterfly"], weeklySessions: 5, sessionMinutes: 75, sessionDistanceM: 3200, hasPool: true, hasGym: true, hasCoach: true, equipment: ["fins", "bands"], availableDays: [0, 1, 2, 3, 4, 5], restDays: [6], aims: ["technique", "meet"], onboardedAt: new Date() });
  await db.insert(s.notificationPreference).values({ userId });
  await db.insert(s.consentRecord).values([{ userId, kind: "terms", granted: true, grantedBy: "Sample account", version: CONSENT_VERSION }, { userId, kind: "video_storage", granted: true, grantedBy: "Sample account", version: CONSENT_VERSION }]);
  const f100 = await ensureEvent(db, userId, 100, "freestyle"), f200 = await ensureEvent(db, userId, 200, "freestyle"), b100 = await ensureEvent(db, userId, 100, "butterfly");
  const t = (e: { id: string }, ago: number, time: string, meetName: string, splits?: string[]) => ({ userId, eventId: e.id, course: "lcm", timeMs: parseTime(time)!, swumOn: addDays(today, -ago), meetName, splitsMs: splits?.map((x) => parseTime(x)!) ?? null, source: "sample" as const });
  await db.insert(s.personalBest).values([t(f100, 260, "1:01.42", "Spring open (sample)"), t(f100, 180, "1:00.55", "Summer meet (sample)"), t(f100, 96, "1:00.71", "Club championships (sample)"), t(f100, 34, "59.64", "Autumn open (sample)", ["28.71", "30.93"]),
    t(f200, 260, "2:13.80", "Spring open (sample)"), t(f200, 96, "2:11.25", "Club championships (sample)"), t(f200, 34, "2:10.38", "Autumn open (sample)", ["30.12", "33.20", "33.71", "33.35"]), t(b100, 180, "1:08.90", "Summer meet (sample)"), t(b100, 34, "1:07.75", "Autumn open (sample)")]);
  const [m] = await db.insert(s.meet).values({ userId, name: "Winter long course open (sample)", startsOn: addDays(mon, 5 + 7 * 6), course: "lcm" }).returning();
  await db.insert(s.meetEvent).values([{ meetId: m!.id, eventId: f100.id, targetMs: parseTime("58.90") }, { meetId: m!.id, eventId: f200.id, targetMs: parseTime("2:08.50") }]);
  await db.insert(s.goal).values([{ userId, horizon: "long", title: "Qualify for the national long course meet", eventId: f200.id, course: "lcm", targetMs: parseTime("2:04.00"), targetDate: addDays(today, 420) }, { userId, horizon: "season", title: "Swim the 100 free under 59 seconds", eventId: f100.id, meetId: m!.id, course: "lcm", targetMs: parseTime("58.90"), targetDate: m!.startsOn, processAreas: ["starts", "underwater", "finish"] }, { userId, horizon: "process", title: "Join the last kick to the first stroke on every length of warm-up" }]);
  const past = [[5, 4], [5, 5], [5, 3], [4, 4], [5, 4]];
  for (const [i, [planned, completed]] of past.entries()) {
    const w = addDays(mon, -7 * (past.length - i));
    await db.insert(s.weeklyReview).values({ userId, weekStart: w, planned: planned!, completed: completed!, distanceM: completed! * 3100, techniqueDone: i % 2 === 0, wentWell: ["Turns felt sharper.", "Full week, good energy.", "School was busy. The sessions I did were good.", "Kept my stroke count on the long set.", "Held the streamline off every wall."][i], priority: ["Streamline", "Easy days easy", "Sleep before the meet", "Breakout timing", "First stroke after the breakout"][i] });
    await db.insert(s.workoutLog).values(Array.from({ length: completed! }, (_, k) => ({ userId, date: addDays(w, k + (k > 2 ? 1 : 0)), kind: "pool", status: "completed" as const, minutes: 75, distanceM: 3100, effort: [5, 6, 4, 7, 5][k]! })));
  }
  await db.insert(s.dailyCheckIn).values([6, 5, 4, 3, 2, 1].map((d, i) => ({ userId, date: addDays(today, -d), completed: i === 4 ? "rest" as const : "yes" as const, sessionKind: i === 4 ? null : "pool", minutes: i === 4 ? null : 75, effort: i === 4 ? null : [5, 6, 4, 6, 5, 6][i]!, energy: [4, 4, 3, 4, 4, 4][i]!, sleep: [4, 3, 4, 4, 5, 4][i]! })));
  const meta: ClipMeta = { stroke: "freestyle", distance: 100, course: "lcm", view: "side_above", direction: "left_to_right", modes: ["start", "underwater", "stroke"], hasStartSignal: true, has15m: true, hasWallMarks: true, hasSyncedTiming: false, playback: "normal", trimStart: null, trimEnd: null };
  const yes = (a: "yes" | "no" | "partly") => ({ answer: a, source: "person" as const });
  for (const [name, title, ago, checklist] of [["start-a", "Start, October (drawn sample)", 62, { start_set: yes("yes"), start_line: yes("yes"), streamline: yes("partly"), kick_chest: yes("yes"), breakout_stroke: yes("no"), reach: yes("yes") }], ["start-b", "Start, this month (drawn sample)", 4, { start_set: yes("yes"), start_line: yes("yes"), streamline: yes("yes"), kick_chest: yes("yes"), breakout_stroke: yes("partly"), reach: yes("yes") }]] as [string, string, number, ChecklistAnswers][]) {
    const { bytes, truth } = await clip(name), id = randomUUID(), key = `${userId}/${id}/original.mp4`; await writeObject(key, bytes, "video/mp4");
    const events: ClipEvent[] = truth.events.map((e: Omit<ClipEvent, "id" | "source">) => ({ ...e, id: randomUUID(), source: "marked" }));
    await db.insert(s.videoUpload).values({ id, userId, title, recordedOn: addDays(today, -ago), storageKey: key, mime: "video/mp4", sizeBytes: bytes.length, status: "queued", meta, synthetic: true });
    const [a] = await db.insert(s.videoAnalysis).values({ userId, videoId: id, events, calibration: { points: truth.calibration, frame: 0 }, checklist, reportedAt: new Date(Date.now() - ago * 86_400_000) }).returning();
    await db.insert(s.job).values({ userId, videoId: id, kind: "process" });
    if (name === "start-b") await db.insert(s.techniquePriority).values({ userId, analysisId: a!.id, title: "The first stroke follows the last kick on some repetitions only.", cue: "Last kick, first pull", drillKey: "breakout_builder" });
  }
  const [profile] = await db.select().from(s.swimmerProfile).where(eq(s.swimmerProfile.userId, userId));
  const plan = await createPlan({ id: userId, email: u!.email, isDemo: true, profile: profile! } satisfies CurrentUser, mon);
  for (const x of await db.select().from(s.trainingSession).where(and(eq(s.trainingSession.userId, userId), lt(s.trainingSession.date, today)))) {
    await db.update(s.trainingSession).set({ status: "completed" }).where(eq(s.trainingSession.id, x.id));
    await db.insert(s.workoutLog).values({ userId, sessionId: x.id, date: x.date, kind: x.kind, status: "completed", minutes: x.minutes, distanceM: x.distanceM, effort: x.kind === "pool" ? 6 : 3 });
  }
  await db.insert(s.coachComment).values({ userId, author: "Coach Dana (sample)", scope: "plan", targetId: plan.id, body: "Good balance this week. Keep the start work short and fresh." });
  return userId;
}
