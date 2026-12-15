import { and, asc, desc, eq, gte, inArray, lt, lte, sql as q } from "drizzle-orm";
import { db, schema as s } from "@/db";
import type { CurrentUser } from "./auth";
import { consents, isMinor, newToken, sha } from "./auth";
import { ApiError } from "./api";
import { addDays, daysBetween, monday } from "./format";
import { proposeAdjustments } from "./plan/adapt";
import { generatePlan, type PlanInput } from "./plan/generate";
import { buildReport } from "./video/report";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;
export async function ensureEvent(tx: Tx, userId: string, distance: number, stroke: string) {
  const [e] = await tx.insert(s.event).values({ userId, distance, stroke }).onConflictDoUpdate({ target: [s.event.userId, s.event.distance, s.event.stroke], set: { distance } }).returning();
  return e!;
}
export const events = (userId: string) => db.select().from(s.event).where(eq(s.event.userId, userId)).orderBy(asc(s.event.stroke), asc(s.event.distance));
export const times = (userId: string) => db.query.personalBest.findMany({ where: eq(s.personalBest.userId, userId), with: { event: true }, orderBy: [asc(s.personalBest.swumOn), asc(s.personalBest.createdAt)] });
export type SwimTime = Awaited<ReturnType<typeof times>>[number];
export function bests(rows: SwimTime[]) {
  const m = new Map<string, { best: SwimTime; history: SwimTime[] }>();
  for (const r of rows) { const k = `${r.eventId}:${r.course}`, x = m.get(k); if (!x) m.set(k, { best: r, history: [r] }); else { x.history.push(r); if (r.timeMs < x.best.timeMs) x.best = r; } }
  return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.best.event.stroke.localeCompare(b.best.event.stroke) || a.best.event.distance - b.best.event.distance);
}
export const meets = (userId: string) => db.query.meet.findMany({ where: eq(s.meet.userId, userId), with: { events: { with: { event: true } } }, orderBy: [asc(s.meet.startsOn)] });
export const goals = (userId: string) => db.query.goal.findMany({ where: eq(s.goal.userId, userId), with: { event: true, meet: true }, orderBy: [desc(s.goal.createdAt)] });
export const priorities = (userId: string) => db.query.techniquePriority.findMany({ where: eq(s.techniquePriority.userId, userId), with: { drill: true }, orderBy: [desc(s.techniquePriority.createdAt)], limit: 30 });

export async function activePlan(userId: string) {
  const p = await db.query.trainingPlan.findFirst({ where: and(eq(s.trainingPlan.userId, userId), eq(s.trainingPlan.active, true)), with: { meet: true, weeks: { with: { sessions: true }, orderBy: (w, o) => [o.asc(w.position)] } }, orderBy: [desc(s.trainingPlan.createdAt)] });
  p?.weeks.forEach((w) => w.sessions.sort((a, b) => a.date.localeCompare(b.date) || b.kind.localeCompare(a.kind)));
  return p ?? null;
}
export type Plan = NonNullable<Awaited<ReturnType<typeof activePlan>>>;
export async function guardianOk(user: CurrentUser) { return !isMinor(user.profile) || (await consents(user.id)).guardian?.granted === true; }
export async function needGuardian(user: CurrentUser) { if (!(await guardianOk(user))) throw new ApiError(403, "A parent or guardian needs to approve this account first. You can create their link in Settings."); }

