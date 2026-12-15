import { addDays, monday, weekday, weeksUntil } from "../format";

export interface SessionBlock { name: string; minutes: number; items: string[] }
export type AgeBand = "under13" | "13to17" | "18plus";
export type Level = "beginner" | "developing" | "club" | "advanced";
export type Phase = "base" | "development" | "race" | "taper" | "review";
export interface PlanInput {
  today: string; ageBand: AgeBand; level: Level; strokes: string[]; weeklySessions: number; sessionMinutes: number; sessionDistanceM: number | null;
  availableDays: number[]; restDays: number[]; hasPool: boolean; hasGym: boolean; equipment: string[];
  meet: { id: string; name: string; startsOn: string } | null; priorities: string[]; paused: boolean;
}
export interface GenSession { date: string; kind: "pool" | "dryland"; template: string; title: string; purpose: string; why: string; focus: string; minutes: number; distanceM: number | null; effort: string; blocks: SessionBlock[]; alternatives: string[] }
export interface GenWeek { position: number; startsOn: string; phase: Phase; focus: string; rationale: string; recovery: boolean; sessions: GenSession[] }

export const PHASES: Record<Phase, { name: string; focus: string; about: string }> = {
  base: { name: "Base", focus: "Easy aerobic swimming and clean technique", about: "Steady swimming and skills, so that later work has something to stand on." },
  development: { name: "Development", focus: "Longer quality sets with the same technique", about: "Holding good technique for longer, with a little more pace work." },
  race: { name: "Race preparation", focus: "Starts, turns and race rhythm", about: "Practising the parts of your race at the rhythm you want to hold." },
  taper: { name: "Taper", focus: "Feeling fresh and sharp", about: "Less total swimming, with short touches of race rhythm, so you arrive rested." },
  review: { name: "Review and recover", focus: "Easy swimming and looking back", about: "Easy days after the meet to recover and note what you learned." },
};

/** Phase of the week that starts on `weekStart`. Younger and newer swimmers get a shorter taper and no separate race block until close to the meet. */
export function phaseFor(weekStart: string, meetDate: string | null, i: Pick<PlanInput, "ageBand" | "level">): Phase {
  if (!meetDate) return "base";
  const w = weeksUntil(weekStart, addDays(meetDate, 1));
  if (w <= 0) return "review";
  const young = i.ageBand === "under13" || i.level === "beginner";
  if (w <= (!young && i.level === "advanced" ? 2 : 1)) return "taper";
  if (w <= (young ? 3 : 6)) return "race";
  return w <= (young ? 7 : 12) ? "development" : "base";
}
/** Contiguous phases from today to the meet, for the timeline. */
export function phaseTimeline(today: string, meetDate: string, i: Pick<PlanInput, "ageBand" | "level">) {
  const out: { phase: Phase; start: string; weeks: number }[] = [];
  for (let w = monday(today), n = 0; n < 60; w = addDays(w, 7), n++) {
    const p = phaseFor(w, meetDate, i), last = out.at(-1);
    if (last?.phase === p) last.weeks++; else out.push({ phase: p, start: w, weeks: 1 });
    if (p === "review") break;
  }
  return out;
}

const STROKE_FOCUS: Record<string, string[]> = {
  freestyle: ["reach before the catch", "a high elbow at the catch", "an even rhythm on both sides"],
  backstroke: ["a steady head", "little finger first at entry", "steady rotation from the hips"],
  breaststroke: ["a quick recovery into a long line", "heels up narrow, then snap", "timing: pull, breathe, kick, glide"],
  butterfly: ["a low breath", "two kicks for every stroke", "soft hands at entry"],
  im: ["clean changes between strokes", "a calm first 50", "a strong breaststroke leg"],
};
const SKILLS: Record<string, string> = { streamline_glide: "streamline off every wall", vertical_dolphin: "steady underwater kicks", breakout_builder: "joining the last kick to the first stroke", front_scull: "a high elbow at the catch", flip_and_freeze: "an early streamline in the turn", snorkel_swim: "a steady head", fist_swim: "pressing straight back" };

