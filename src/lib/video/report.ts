import { drillByKey, type Drill } from "../drills";
import { CHECKLIST, MODE_INFO, VIEW_NAMES, type CheckItem } from "./checklist";
import { EVENT_INFO, measure, timingProblem } from "./measure";
import type { AutoResult, Calibration, ChecklistAnswers, ClipEvent, ClipMeta, Confidence, Metric } from "./types";

export interface Priority { title: string; why: string; cue: string; drill: Drill | null; confidence: Confidence; basis: string }
export interface Report {
  quality: { verdict: "good" | "limited" | "poor"; lines: string[] };
  timeline: { id: string; label: string; t: number; frame: number; source: ClipEvent["source"] }[];
  metrics: Metric[]; observations: { text: string; source: "person" | "ai" }[]; strengths: string[]; priorities: Priority[];
  catchScore: { value: number; max: number; seen: number; rubric: string } | null; nextFocus: string | null; limitations: string[];
}
export const itemsFor = (meta: ClipMeta): CheckItem[] => CHECKLIST.filter((i) => (meta.modes.includes("race") || meta.modes.includes(i.mode))
  && !(i.mode === "turn" && i.key === "turn_feet" && ["breaststroke", "butterfly"].includes(meta.stroke)));
export const viewSupports = (i: CheckItem, meta: ClipMeta) => i.views.includes(meta.view);