export async function createPlan(user: CurrentUser, today: string) {
  const p = user.profile;
  await needGuardian(user);
  if (p.trainingPausedAt) throw new ApiError(409, "Training is paused after your check-in. Resume it first, when you are ready.");
  const missing = [!p.ageBand && "age range", !p.level && "training level", !p.weeklySessions && "weekly sessions", !p.sessionMinutes && "session length", !p.availableDays.length && "available days"].filter(Boolean);
  if (missing.length) throw new ApiError(422, `Add these to your profile first: ${missing.join(", ")}.`);
  const old = await activePlan(user.id);
  if (old?.lockedAt) throw new ApiError(409, "This plan is locked. Unlock it before you make a new one.");
  const [next] = (await meets(user.id)).filter((m) => daysBetween(today, m.startsOn) >= -7);
  const prio = (await priorities(user.id)).filter((x) => x.status === "active" && x.drillKey).map((x) => x.drillKey!);
  const input: PlanInput = { today, ageBand: p.ageBand!, level: p.level!, strokes: p.strokes.filter((x) => x), weeklySessions: p.weeklySessions!, sessionMinutes: p.sessionMinutes!, sessionDistanceM: p.sessionDistanceM,
    availableDays: p.availableDays, restDays: p.restDays, hasPool: p.hasPool !== false, hasGym: !!p.hasGym, equipment: p.equipment, meet: next ?? null, priorities: prio, paused: false };
  const gen = generatePlan(input);
  return db.transaction(async (tx) => {
    await tx.update(s.trainingPlan).set({ active: false }).where(eq(s.trainingPlan.userId, user.id));
    // Every calendar day belongs to one plan. Unstarted future sessions go, and this week's past and logged ones move across.
    await tx.delete(s.trainingSession).where(and(eq(s.trainingSession.userId, user.id), gte(s.trainingSession.date, today), eq(s.trainingSession.status, "planned")));
    const kept = await tx.select({ id: s.trainingSession.id, date: s.trainingSession.date, kind: s.trainingSession.kind }).from(s.trainingSession).where(and(eq(s.trainingSession.userId, user.id), gte(s.trainingSession.date, gen.startsOn)));
    const [plan] = await tx.insert(s.trainingPlan).values({ userId: user.id, meetId: next?.id ?? null, startsOn: gen.startsOn, summary: gen.summary }).returning();
    for (const { sessions, ...w } of gen.weeks) {
      const [week] = await tx.insert(s.trainingWeek).values({ ...w, planId: plan!.id }).returning();
      const own = kept.filter((k) => k.date >= w.startsOn && k.date < addDays(w.startsOn, 7)), fresh = sessions.filter((x) => !own.some((k) => k.date === x.date && k.kind === x.kind));
      if (own.length) await tx.update(s.trainingSession).set({ weekId: week!.id }).where(inArray(s.trainingSession.id, own.map((k) => k.id)));
      if (fresh.length) await tx.insert(s.trainingSession).values(fresh.map((x) => ({ ...x, userId: user.id, weekId: week!.id })));
    }
    return plan!;
  });
}

export async function refreshProposals(userId: string, today: string) {
  const plan = await activePlan(userId); if (!plan) return;
  const since = addDays(today, -14);
  const [logs, checkIns, ms, recent] = await Promise.all([
    db.select().from(s.workoutLog).where(and(eq(s.workoutLog.userId, userId), gte(s.workoutLog.date, since))),
    db.select().from(s.dailyCheckIn).where(and(eq(s.dailyCheckIn.userId, userId), gte(s.dailyCheckIn.date, since))), meets(userId),
    db.select().from(s.planAdjustment).where(and(eq(s.planAdjustment.userId, userId), eq(s.planAdjustment.planId, plan.id), gte(s.planAdjustment.createdAt, new Date(Date.now() - 5 * 86_400_000)))),
  ]);
  const found = proposeAdjustments({ today, sessions: plan.weeks.flatMap((w) => w.sessions), logs, checkIns, meet: ms.find((m) => m.startsOn > today) ?? null, currentPhase: plan.weeks.find((w) => w.startsOn === monday(today))?.phase ?? null });
  const fresh = found.filter((f) => !recent.some((r) => r.rule === f.rule));
  if (fresh.length) await db.insert(s.planAdjustment).values(fresh.map((f) => ({ ...f, userId, planId: plan.id })));
}
export const openProposals = (userId: string, planId: string) => db.select().from(s.planAdjustment).where(and(eq(s.planAdjustment.userId, userId), eq(s.planAdjustment.planId, planId), eq(s.planAdjustment.status, "proposed"))).orderBy(desc(s.planAdjustment.createdAt));