interface Template { title: string; purpose: string; effort: string; main: (c: Ctx) => string[]; skill: (c: Ctx) => string[]; why: Partial<Record<Phase, string>> & { any: string }; hard?: boolean }
interface Ctx { i: PlanInput; stroke: string; mainMin: number; mainM: number | null; rep: number; rest: number; focus: string }
const set = (c: Ctx, dist: number, effort: string, rest = c.rest, share = 1) => {
  const unit = `${dist} m`;
  return c.mainM ? `${Math.max(2, Math.round((c.mainM * share) / dist))} x ${unit}, ${effort}, ${rest} s rest` : `Repeat ${unit}, ${effort}, ${rest} s rest, for ${Math.max(5, Math.round((c.mainMin * share) / 5) * 5)} minutes`;
};
const T: Record<string, Template> = {
  endurance: { title: "Steady aerobic swim", purpose: "Build the engine while technique stays tidy.", effort: "Easy to moderate. You could say a short sentence at the wall.",
    main: (c) => [set(c, c.rep, "steady and even"), "Count your strokes on every fourth repeat and try to keep the number the same"],
    skill: (c) => [`4 x 25 m drill and swim with ${c.focus}`], why: { any: "Steady swimming supports everything else in the week.", taper: "A little easy swimming keeps your feel for the water." } },
  technique: { title: "Technique focus", purpose: "Change one thing and keep it.", effort: "Easy. Quality first, with full rest.",
    main: (c) => [set(c, 25, `thinking only about ${c.focus}`, 20, 0.5), set(c, 50, "easy swim, keeping the same feeling", 20, 0.5)],
    skill: (c) => [`6 x 25 m drill for ${c.focus}`, "Film two lengths from the side if someone can help"], why: { any: "One clear technical point is easier to keep than five." } },
  skills: { title: "Starts, turns and underwaters", purpose: "Practise the parts of a race that are not swimming.", effort: "Short and sharp, with plenty of rest.",
    main: (c) => ["6 x flag to flag through a turn, fast in and out, 45 s rest", "6 x push-off to breakout, 45 s rest", c.i.ageBand === "under13" || c.i.level === "beginner" ? "Dives only with your coach watching" : "4 x start to 15 m if a coach is watching and the water is deep enough, full rest"],
    skill: () => ["6 x streamline push and glide", "Breathe whenever you need to. Never practise long breath-holds"], why: { any: "Starts and turns improve with short, fresh practice.", race: "With the meet closer, starts and turns get their own session." } },
  quality: { title: "Controlled pace set", purpose: "Hold good technique while working a little harder.", effort: "Moderate to strong, in control. Stop the set if technique falls apart.", hard: true,
    main: (c) => [set(c, c.rep, "strong but even", c.rest + 10), "The last repeat should look like the first"],
    skill: (c) => [`4 x 25 m, building speed, thinking about ${c.focus}`], why: { any: "Controlled work teaches you to hold your stroke when you are tired.", development: "This phase adds a little more time at a strong, controlled effort." } },
  race: { title: "Race rhythm", purpose: "Learn the rhythm you want on race day.", effort: "Race rhythm for short distances, with long rest.", hard: true,
    main: (c) => [set(c, 25, "at the rhythm you want to race at", c.rest + 30, 0.4), set(c, 50, "easy", 30, 0.6), "Practise your finish: last five metres with your head down"],
    skill: () => ["4 x 15 m fast off the wall, 45 s rest"], why: { any: "Short race-rhythm swims with long rest let you practise speed without wearing you down.", race: "This phase makes race rhythm feel familiar.", taper: "A few short fast swims keep you sharp while total work drops." } },
  easy: { title: "Easy swim", purpose: "Recover and enjoy the water.", effort: "Very easy.", main: (c) => [set(c, 50, "easy, any stroke", 20)], skill: () => ["6 x 25 m, your choice of drill"], why: { any: "Easy days let the harder days work.", review: "After a meet, easy swimming helps you recover before you plan again." } },
};
const ORDER: Record<Phase, string[]> = {
  base: ["technique", "endurance", "skills", "endurance", "technique", "quality", "easy"],
  development: ["technique", "quality", "endurance", "skills", "quality", "endurance", "easy"],
  race: ["skills", "race", "endurance", "technique", "quality", "easy", "endurance"],
  taper: ["technique", "race", "easy", "skills", "easy"], review: ["easy", "technique", "easy"],
};

