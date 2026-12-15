import { z } from "zod";
import { EVENT_INFO } from "./measure";
import { CHECKLIST } from "./checklist";
import type { EventType } from "./types";
export const clipMeta = z.object({
  stroke: z.enum(["freestyle", "backstroke", "breaststroke", "butterfly", "im"]), distance: z.int().min(25).max(1650).nullable(), course: z.enum(["lcm", "scm", "scy"]), view: z.enum(["side_above", "side_under", "front", "front_quarter", "behind", "overhead"]),
  direction: z.enum(["left_to_right", "right_to_left", "toward", "away"]), modes: z.array(z.enum(["race", "start", "underwater", "stroke", "head", "turn"])).min(1, "Choose at least one thing to analyse."),
  hasStartSignal: z.boolean(), has15m: z.boolean(), hasWallMarks: z.boolean(), hasSyncedTiming: z.boolean(), playback: z.enum(["normal", "slow", "unknown"]), trimStart: z.number().min(0).max(36000).nullable(), trimEnd: z.number().min(0).max(36000).nullable(),
}).refine((m) => m.trimStart == null || m.trimEnd == null || m.trimEnd - m.trimStart >= 0.5, "The selected part is too short.");
const frac = z.number().min(0).max(1);
export const clipEvent = z.object({ id: z.string().max(40), type: z.enum(Object.keys(EVENT_INFO) as [EventType, ...EventType[]]), t: z.number().min(0), frame: z.int().min(0), x: frac.optional(), y: frac.optional(), readM: z.number().min(0).max(50).optional(), source: z.enum(["marked", "audio", "motion"]) });
export const calibration = z.object({ points: z.array(z.object({ x: frac, y: frac, m: z.number().min(0).max(50) })).max(12), frame: z.int().min(0) });
export const checklist = z.record(z.enum(CHECKLIST.map((c) => c.key) as [string, ...string[]]), z.object({ answer: z.enum(["yes", "partly", "no", "unseen"]), source: z.enum(["person", "ai"]), note: z.string().max(300).optional() }).optional());
