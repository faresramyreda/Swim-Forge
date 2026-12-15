import { z } from "zod";
import { parseTime, VALID_EVENTS } from "./format";
export const course = z.enum(["lcm", "scm", "scy"], "Choose a pool length.");
export const stroke = z.enum(["freestyle", "backstroke", "breaststroke", "butterfly", "im"], "Choose a stroke.");
export const day = z.iso.date("Enter a valid date.").refine((d) => d >= "1950-01-01" && d <= "2100-12-31", "Enter a valid date.");
export const swimTime = z.string().transform((v, c) => { const ms = parseTime(v); if (ms === null) { c.addIssue({ code: "custom", message: "Enter a time like 58.34 or 2:05.10." }); return z.NEVER; } return ms; });
export const timeEntry = z.object({ distance: z.int(), stroke, course, time: swimTime, swumOn: day, meetName: z.string().trim().max(80).optional(), splits: z.array(swimTime).max(60).optional() });
/** Roughly faster than any human has swum, so almost certainly a typing slip. */
const FLOOR: Record<string, number> = { freestyle: 0.19, backstroke: 0.21, breaststroke: 0.235, butterfly: 0.2, im: 0.235 };
export function checkTime(v: { distance: number; stroke: string; course: string; time: number; splits?: number[]; swumOn: string }) {
  if (!VALID_EVENTS[v.stroke]?.includes(v.distance)) return "That distance is not raced in this stroke.";
  const metres = v.course === "scy" ? v.distance * 0.9144 : v.distance;
  if (v.time / 1000 < metres * FLOOR[v.stroke]! * (v.course === "lcm" ? 1.05 : 0.98)) return "That is faster than the world record pace. Check the time.";
  if (v.time > 3_600_000) return "That time is over an hour. Check it.";
  if (v.splits?.length && Math.abs(v.splits.reduce((a, b) => a + b, 0) - v.time) > 100) return "The splits do not add up to the final time.";
  return null;
}
const ALIAS: Record<string, string> = { free: "freestyle", fr: "freestyle", back: "backstroke", bk: "backstroke", breast: "breaststroke", br: "breaststroke", fly: "butterfly", "individual medley": "im", medley: "im" };
const CRS: Record<string, string> = { "50m": "lcm", "25m": "scm", "25yd": "scy", lc: "lcm", sc: "scm", y: "scy", l: "lcm", s: "scm" };
function csvLine(l: string) { const out: string[] = []; let cur = "", quoted = false; for (let i = 0; i < l.length; i++) { const c = l[i]!; if (quoted) { if (c === '"') { if (l[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += c; } else if (c === '"') quoted = true; else if (c === "," || c === ";") { out.push(cur); cur = ""; } else cur += c; } return [...out, cur].map((x) => x.trim()); }
export function parseCsv(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim()).slice(0, 2001), head = csvLine(lines[0] ?? "").map((h) => h.toLowerCase());
  const at = (n: string[]) => head.findIndex((h) => n.includes(h)), ix = { date: at(["date"]), distance: at(["distance"]), stroke: at(["stroke"]), course: at(["course", "pool"]), time: at(["time"]), meet: at(["meet", "competition"]) };
  const rows: z.output<typeof timeEntry>[] = [], errors: string[] = [], missing = (["date", "distance", "stroke", "course", "time"] as const).filter((k) => ix[k] < 0);
  if (missing.length) return { rows, errors: [`The first line needs these columns: date, distance, stroke, course, time. Missing: ${missing.join(", ")}.`] };
  lines.slice(1).forEach((l, n) => {
    const c = csvLine(l), st = c[ix.stroke]?.toLowerCase() ?? "", co = c[ix.course]?.toLowerCase().replace(/\s/g, "") ?? "";
    const p = timeEntry.safeParse({ distance: Number(c[ix.distance]), stroke: ALIAS[st] ?? st, course: CRS[co] ?? co, time: c[ix.time] ?? "", swumOn: c[ix.date], meetName: ix.meet >= 0 ? c[ix.meet] : undefined });
    const e = p.success ? checkTime(p.data) : p.error.issues[0]!.message; if (p.success && !e) rows.push(p.data); else if (errors.length < 20) errors.push(`Line ${n + 2}: ${e}`);
  });
  return { rows, errors };
}
export const meetForm = z.object({ name: z.string().trim().min(1, "Enter the meet name.").max(100), startsOn: day, course, notes: z.string().trim().max(1000).optional(), events: z.array(z.object({ distance: z.int(), stroke, target: z.union([z.literal("").transform(() => null), swimTime]).nullable() })).max(20) });
export const goalForm = z.object({ horizon: z.enum(["long", "season", "process"]), title: z.string().trim().min(3, "Describe the goal in a few words.").max(160), distance: z.int().nullable(), stroke: stroke.nullable(), course: course.nullable(), target: z.union([z.literal("").transform(() => null), swimTime]).nullable(), targetDate: z.union([z.literal("").transform(() => null), day]).nullable(), meetId: z.uuid().nullable(), processAreas: z.array(z.string().max(40)).max(8), notes: z.string().trim().max(1000).optional() });