/** Choose training days from what the swimmer already does. Never adds a session, and always leaves at least one full day off. */
export function pickDays(i: PlanInput) {
  const free = i.availableDays.filter((d) => !i.restDays.includes(d)).sort((a, b) => a - b);
  const max = Math.min(i.weeklySessions, free.length, 6);
  if (max <= 0) return [];
  return Array.from({ length: max }, (_, k) => free[Math.floor((k * free.length) / max)]!);
}

export function buildSession(template: string, date: string, phase: Phase, minutes: number, distanceM: number | null, i: PlanInput, seed: number): GenSession {
  const t = T[template] ?? T.easy!, stroke = i.strokes.length ? i.strokes[seed % i.strokes.length]! : "freestyle";
  const fromVideo = SKILLS[i.priorities[seed % Math.max(1, i.priorities.length)] ?? ""];
  const focus = fromVideo ?? STROKE_FOCUS[stroke]?.[seed % 3] ?? "a long line";
  const warm = Math.max(5, Math.round(minutes * 0.2)), skill = Math.max(5, Math.round(minutes * 0.2)), cool = Math.max(5, Math.round(minutes * 0.1)), mainMin = Math.max(5, minutes - warm - skill - cool);
  const mainM = distanceM ? Math.round((distanceM * 0.5) / 50) * 50 : null;
  const rep = { beginner: 25, developing: 50, club: 100, advanced: 100 }[i.level], rest = { beginner: 30, developing: 20, club: 15, advanced: 15 }[i.level];
  const c: Ctx = { i, stroke, mainMin, mainM, rep, rest, focus };
  const blocks: SessionBlock[] = [
    { name: "Warm-up", minutes: warm, items: ["Easy swim, any stroke", "Finish with 4 x 25 m, each a little smoother than the last"] },
    { name: "Skill work", minutes: skill, items: t.skill(c) }, { name: "Main set", minutes: mainMin, items: t.main(c) },
    { name: "Cool-down", minutes: cool, items: ["Easy swim until your breathing is calm"] }];
  return { date, kind: "pool", template, title: t.title, purpose: t.purpose, effort: t.effort, focus: `${focus.charAt(0).toUpperCase()}${focus.slice(1)}`, minutes, distanceM, blocks,
    why: `${t.why[phase] ?? t.why.any}${fromVideo ? ` The focus comes from your latest video review.` : ""}`,
    alternatives: [`Only ${Math.max(20, Math.round(minutes / 2 / 5) * 5)} minutes? Do the warm-up and skill work, then half of the main set.`, "No pool today? Do the mobility session, or rest. You do not need to make it up later."] };
}
function dryland(date: string, i: PlanInput, recovery: boolean): GenSession {
  const minor = i.ageBand !== "18plus", minutes = recovery || i.ageBand === "under13" ? 20 : 30, reps = i.ageBand === "under13" ? "6 to 8" : "8 to 10";
  return { date, kind: "dryland", template: "dryland", title: "Mobility and stability", purpose: "Move well and hold a strong body line.", focus: "Slow, tidy movement", minutes, distanceM: null,
    effort: "Easy to moderate. Finish every set feeling that you could do several more.",
    why: "Shoulder control and a steady trunk support your body line in the water.",
    blocks: [
      { name: "Mobility", minutes: Math.round(minutes * 0.3), items: ["Arm circles and shoulder blade slides, 10 each", "Upper-back rotations on hands and knees, 6 each side", "Ankle rocks, 10 each side"] },
      { name: "Stability and strength", minutes: Math.round(minutes * 0.5), items: [`2 rounds, slow: bodyweight squats x ${reps}`, i.hasGym || i.equipment.includes("bands") ? `Light band rows x ${reps}` : `Lying Y and T arm raises x ${reps}`, "Front plank, 15 to 25 s", "Dead bug x 6 each side", "Single-leg balance, 20 s each side"] },
      { name: "Finish", minutes: Math.round(minutes * 0.2), items: ["Easy stretching and slow breathing"] }],
    alternatives: ["Nothing here needs equipment. Use a towel on the floor if you have no mat.", ...(minor ? ["Do this with a qualified adult nearby, and ask your coach to check your technique first."] : ["Ask a coach to check your technique before you add load."])] };
}

