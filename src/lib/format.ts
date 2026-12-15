/** Dates are plain YYYY-MM-DD calendar days. Nothing here depends on the server's time zone. */
export const DAY = 86_400_000;
export const toUtc = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => iso(toUtc(d) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);
/** 0 = Monday */
export const weekday = (d: string) => (new Date(toUtc(d)).getUTCDay() + 6) % 7;
export const monday = (d: string) => addDays(d, -weekday(d));
export const weeksUntil = (from: string, to: string) => Math.max(0, Math.ceil(daysBetween(from, to) / 7));
export const todayIn = (tz?: string) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); } catch { return iso(Date.now()); } };
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const fmtDate = (d: string, o: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) => new Intl.DateTimeFormat("en-GB", { ...o, timeZone: "UTC" }).format(toUtc(d));

/** "1:02.45", "58.3" or "15:01.20" to milliseconds. Returns null when it is not a swim time. */
export function parseTime(s: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,2})(?:[.,](\d{1,2}))?$/.exec(s.trim());
  if (!m || (m[1] && Number(m[2]) > 59)) return null;
  const ms = Number(m[1] ?? 0) * 60_000 + Number(m[2]) * 1000 + Number((m[3] ?? "0").padEnd(2, "0")) * 10;
  return ms > 0 ? ms : null;
}
export function fmtTime(ms: number) {
  const c = Math.round(ms / 10), min = Math.floor(c / 6000), rest = c - min * 6000;
  const s = (rest / 100).toFixed(2); return min ? `${min}:${s.padStart(5, "0")}` : s;
}
export const STROKES: Record<string, string> = { freestyle: "Freestyle", backstroke: "Backstroke", breaststroke: "Breaststroke", butterfly: "Butterfly", im: "Individual medley" };
export const COURSES: Record<string, string> = { lcm: "50 m pool", scm: "25 m pool", scy: "25 yd pool" };
export const eventName = (e: { distance: number; stroke: string }, course?: string | null) => `${e.distance}${course === "scy" ? " yd" : " m"} ${(STROKES[e.stroke] ?? e.stroke).toLowerCase()}`;
export const VALID_EVENTS: Record<string, number[]> = { freestyle: [50, 100, 200, 400, 500, 800, 1000, 1500, 1650], backstroke: [50, 100, 200], breaststroke: [50, 100, 200], butterfly: [50, 100, 200], im: [100, 200, 400] };