export function buildReport(a: { events: ClipEvent[]; meta: ClipMeta; auto: AutoResult | null; calibration: Calibration | null; checklist: ChecklistAnswers }): Report {
  const { events, meta, auto, calibration, checklist } = a;
  const metrics = measure(events, meta, auto, calibration), timing = timingProblem(auto, meta);
  const items = itemsFor(meta), lines: string[] = [], limitations: string[] = [];
  if (auto) {
    const p = auto.probe;
    lines.push(`${p.width} x ${p.height}, ${p.measuredFps.toFixed(p.measuredFps % 1 > 0.05 && p.measuredFps % 1 < 0.95 ? 2 : 0)} frames per second read from the file's timestamps. One frame is ${(1000 / p.measuredFps).toFixed(0)} ms.`);
    lines.push(p.vfr ? "The frame rate varies. Times use each frame's own timestamp, so confidence is capped at medium." : "Frame spacing is even.");
    lines.push(auto.quality.cameraStable ? "The camera is steady." : "The camera moves during the clip.");
    lines.push(...auto.quality.notes);
    if (p.measuredFps < 50) limitations.push(`At ${p.measuredFps.toFixed(0)} frames per second, each mark can be up to ${(1000 / p.measuredFps).toFixed(0)} ms off. Film at 60 or more for starts and turns.`);
    if (!auto.quality.cameraStable) limitations.push("The camera moves, so distances cannot come from one calibration.");
  }
  if (timing) limitations.push(timing);
  if (!calibration?.points.length) limitations.push("No pool references are calibrated, so distances are limited to what can be read off a marking.");
  if (!meta.hasStartSignal && (meta.modes.includes("start") || meta.modes.includes("race"))) limitations.push("There is no start signal, so reaction time and 15 m time are unavailable.");
  const hidden = items.filter((i) => !viewSupports(i, meta) || checklist[i.key]?.answer === "unseen");
  if (hidden.length) limitations.push(`${hidden.length} technique point${hidden.length > 1 ? "s" : ""} cannot be judged from this ${VIEW_NAMES[meta.view].toLowerCase()} view.`);
  limitations.push("One camera angle never shows everything. Water distortion and splash can hide detail, and video cannot measure force.");

  const seen = items.filter((i) => { const x = checklist[i.key]?.answer; return x && x !== "unseen" && viewSupports(i, meta); });
  const observations = seen.map((i) => { const c = checklist[i.key]!; return { source: c.source, text: c.answer === "yes" ? i.good : c.answer === "partly" ? `Seen on some repetitions only: ${i.text.charAt(0).toLowerCase()}${i.text.slice(1)}.` : i.issue }; });
  const strengths = seen.filter((i) => checklist[i.key]!.answer === "yes").map((i) => i.good);
  const get = (k: string) => metrics.find((m) => m.key === k && m.value != null);
  const cons = get("consistency");
  if (cons && cons.value! + (cons.uncertainty ?? 0) < 5) strengths.push(`Stroke timing is steady: cycles vary by ${cons.value}%.`);

  const pr: (Priority & { w: number })[] = seen.filter((i) => checklist[i.key]!.answer !== "yes").map((i) => {
    const c = checklist[i.key]!, half = c.answer === "partly";
    return { w: i.weight * (half ? 0.6 : 1), title: half ? `On some repetitions: ${i.issue.charAt(0).toLowerCase()}${i.issue.slice(1)}` : i.issue, why: i.why, cue: i.cue, drill: drillByKey(i.drill) ?? null, confidence: c.source === "ai" ? "low" : "medium", basis: c.source === "ai" ? "Suggested by an AI model from still frames and not yet confirmed by a person." : "Marked by a person reviewing the clip." };
  });
  for (const m of metrics) {
    if (m.value == null) continue;
    if (m.key.startsWith("uw_dist_") && m.value > 15 && meta.stroke !== "breaststroke") pr.push({ w: 20, title: `The ${m.label.toLowerCase()} reads ${m.value} m, past the 15 m mark.`, why: "In freestyle, backstroke and butterfly races the head must break the surface by 15 m, so a later breakout risks a disqualification.", cue: "Up before the marker", drill: drillByKey("breakout_builder")!, confidence: m.confidence!, basis: `Estimated from the clip, give or take ${m.uncertainty} m. Check it with your coach.` });
    if (m.key === "consistency" && m.value - (m.uncertainty ?? 0) > 8) pr.push({ w: 7.5, title: `Stroke timing varies by ${m.value}% from cycle to cycle.`, why: "An uneven rhythm can make pace harder to hold. Breathing and turns can also cause it, so check where it happens.", cue: "Same beat, every stroke", drill: drillByKey("three_quarter_catch_up")!, confidence: m.confidence!, basis: "Calculated from the marked hand entries." });
    if (m.key.startsWith("kick_tempo_") && m.series && m.series.length >= 3) { const a = m.series, g = a.reduce((x, y) => x + y, 0) / a.length, spread = (Math.max(...a) - Math.min(...a)) / g;
      if (spread > 0.35) pr.push({ w: 7, title: "The underwater kick rhythm is uneven.", why: "Kicks that slow toward the surface may let speed fade before the breakout.", cue: "Same beat to the surface", drill: drillByKey("vertical_dolphin")!, confidence: "low", basis: `The gap between kicks ranges from ${Math.min(...a).toFixed(2)} s to ${Math.max(...a).toFixed(2)} s.` }); }
  }
  pr.sort((x, y) => y.w - x.w);
  const priorities = pr.slice(0, 3).map(({ w: _w, ...p }) => p);

  const rub = items.filter((i) => i.catchRubric), rs = rub.filter((i) => seen.includes(i));
  const catchScore = rs.length >= 3 ? { value: rs.reduce((s, i) => s + ({ yes: 2, partly: 1, no: 0, unseen: 0 })[checklist[i.key]!.answer], 0), max: rs.length * 2, seen: rs.length, rubric: "Each visible catch point scores 2 for yes, 1 for partly and 0 for no. Points that cannot be seen are left out. At least three are needed." } : null;

  const modesOk = meta.modes.some((m) => MODE_INFO[m].views.includes(meta.view));
  if (!modesOk) lines.push(`This ${VIEW_NAMES[meta.view].toLowerCase()} view is not the recommended one for ${meta.modes.map((m) => MODE_INFO[m].name.toLowerCase()).join(" or ")}.`);
  const verdict = !auto ? "limited" : timing || (auto.quality.sharpness < 15 && auto.quality.contrast < 18) ? "poor" : !modesOk || !auto.quality.cameraStable || auto.probe.measuredFps < 50 || auto.probe.vfr ? "limited" : "good";
  return {
    quality: { verdict, lines }, metrics, observations, strengths, priorities, catchScore, limitations,
    timeline: [...events].sort((x, y) => x.t - y.t).map((e) => ({ id: e.id, label: EVENT_INFO[e.type].label, t: e.t, frame: e.frame, source: e.source })),
    nextFocus: priorities[0] ? `${priorities[0].cue}. Use ${priorities[0].drill ? `the ${priorities[0].drill.name.toLowerCase()} drill` : "one drill"}, then film the same view again.` : null,
  };
}

export function compareClips(a: { meta: ClipMeta; auto: AutoResult | null; metrics: Metric[] }, b: typeof a) {
  const differences: string[] = [];
  if (a.meta.view !== b.meta.view) differences.push("The camera views are different.");
  if (a.meta.course !== b.meta.course) differences.push("The pool lengths are different.");
  if (a.meta.stroke !== b.meta.stroke) differences.push("The strokes are different.");
  if (a.auto && b.auto) {
    if (Math.abs(a.auto.probe.measuredFps - b.auto.probe.measuredFps) > 5) differences.push("The frame rates are different, so timing precision is not the same.");
    if (a.auto.quality.cameraStable !== b.auto.quality.cameraStable) differences.push("The camera is steady in only one clip.");
  }
  const rows = a.metrics.filter((m) => m.value != null).flatMap((m) => {
    const n = b.metrics.find((x) => x.key === m.key && x.value != null); if (!n) return [];
    const change = Number((n.value! - m.value!).toFixed(2)), noise = Math.hypot(m.uncertainty ?? 0, n.uncertainty ?? 0);
    return [{ key: m.key, label: m.label, unit: m.unit, before: m.value!, after: n.value!, change, noise: Number(noise.toFixed(2)), clear: Math.abs(change) > noise }];
  });
  return { differences, rows };
}