export function generatePlan(i: PlanInput): { startsOn: string; summary: string; weeks: GenWeek[] } {
  if (i.paused) throw new Error("Training is paused");
  const startsOn = monday(i.today), weeks: GenWeek[] = [], days = pickDays(i);
  const minutes = Math.min(i.sessionMinutes, i.ageBand === "under13" ? 75 : i.ageBand === "13to17" ? 120 : 150);
  for (let n = 0; n < 4; n++) {
    const ws = addDays(startsOn, n * 7), phase = phaseFor(ws, i.meet?.startsOn ?? null, i), light = n === 3 && phase !== "taper" && phase !== "review";
    // Volume never exceeds what the swimmer reports today. Recovery, taper and review weeks go below it.
    const load = phase === "taper" ? 0.65 : phase === "review" ? 0.5 : light ? 0.75 : 0.9 + n * 0.05;
    const use = phase === "review" ? days.slice(0, 2) : phase === "taper" && days.length > 3 ? days.slice(0, -1) : days, order = ORDER[phase], sessions: GenSession[] = [];
    let lastHard = -9;
    if (i.hasPool) use.forEach((d, k) => {
      const date = addDays(ws, d); if (i.meet && date >= i.meet.startsOn && date <= addDays(i.meet.startsOn, 1)) return;
      let tpl = order[(k + (phase === "base" || phase === "development" ? n : 0)) % order.length]!;
      if (T[tpl]!.hard && (d - lastHard < 2 || light || (i.meet && Math.abs(weekday(i.meet.startsOn) - d) <= 1 && ws === monday(i.meet.startsOn)))) tpl = "technique";
      if (T[tpl]!.hard && (i.level === "beginner" || i.ageBand === "under13")) tpl = tpl === "race" ? "skills" : "endurance";
      if (T[tpl]!.hard) lastHard = d;
      const min = Math.round((minutes * load) / 5) * 5, m = i.sessionDistanceM ? Math.round((i.sessionDistanceM * load) / 100) * 100 : null;
      sessions.push(buildSession(tpl, date, phase, Math.max(20, min), m, i, n + k));
    });
    const poolDays = new Set(sessions.map((s) => s.date)), free = i.availableDays.filter((d) => !i.restDays.includes(d)), want = phase === "taper" || phase === "review" ? 1 : i.ageBand === "under13" ? 1 : 2;
    // Dryland prefers a free day, and shares a pool day before it would ever use up the last day off.
    const spare = free.filter((d) => !poolDays.has(addDays(ws, d))), room = Math.max(0, 6 - poolDays.size);
    const dd = [...spare.slice(0, room), ...free.filter((d) => poolDays.has(addDays(ws, d)))].slice(0, want);
    for (const d of dd) { const date = addDays(ws, d); if (!i.meet || date < addDays(i.meet.startsOn, -2) || date > addDays(i.meet.startsOn, 1)) sessions.push(dryland(date, i, light)); }
    weeks.push({ position: n, startsOn: ws, phase, recovery: light, focus: light ? "Recover and keep technique sharp" : PHASES[phase].focus, sessions: sessions.filter((s) => s.date >= i.today).sort((a, b) => a.date.localeCompare(b.date)),
      rationale: light ? "Every fourth week is lighter, so your body can catch up with the work." : `${PHASES[phase].about} Planned at about ${Math.round(load * 100)}% of the session length you reported.` });
  }
  return { startsOn, weeks, summary: i.meet ? `Four weeks toward ${i.meet.name}. Phase lengths are a starting point: your age, experience, school and your coach's view all matter.` : "Four weeks of steady training. Add a meet to shape the phases around a date." };
}