export async function weekStats(userId: string, weekStart: string) {
  const end = addDays(weekStart, 7);
  const [ses, logs, checks] = await Promise.all([
    db.select({ status: s.trainingSession.status }).from(s.trainingSession).where(and(eq(s.trainingSession.userId, userId), gte(s.trainingSession.date, weekStart), lt(s.trainingSession.date, end))),
    db.select().from(s.workoutLog).where(and(eq(s.workoutLog.userId, userId), gte(s.workoutLog.date, weekStart), lt(s.workoutLog.date, end))),
    db.select().from(s.dailyCheckIn).where(and(eq(s.dailyCheckIn.userId, userId), gte(s.dailyCheckIn.date, weekStart), lt(s.dailyCheckIn.date, end))),
  ]);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null), d = logs.flatMap((l) => (l.distanceM ? [l.distanceM] : []));
  return { planned: ses.length, completed: logs.filter((l) => l.status === "completed").length, distanceM: d.length ? d.reduce((a, b) => a + b, 0) : null, energy: avg(checks.map((c) => c.energy)), sleep: avg(checks.map((c) => c.sleep)), checkIns: checks.length };
}
export async function consistency(userId: string, today: string, weeks = 8) {
  const from = addDays(monday(today), -7 * (weeks - 1));
  const [reviews, logs, ses] = await Promise.all([
    db.select().from(s.weeklyReview).where(and(eq(s.weeklyReview.userId, userId), gte(s.weeklyReview.weekStart, from))),
    db.select().from(s.workoutLog).where(and(eq(s.workoutLog.userId, userId), gte(s.workoutLog.date, from), lte(s.workoutLog.date, today))),
    db.select({ date: s.trainingSession.date }).from(s.trainingSession).where(and(eq(s.trainingSession.userId, userId), gte(s.trainingSession.date, from))),
  ]);
  return Array.from({ length: weeks }, (_, i) => { const w = addDays(from, i * 7), inW = (d: string) => monday(d) === w;
    return { week: w, completed: logs.filter((l) => l.status === "completed" && inW(l.date)).length, planned: reviews.find((r) => r.weekStart === w)?.planned ?? ses.filter((x) => inW(x.date)).length }; });
}

export async function createShare(userId: string, v: { kind: "coach" | "guardian"; scope?: "plan" | "report"; targetId?: string; label?: string; days: number }) {
  const token = newToken();
  const [row] = await db.insert(s.shareLink).values({ userId, tokenHash: sha(token), kind: v.kind, scope: v.scope ?? null, targetId: v.targetId ?? null, label: v.label ?? null, expiresAt: new Date(Date.now() + v.days * 86_400_000) }).returning();
  return { id: row!.id, path: `/${v.kind === "coach" ? "shared" : "guardian"}/${token}`, expiresAt: row!.expiresAt };
}
export async function resolveShare(token: string, kind: "coach" | "guardian") {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const row = await db.query.shareLink.findFirst({ where: and(eq(s.shareLink.tokenHash, sha(token)), eq(s.shareLink.kind, kind), gte(s.shareLink.expiresAt, new Date())) });
  return row && !row.revokedAt ? row : null;
}

export const video = (userId: string, id: string) => db.query.videoUpload.findFirst({ where: and(eq(s.videoUpload.id, id), eq(s.videoUpload.userId, userId)), with: { analysis: true, jobs: { orderBy: (j, o) => [o.desc(j.createdAt)], limit: 5 } } });
export const videos = (userId: string) => db.query.videoUpload.findMany({ where: eq(s.videoUpload.userId, userId), with: { analysis: { columns: { id: true, reportedAt: true } }, jobs: { orderBy: (j, o) => [o.desc(j.createdAt)], limit: 1 } }, orderBy: [desc(s.videoUpload.createdAt)] });
export type Video = NonNullable<Awaited<ReturnType<typeof video>>>;
export const reportFor = (v: Pick<Video, "meta" | "analysis">) => buildReport({ meta: v.meta, events: v.analysis?.events ?? [], auto: v.analysis?.auto ?? null, calibration: v.analysis?.calibration ?? null, checklist: v.analysis?.checklist ?? {} });
export async function reportedVideos(userId: string) {
  const ids = await db.select({ id: s.videoAnalysis.videoId }).from(s.videoAnalysis).where(and(eq(s.videoAnalysis.userId, userId), q`${s.videoAnalysis.reportedAt} is not null`));
  if (!ids.length) return [];
  const rows = await db.query.videoUpload.findMany({ where: inArray(s.videoUpload.id, ids.map((i) => i.id)), with: { analysis: true, jobs: { limit: 1 } }, orderBy: [asc(s.videoUpload.recordedOn), asc(s.videoUpload.createdAt)] });
  return rows.map((v) => ({ video: v, report: reportFor(v) }));
}
export async function removeVideo(tx: Tx, v: { id: string; storageKey: string; proxyKey: string | null; posterKey: string | null }) {
  const keys = [v.storageKey, v.proxyKey, v.posterKey].filter((k): k is string => !!k);
  await tx.insert(s.storageDeletion).values(keys.map((key) => ({ key }))).onConflictDoNothing();
  await tx.delete(s.videoUpload).where(eq(s.videoUpload.id, v.id));
}
