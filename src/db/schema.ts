import { relations, sql } from "drizzle-orm";
import { bigint, boolean, date, index, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import type { AutoResult, Calibration, ChecklistAnswers, ClipEvent, ClipMeta } from "@/lib/video/types";
import type { SessionBlock } from "@/lib/plan/generate";
import type { PlanChange } from "@/lib/plan/adapt";

const id = () => uuid("id").primaryKey().defaultRandom();
const created = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updated = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date());
const owner = () => uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" });

export const user = pgTable("user", {
  id: id(), email: text("email").notNull().unique(), passwordHash: text("password_hash").notNull(),
  isDemo: boolean("is_demo").notNull().default(false), createdAt: created(),
});
export const authSession = pgTable("auth_session", {
  tokenHash: text("token_hash").primaryKey(), userId: owner(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), createdAt: created(),
}, (t) => [index("auth_session_user").on(t.userId)]);

export const swimmerProfile = pgTable("swimmer_profile", {
  userId: uuid("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull().default(""),
  ageBand: text("age_band", { enum: ["under13", "13to17", "18plus"] }),
  level: text("level", { enum: ["beginner", "developing", "club", "advanced"] }),
  yearsSwimming: integer("years_swimming"),
  strokes: text("strokes").array().notNull().default(sql`'{}'`),
  weeklySessions: integer("weekly_sessions"), sessionMinutes: integer("session_minutes"),
  sessionDistanceM: integer("session_distance_m"),
  hasPool: boolean("has_pool"), hasGym: boolean("has_gym"), hasCoach: boolean("has_coach"),
  equipment: text("equipment").array().notNull().default(sql`'{}'`),
  availableDays: integer("available_days").array().notNull().default(sql`'{}'`),
  restDays: integer("rest_days").array().notNull().default(sql`'{}'`),
  commitments: text("commitments"), aims: text("aims").array().notNull().default(sql`'{}'`),
  heightCm: real("height_cm"), weightKg: real("weight_kg"),
  accessibility: jsonb("accessibility").$type<{ largeText?: boolean; reduceMotion?: boolean }>().notNull().default({}),
  videoRetentionDays: integer("video_retention_days"),
  trainingPausedAt: timestamp("training_paused_at", { withTimezone: true }), pauseReason: text("pause_reason"),
  onboardedAt: timestamp("onboarded_at", { withTimezone: true }), createdAt: created(), updatedAt: updated(),
});
export const event = pgTable("event", {
  id: id(), userId: owner(), distance: integer("distance").notNull(), stroke: text("stroke").notNull(), createdAt: created(),
}, (t) => [uniqueIndex("event_unique").on(t.userId, t.distance, t.stroke)]);
export const meet = pgTable("meet", {
  id: id(), userId: owner(), name: text("name").notNull(), startsOn: date("starts_on").notNull(),
  course: text("course").notNull(), notes: text("notes"), createdAt: created(), updatedAt: updated(),
}, (t) => [index("meet_user").on(t.userId, t.startsOn)]);
export const meetEvent = pgTable("meet_event", {
  id: id(), meetId: uuid("meet_id").notNull().references(() => meet.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull().references(() => event.id, { onDelete: "cascade" }), targetMs: integer("target_ms"),
}, (t) => [uniqueIndex("meet_event_unique").on(t.meetId, t.eventId)]);
/** Every recorded swim. The personal best is the fastest row per event and course, so history is never lost. */
export const personalBest = pgTable("personal_best", {
  id: id(), userId: owner(), eventId: uuid("event_id").notNull().references(() => event.id, { onDelete: "cascade" }),
  course: text("course").notNull(), timeMs: integer("time_ms").notNull(), swumOn: date("swum_on").notNull(),
  splitsMs: integer("splits_ms").array(), meetName: text("meet_name"),
  source: text("source", { enum: ["manual", "csv", "sample"] }).notNull().default("manual"), createdAt: created(),
}, (t) => [index("pb_user").on(t.userId, t.eventId, t.course)]);
export const goal = pgTable("goal", {
  id: id(), userId: owner(), horizon: text("horizon", { enum: ["long", "season", "process"] }).notNull(),
  title: text("title").notNull(), eventId: uuid("event_id").references(() => event.id, { onDelete: "set null" }),
  meetId: uuid("meet_id").references(() => meet.id, { onDelete: "set null" }),
  course: text("course"), targetMs: integer("target_ms"), targetDate: date("target_date"),
  processAreas: text("process_areas").array().notNull().default(sql`'{}'`),
  status: text("status", { enum: ["active", "achieved", "paused"] }).notNull().default("active"),
  notes: text("notes"), createdAt: created(), updatedAt: updated(),
}, (t) => [index("goal_user").on(t.userId)]);

export const trainingPlan = pgTable("training_plan", {
  id: id(), userId: owner(), meetId: uuid("meet_id").references(() => meet.id, { onDelete: "set null" }),
  startsOn: date("starts_on").notNull(), summary: text("summary").notNull(), active: boolean("active").notNull().default(true),
  lockedAt: timestamp("locked_at", { withTimezone: true }), approvedBy: text("approved_by"),
  approvedAt: timestamp("approved_at", { withTimezone: true }), createdAt: created(), updatedAt: updated(),
}, (t) => [index("plan_user").on(t.userId, t.active)]);
export const trainingWeek = pgTable("training_week", {
  id: id(), planId: uuid("plan_id").notNull().references(() => trainingPlan.id, { onDelete: "cascade" }),
  position: integer("position").notNull(), startsOn: date("starts_on").notNull(), phase: text("phase").notNull(),
  focus: text("focus").notNull(), rationale: text("rationale").notNull(), recovery: boolean("recovery").notNull().default(false),
}, (t) => [uniqueIndex("week_position").on(t.planId, t.position)]);
export const trainingSession = pgTable("training_session", {
  id: id(), userId: owner(), weekId: uuid("week_id").notNull().references(() => trainingWeek.id, { onDelete: "cascade" }),
  date: date("date").notNull(), kind: text("kind", { enum: ["pool", "dryland"] }).notNull(), template: text("template").notNull(),
  title: text("title").notNull(), purpose: text("purpose").notNull(), why: text("why").notNull(), focus: text("focus").notNull(),
  minutes: integer("minutes").notNull(), distanceM: integer("distance_m"), effort: text("effort").notNull(),
  blocks: jsonb("blocks").$type<SessionBlock[]>().notNull(), alternatives: jsonb("alternatives").$type<string[]>().notNull(),
  adjustedNote: text("adjusted_note"),
  status: text("status", { enum: ["planned", "completed", "missed"] }).notNull().default("planned"), updatedAt: updated(),
}, (t) => [index("session_user_date").on(t.userId, t.date)]);
export const planAdjustment = pgTable("plan_adjustment", {
  id: id(), userId: owner(), planId: uuid("plan_id").notNull().references(() => trainingPlan.id, { onDelete: "cascade" }),
  rule: text("rule").notNull(), title: text("title").notNull(), reason: text("reason").notNull(),
  changes: jsonb("changes").$type<PlanChange[]>().notNull(),
  status: text("status", { enum: ["proposed", "accepted", "dismissed"] }).notNull().default("proposed"), createdAt: created(),
}, (t) => [index("adjustment_user").on(t.userId, t.status)]);
export const workoutLog = pgTable("workout_log", {
  id: id(), userId: owner(), sessionId: uuid("session_id").references(() => trainingSession.id, { onDelete: "set null" }).unique(),
  date: date("date").notNull(), status: text("status", { enum: ["completed", "missed"] }).notNull(), kind: text("kind").notNull(),
  minutes: integer("minutes"), distanceM: integer("distance_m"), effort: integer("effort"), note: text("note"), createdAt: created(),
}, (t) => [index("log_user_date").on(t.userId, t.date)]);
export const dailyCheckIn = pgTable("daily_check_in", {
  id: id(), userId: owner(), date: date("date").notNull(),
  completed: text("completed", { enum: ["yes", "partly", "no", "rest"] }).notNull(), sessionKind: text("session_kind"), minutes: integer("minutes"),
  effort: integer("effort"), energy: integer("energy").notNull(), sleep: integer("sleep").notNull(),
  symptoms: text("symptoms").array().notNull().default(sql`'{}'`), note: text("note"), createdAt: created(),
}, (t) => [uniqueIndex("checkin_day").on(t.userId, t.date)]);
export const weeklyReview = pgTable("weekly_review", {
  id: id(), userId: owner(), weekStart: date("week_start").notNull(), planned: integer("planned").notNull(), completed: integer("completed").notNull(),
  distanceM: integer("distance_m"), techniqueDone: boolean("technique_done"), wentWell: text("went_well"), priority: text("priority"), createdAt: created(),
}, (t) => [uniqueIndex("review_week").on(t.userId, t.weekStart)]);

export const videoUpload = pgTable("video_upload", {
  id: id(), userId: owner(), title: text("title").notNull(), storageKey: text("storage_key").notNull(), mime: text("mime").notNull(),
  sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
  status: text("status", { enum: ["pending", "queued", "processing", "ready", "failed"] }).notNull().default("pending"),
  meta: jsonb("meta").$type<ClipMeta>().notNull(), recordedOn: date("recorded_on").notNull(), synthetic: boolean("synthetic").notNull().default(false),
  proxyKey: text("proxy_key"), posterKey: text("poster_key"), createdAt: created(), updatedAt: updated(),
}, (t) => [index("video_user").on(t.userId, t.createdAt)]);
export const videoAnalysis = pgTable("video_analysis", {
  id: id(), userId: owner(), videoId: uuid("video_id").notNull().unique().references(() => videoUpload.id, { onDelete: "cascade" }),
  auto: jsonb("auto").$type<AutoResult>(), events: jsonb("events").$type<ClipEvent[]>().notNull().default([]),
  calibration: jsonb("calibration").$type<Calibration>(), checklist: jsonb("checklist").$type<ChecklistAnswers>().notNull().default({}),
  reportedAt: timestamp("reported_at", { withTimezone: true }), createdAt: created(), updatedAt: updated(),
});
/** Durable queue. Workers claim rows with FOR UPDATE SKIP LOCKED, so any number can run side by side. */
export const job = pgTable("job", {
  id: id(), userId: owner(), videoId: uuid("video_id").notNull().references(() => videoUpload.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["process", "refine"] }).notNull(), payload: jsonb("payload").notNull().default({}), result: jsonb("result"),
  status: text("status", { enum: ["queued", "running", "done", "failed"] }).notNull().default("queued"),
  stage: text("stage").notNull().default("Waiting for a worker"), progress: integer("progress").notNull().default(0),
  attempts: integer("attempts").notNull().default(0), maxAttempts: integer("max_attempts").notNull().default(3),
  lockedBy: text("locked_by"), heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
  runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(), error: text("error"), createdAt: created(),
}, (t) => [index("job_claim").on(t.status, t.runAfter), index("job_video").on(t.videoId)]);
/** Objects waiting to be removed from storage. Written in the same transaction as the row delete. */
export const storageDeletion = pgTable("storage_deletion", { key: text("key").primaryKey(), createdAt: created() });

export const drill = pgTable("drill", {
  key: text("key").primaryKey(), name: text("name").notNull(), purpose: text("purpose").notNull(),
  steps: text("steps").array().notNull(), safety: text("safety"),
});
export const techniquePriority = pgTable("technique_priority", {
  id: id(), userId: owner(), analysisId: uuid("analysis_id").references(() => videoAnalysis.id, { onDelete: "set null" }),
  title: text("title").notNull(), cue: text("cue").notNull(), drillKey: text("drill_key").references(() => drill.key),
  status: text("status", { enum: ["active", "done"] }).notNull().default("active"), createdAt: created(),
}, (t) => [index("priority_user").on(t.userId, t.status)]);
export const shareLink = pgTable("share_link", {
  id: id(), userId: owner(), tokenHash: text("token_hash").notNull().unique(), kind: text("kind", { enum: ["coach", "guardian"] }).notNull(),
  scope: text("scope", { enum: ["plan", "report"] }), targetId: uuid("target_id"), label: text("label"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(), revokedAt: timestamp("revoked_at", { withTimezone: true }), createdAt: created(),
}, (t) => [index("share_user").on(t.userId)]);
export const coachComment = pgTable("coach_comment", {
  id: id(), userId: owner(), shareId: uuid("share_id").references(() => shareLink.id, { onDelete: "set null" }),
  author: text("author").notNull(), scope: text("scope", { enum: ["plan", "report"] }).notNull(), targetId: uuid("target_id").notNull(),
  body: text("body").notNull(), createdAt: created(),
}, (t) => [index("comment_user").on(t.userId, t.createdAt)]);
export const notificationPreference = pgTable("notification_preference", {
  userId: uuid("user_id").primaryKey().references(() => user.id, { onDelete: "cascade" }),
  dailyPrompt: boolean("daily_prompt").notNull().default(true), weeklyPrompt: boolean("weekly_prompt").notNull().default(true),
  meetCountdown: boolean("meet_countdown").notNull().default(true),
});
/** Append-only: withdrawing consent adds a row with granted = false. */
export const consentRecord = pgTable("consent_record", {
  id: id(), userId: owner(), kind: text("kind", { enum: ["terms", "guardian", "video_storage", "ai_processing", "model_training"] }).notNull(),
  granted: boolean("granted").notNull(), grantedBy: text("granted_by").notNull(), version: text("version").notNull(), createdAt: created(),
}, (t) => [index("consent_user").on(t.userId, t.kind, t.createdAt)]);
export const chatMessage = pgTable("chat_message", {
  id: id(), userId: owner(), role: text("role", { enum: ["user", "assistant"] }).notNull(), body: text("body").notNull(),
  engine: text("engine"), needsHuman: boolean("needs_human").notNull().default(false), createdAt: created(),
}, (t) => [index("chat_user").on(t.userId, t.createdAt)]);
export const rateLimit = pgTable("rate_limit", {
  key: text("key").primaryKey(), windowStart: timestamp("window_start", { withTimezone: true }).notNull(), count: integer("count").notNull(),
}, (t) => [index("rate_window").on(t.windowStart)]);

export const meetRelations = relations(meet, ({ many }) => ({ events: many(meetEvent) }));
export const meetEventRelations = relations(meetEvent, ({ one }) => ({
  meet: one(meet, { fields: [meetEvent.meetId], references: [meet.id] }), event: one(event, { fields: [meetEvent.eventId], references: [event.id] }),
}));
export const pbRelations = relations(personalBest, ({ one }) => ({ event: one(event, { fields: [personalBest.eventId], references: [event.id] }) }));
export const goalRelations = relations(goal, ({ one }) => ({
  event: one(event, { fields: [goal.eventId], references: [event.id] }), meet: one(meet, { fields: [goal.meetId], references: [meet.id] }),
}));
export const planRelations = relations(trainingPlan, ({ many, one }) => ({ weeks: many(trainingWeek), meet: one(meet, { fields: [trainingPlan.meetId], references: [meet.id] }) }));
export const weekRelations = relations(trainingWeek, ({ one, many }) => ({
  plan: one(trainingPlan, { fields: [trainingWeek.planId], references: [trainingPlan.id] }), sessions: many(trainingSession),
}));
export const sessionRelations = relations(trainingSession, ({ one }) => ({ week: one(trainingWeek, { fields: [trainingSession.weekId], references: [trainingWeek.id] }) }));
export const videoRelations = relations(videoUpload, ({ one, many }) => ({
  analysis: one(videoAnalysis, { fields: [videoUpload.id], references: [videoAnalysis.videoId] }), jobs: many(job),
}));
export const analysisRelations = relations(videoAnalysis, ({ one }) => ({ video: one(videoUpload, { fields: [videoAnalysis.videoId], references: [videoUpload.id] }) }));
export const jobRelations = relations(job, ({ one }) => ({ video: one(videoUpload, { fields: [job.videoId], references: [videoUpload.id] }) }));
export const priorityRelations = relations(techniquePriority, ({ one }) => ({ drill: one(drill, { fields: [techniquePriority.drillKey], references: [drill.key] }) }));
