import { addDays, daysBetween } from "../format";
/** A suggested change to one planned session. Load can only stay the same or go down. */
export interface PlanChange { sessionId: string; date: string; title: string; factor: number; swapTo?: "easy" | "technique" }
export interface AdaptInput {
  today: string; sessions: { id: string; date: string; title: string; template: string; kind: string; status: string }[];
  logs: { date: string; status: string; effort: number | null }[]; checkIns: { date: string; energy: number; sleep: number; effort: number | null }[];
  meet: { name: string; startsOn: string } | null; currentPhase: string | null;
}
export interface Proposal { rule: string; title: string; reason: string; changes: PlanChange[] }
const hard = ["quality", "race"];

export function proposeAdjustments(i: AdaptInput): Proposal[] {
  const out: Proposal[] = [], next = i.sessions.filter((s) => s.date >= i.today && s.status === "planned" && s.kind === "pool").sort((a, b) => a.date.localeCompare(b.date));
  const ease = (s: typeof next, factor: number): PlanChange[] => s.map((x) => ({ sessionId: x.id, date: x.date, title: x.title, factor, ...(hard.includes(x.template) ? { swapTo: "technique" as const } : {}) }));
  const recent = i.checkIns.filter((c) => daysBetween(c.date, i.today) <= 5).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const lowEnergy = recent.filter((c) => c.energy <= 2).length, lowSleep = recent.filter((c) => c.sleep <= 2).length;
  const efforts = i.logs.filter((l) => l.status === "completed" && l.effort && daysBetween(l.date, i.today) <= 7).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3).map((l) => l.effort!);
  const avg = efforts.length === 3 ? efforts.reduce((a, b) => a + b, 0) / 3 : 0;
  if (next.length && (lowEnergy >= 2 || lowSleep >= 2 || avg >= 8)) {
    const why = [lowEnergy >= 2 && `energy was low on ${lowEnergy} of your last ${recent.length} check-ins`, lowSleep >= 2 && `sleep was poor on ${lowSleep} of your last ${recent.length} check-ins`, avg >= 8 && `your last three sessions averaged ${avg.toFixed(0)} out of 10 for effort`].filter(Boolean).join(", and ");
    out.push({ rule: "ease", title: "Make the next two pool sessions lighter", reason: `${why.charAt(0).toUpperCase()}${why.slice(1)}. This suggestion makes the next two sessions about 25% shorter and swaps hard work for technique.`, changes: ease(next.slice(0, 2), 0.75) });
  }
  const missed = i.logs.filter((l) => l.status === "missed" && daysBetween(l.date, i.today) <= 7 && daysBetween(l.date, i.today) >= 0).length;
  if (missed >= 2 && next.length && !out.length) out.push({ rule: "missed", title: "Ease back in after missed sessions", reason: `You missed ${missed} sessions in the last week. There is nothing to make up. This suggestion makes the next session about 15% shorter, then returns to the plan.`, changes: ease(next.slice(0, 1), 0.85) });
  if (i.meet) {
    const d = daysBetween(i.today, i.meet.startsOn), before = next.filter((s) => s.date < i.meet!.startsOn && s.date >= addDays(i.meet!.startsOn, -6));
    if (d > 0 && d <= 10 && before.length && !["taper", "review"].includes(i.currentPhase ?? "")) out.push({ rule: "taper", title: `Freshen up for ${i.meet.name}`, reason: `The meet is ${d} days away and the plan was built before it was added. This suggestion makes sessions in the last six days about 35% shorter. Agree the taper with your coach.`, changes: before.map((x) => ({ sessionId: x.id, date: x.date, title: x.title, factor: 0.65 })) });
  }
  return out;
}
/** Shorten a session and keep its blocks consistent with the new length. */
export function applyChange<S extends { minutes: number; distanceM: number | null; blocks: { name: string; minutes: number; items: string[] }[] }>(s: S, factor: number): S {
  const f = Math.min(1, factor), minutes = Math.max(15, Math.round((s.minutes * f) / 5) * 5), k = minutes / s.minutes;
  return { ...s, minutes, distanceM: s.distanceM ? Math.round((s.distanceM * f) / 100) * 100 : null,
    blocks: s.blocks.map((b) => ({ ...b, minutes: Math.max(3, Math.round(b.minutes * k)), items: b.name === "Main set" && f < 1 ? [`Do about ${Math.round(f * 100)}% of this set`, ...b.items] : b.items })) };
}
