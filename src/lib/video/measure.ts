import type { AutoResult, CalPoint, Calibration, ClipEvent, ClipMeta, Confidence, EventType, Metric } from "./types";

export const EVENT_INFO: Record<EventType, { label: string; rule: string; group: "Start" | "Underwater" | "Stroke" | "Turn"; needsPoint?: boolean }> = {
  start_signal: { label: "Start signal", rule: "The moment the beep begins, or the first frame with the light on.", group: "Start" },
  first_movement: { label: "First movement", rule: "The first frame in which any part of the swimmer moves after the signal.", group: "Start" },
  block_departure: { label: "Feet leave the block", rule: "The first frame in which no foot touches the block.", group: "Start" },
  water_entry: { label: "Water entry", rule: "The first frame in which the fingertips touch the water.", group: "Start" },
  cross_15m: { label: "Head passes 15 m", rule: "The first frame in which the head reaches the 15 m marker.", group: "Start" },
  kick: { label: "Underwater kick", rule: "The bottom of each downward kick.", group: "Underwater" },
  breakout: { label: "Breakout", rule: "The first frame in which the head breaks the surface.", group: "Underwater", needsPoint: true },
  first_stroke: { label: "First surface stroke", rule: "The first hand entry after the breakout.", group: "Underwater" },
  entry_left: { label: "Left hand entry", rule: "The first frame in which the left hand touches the water.", group: "Stroke" },
  entry_right: { label: "Right hand entry", rule: "The first frame in which the right hand touches the water.", group: "Stroke" },
  entry_both: { label: "Hands enter (both)", rule: "Butterfly and breaststroke: the first frame with both hands extended in the water.", group: "Stroke" },
  catch_left: { label: "Left catch", rule: "The frame in which the left hand stops reaching and starts to move backward.", group: "Stroke" },
  catch_right: { label: "Right catch", rule: "The frame in which the right hand stops reaching and starts to move backward.", group: "Stroke" },
  catch_both: { label: "Catch (both)", rule: "Butterfly and breaststroke: the frame in which both hands start to move backward.", group: "Stroke" },
  approach_start: { label: "Head passes 5 m flag", rule: "The head reaches the 5 m reference on the way in.", group: "Turn" },
  last_stroke: { label: "Last stroke in", rule: "The final hand entry before the wall.", group: "Turn" },
  rotation_start: { label: "Rotation starts", rule: "The first frame in which the head drops into the tuck.", group: "Turn" },
  wall_contact: { label: "Wall contact", rule: "The first frame in which the feet (or hands) touch the wall.", group: "Turn" },
  push_off: { label: "Push-off", rule: "The first frame in which the feet leave the wall.", group: "Turn" },
  finish: { label: "Finish touch", rule: "The first frame in which the hand touches the finishing wall.", group: "Turn" },
};

export const alternating = (s: string) => s === "freestyle" || s === "backstroke";
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
export const sd = (a: number[]) => { if (a.length < 2) return 0; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
const r = (v: number, d = 2) => Number(v.toFixed(d));

export function frameTime(auto: AutoResult, frame: number) {
  const i = Math.max(0, Math.min(auto.probe.frames - 1, frame));
  return auto.frameTimes ? auto.frameTimes[i]! : auto.t0 + i / auto.probe.measuredFps;
}
export function nearestFrame(auto: AutoResult, t: number) {
  if (!auto.frameTimes) return Math.max(0, Math.min(auto.probe.frames - 1, Math.round((t - auto.t0) * auto.probe.measuredFps)));
  const a = auto.frameTimes; let lo = 0, hi = a.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m]! < t) lo = m + 1; else hi = m; }
  return lo > 0 && Math.abs(a[lo - 1]! - t) <= Math.abs(a[lo]! - t) ? lo - 1 : lo;
}

/** Why elapsed times in this clip cannot be trusted, or null when they can. */
export function timingProblem(auto: AutoResult | null, meta: ClipMeta): string | null {
  if (!auto) return "The clip has not been processed yet.";
  if (meta.playback === "slow") return "The clip plays in slow motion, so elapsed times do not match real time. Upload the original recording.";
  if (meta.playback === "unknown") return "The playback speed is unknown. Confirm that the clip plays at normal speed, or upload the original.";
  if (auto.quality.slowMotionSuspected) return "The file says it was captured at a higher frame rate than it plays, which points to slow motion. Upload the original recording.";
  if (auto.quality.cuts.length) return "The clip contains an edit or a cut, so time may be missing. Upload one continuous recording.";
  return null;
}

/**
 * Map a position on the swimmer's lane line to metres from the wall.
 * Two references give a straight-line scale. Three or more fit a one-dimensional projective map,
 * m = (a*s + b) / (c*s + 1), which is exact for points on a straight line seen in perspective.
 */
export function fitCalibration(points: CalPoint[]): { at: (x: number, y: number) => { m: number; s: number }; kind: "linear" | "projective"; range: [number, number]; residual: number } | string {
  if (points.length < 2) return "Mark at least two pool references of known distance.";
  const p0 = points[0]!; let far = points[1]!;
  for (const p of points) if (Math.hypot(p.x - p0.x, p.y - p0.y) > Math.hypot(far.x - p0.x, far.y - p0.y)) far = p;
  const dx = far.x - p0.x, dy = far.y - p0.y, len2 = dx * dx + dy * dy;
  if (len2 < 0.01) return "The references are too close together. Choose markings farther apart.";
  const proj = (x: number, y: number) => ((x - p0.x) * dx + (y - p0.y) * dy) / len2;
  const pts = points.map((p) => ({ s: proj(p.x, p.y), m: p.m })).sort((a, b) => a.s - b.s);
  for (let i = 1; i < pts.length; i++) {
    if (pts[i]!.s - pts[i - 1]!.s < 1e-3) return "Two references are in the same place.";
    if (Math.sign(pts[i]!.m - pts[i - 1]!.m) !== Math.sign(pts[1]!.m - pts[0]!.m) || pts[i]!.m === pts[i - 1]!.m) return "The reference distances are out of order. Check each one.";
  }
  let f: (s: number) => number; let kind: "linear" | "projective" = "linear";
  if (pts.length === 2) { const [a, b] = pts as [typeof pts[0], typeof pts[0]]; const k = (b.m - a.m) / (b.s - a.s); f = (s) => a.m + k * (s - a.s); }
  else {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
    for (const p of pts) { const row = [p.s, 1, -p.m * p.s]; for (let i = 0; i < 3; i++) { B[i]! += row[i]! * p.m; for (let j = 0; j < 3; j++) A[i]![j]! += row[i]! * row[j]!; } }
    const c = solve3(A, B); if (!c) return "These references do not give a usable scale. Try different markings.";
    const [a, b, d] = c; f = (s) => (a * s + b) / (d * s + 1); kind = "projective";
    if ([0, 0.5, 1].some((s) => d * s + 1 <= 0.05)) return "These references do not give a usable scale. Try different markings.";
  }
  const residual = Math.max(...pts.map((p) => Math.abs(f(p.s) - p.m)));
  return { at: (x, y) => { const s = proj(x, y); return { m: f(s), s }; }, kind, range: [pts[0]!.s, pts.at(-1)!.s], residual };
}
function solve3(A: number[][], B: number[]): [number, number, number] | null {
  const M = A.map((row, i) => [...row, B[i]!]);
  for (let c = 0; c < 3; c++) {
    let p = c; for (let i = c + 1; i < 3; i++) if (Math.abs(M[i]![c]!) > Math.abs(M[p]![c]!)) p = i;
    if (Math.abs(M[p]![c]!) < 1e-12) return null; [M[c], M[p]] = [M[p]!, M[c]!];
    for (let i = 0; i < 3; i++) if (i !== c) { const k = M[i]![c]! / M[c]![c]!; for (let j = c; j < 4; j++) M[i]![j]! -= k * M[c]![j]!; }
  }
  return [M[0]![3]! / M[0]![0]!, M[1]![3]! / M[1]![1]!, M[2]![3]! / M[2]![2]!];
}

export function measure(events: ClipEvent[], meta: ClipMeta, auto: AutoResult | null, calibration: Calibration | null): Metric[] {
  const evs = [...events].sort((a, b) => a.t - b.t);
  const all = (t: EventType) => evs.filter((e) => e.type === t);
  const first = (t: EventType, after = -Infinity, before = Infinity) => evs.find((e) => e.type === t && e.t >= after && e.t <= before);
  const problem = timingProblem(auto, meta);
  const tick = (frame: number) => auto ? Math.max(frameTime(auto, frame + 1) - frameTime(auto, frame), frameTime(auto, frame) - frameTime(auto, frame - 1), 0.001) : 0.033;
  const unc = (e: ClipEvent) => (e.source === "audio" ? 0.01 : tick(e.frame));
  const wants = (m: ClipMeta["modes"][number]) => meta.modes.includes(m) || meta.modes.includes("race");
  const out: Metric[] = [];

  const conf = (rel: number): Confidence => { const c: Confidence = rel < 0.03 ? "high" : rel < 0.1 ? "medium" : "low"; return c === "high" && auto?.probe.vfr ? "medium" : c; };
  const na = (key: string, group: Metric["group"], label: string, unit: string, reason: string) =>
    out.push({ key, group, label, unit, value: null, uncertainty: null, method: "", status: "unavailable", confidence: null, reason });
  const span = (key: string, group: Metric["group"], label: string, a: ClipEvent | undefined, b: ClipEvent | undefined, method: string, need: string) => {
    if (problem) return na(key, group, label, "s", problem);
    if (!a || !b) return na(key, group, label, "s", need);
    const v = b.t - a.t, u = unc(a) + unc(b);
    if (v <= 0) return na(key, group, label, "s", "The two marks are in the wrong order. Check them on the timeline.");
    out.push({ key, group, label, value: r(v), unit: "s", uncertainty: r(Math.max(u, 0.005), 3), method, status: "measured", confidence: conf(u / v), eventIds: [a.id, b.id] });
  };

  const cal = calibration?.points.length ? fitCalibration(calibration.points) : null;
  const distance = (key: string, label: string, e: ClipEvent | undefined, need: string) => {
    if (!e) return na(key, "underwater", label, "m", need);
    if (cal && typeof cal !== "string" && e.x != null && e.y != null) {
      if (!auto?.quality.cameraStable) return na(key, "underwater", label, "m", "The camera moves during the clip, so one calibration does not hold for every frame. Read the distance off a pool marking, or film from a tripod.");
      const p = cal.at(e.x, e.y), pad = (cal.range[1] - cal.range[0]) * 0.1;
      if (p.s < cal.range[0] - pad || p.s > cal.range[1] + pad) return na(key, "underwater", label, "m", "The breakout is outside the calibrated part of the picture. Add a reference on the far side of it.");
      const q = cal.at(e.x + 0.01, e.y), u = Math.hypot(Math.abs(q.m - p.m), cal.residual, cal.kind === "linear" ? Math.abs(p.m) * 0.05 : 0.1);
      out.push({ key, group: "underwater", label, value: r(Math.abs(p.m), 1), unit: "m", uncertainty: r(Math.max(u, 0.1), 1), status: "estimated", eventIds: [e.id],
        confidence: cal.kind === "projective" && u < 0.5 ? "medium" : "low",
        method: cal.kind === "projective" ? `Head position at breakout, converted to metres with ${calibration!.points.length} pool references and a perspective fit along the lane.` : "Head position at breakout, converted with two pool references. Two references cannot correct for perspective, so treat this as approximate." });
      return;
    }
    if (e.readM != null) return void out.push({ key, group: "underwater", label, value: r(e.readM, 1), unit: "m", uncertainty: 0.5, status: "estimated", confidence: "low", eventIds: [e.id], method: "Read by eye from a visible pool marking at the breakout frame." });
    na(key, "underwater", label, "m", typeof cal === "string" ? cal : "No distance reference yet. Calibrate with two or more pool markings, or read the distance off a marking.");
  };

  const signal = first("start_signal"), move = first("first_movement"), entry = first("water_entry"), turns = all("wall_contact");
  if (wants("start")) {
    if (!meta.hasStartSignal && !signal) {
      na("reaction", "start", "Reaction time", "s", "The clip has no start signal, so reaction time cannot be measured.");
      na("to15", "start", "Start to 15 m", "s", "The clip has no start signal, so a 15 m time cannot be measured.");
    } else {
      const bad = signal && move && !problem && move.t - signal.t < 0.05;
      if (bad) na("reaction", "start", "Reaction time", "s", "The first movement is marked less than 0.05 s after the signal. That is too fast to be a reaction, so check both marks.");
      else span("reaction", "start", "Reaction time", signal, move, "Start signal to the first visible movement of any body part.", "Mark the start signal and the first movement.");
      if (!meta.has15m && !first("cross_15m")) na("to15", "start", "Start to 15 m", "s", "The 15 m marker is not visible in this clip.");
      else span("to15", "start", "Start to 15 m", signal, first("cross_15m"), "Start signal to the frame in which the head reaches the 15 m marker.", "Mark the start signal and the frame where the head passes 15 m.");
    }
    span("block", "start", "Time on the block", signal, first("block_departure"), "Start signal to the first frame with both feet off the block.", "Mark the start signal and the frame where the feet leave the block.");
    span("flight", "start", "Flight time", first("block_departure"), entry, "Feet leaving the block to fingertips touching the water.", "Mark the feet leaving the block and the water entry.");
  }

  if (wants("underwater") || wants("start") || wants("turn")) {
    const starts: { tag: string; name: string; e: ClipEvent }[] = [];
    if (entry) starts.push({ tag: "start", name: "after the start", e: entry });
    all("push_off").forEach((e, i) => starts.push({ tag: `turn${i + 1}`, name: `after turn ${i + 1}`, e }));
    if (!starts.length) na("uw_time", "underwater", "Underwater time", "s", "Mark a water entry or a push-off, then the breakout.");
    starts.forEach(({ tag, name, e }, i) => {
      const stop = starts[i + 1]?.e.t ?? Infinity, b = first("breakout", e.t, stop), from = e.type === "water_entry" ? "Water entry" : "Push-off";
      span(`uw_time_${tag}`, "underwater", `Underwater time ${name}`, e, b, `${from} to the frame in which the head breaks the surface.`, "Mark the breakout.");
      distance(`uw_dist_${tag}`, `Breakout distance ${name}`, b, "Mark the breakout to get a distance.");
      const kicks = all("kick").filter((k) => k.t >= e.t && k.t <= (b?.t ?? stop));
      if (kicks.length) {
        out.push({ key: `kicks_${tag}`, group: "underwater", label: `Visible kicks ${name}`, value: kicks.length, unit: "kicks", uncertainty: null, method: "Count of marked downward kicks before the breakout.", status: "measured", confidence: b ? "high" : "medium", eventIds: kicks.map((k) => k.id) });
        if (kicks.length >= 3) {
          const gaps = kicks.slice(1).map((k, j) => k.t - kicks[j]!.t), g = mean(gaps);
          if (problem) na(`kick_tempo_${tag}`, "underwater", `Kick tempo ${name}`, "kicks/min", problem);
          else out.push({ key: `kick_tempo_${tag}`, group: "underwater", label: `Kick tempo ${name}`, value: r(60 / g, 0), unit: "kicks/min", uncertainty: r((60 / g) * (2 * tick(kicks[0]!.frame) / (g * gaps.length)), 0), method: "60 divided by the average time between marked kicks.", status: "measured", confidence: conf(2 * tick(kicks[0]!.frame) / (g * gaps.length)), series: gaps.map((x) => r(x, 3)) });
        }
      }
      span(`transition_${tag}`, "underwater", `Breakout to first stroke ${name}`, b, first("first_stroke", b?.t ?? Infinity, stop), "Head breaking the surface to the first hand entry.", "Mark the breakout and the first surface stroke.");
    });
  }

  if (wants("stroke")) strokeMetrics();
  if (wants("turn")) {
    if (!turns.length) na("turn", "turn", "Turn duration", "s", "Mark the rotation, wall contact and push-off.");
    turns.forEach((w, i) => {
      const n = i + 1, prev = turns[i - 1]?.t ?? -Infinity, next = turns[i + 1]?.t ?? Infinity;
      const last = (t: EventType) => evs.filter((e) => e.type === t && e.t > prev && e.t <= w.t).at(-1), push = first("push_off", w.t, next);
      span(`turn_in_${n}`, "turn", `Last 5 m into turn ${n}`, last("approach_start"), w, "Head passing the 5 m reference to wall contact.", "Mark the head passing the 5 m reference.");
      span(`turn_rot_${n}`, "turn", `Rotation, turn ${n}`, last("rotation_start"), w, "Head dropping into the tuck to wall contact.", "Mark the start of the rotation.");
      span(`turn_wall_${n}`, "turn", `Time on the wall, turn ${n}`, w, push, "Wall contact to the first frame with the feet off the wall.", "Mark the push-off.");
      span(`turn_${n}`, "turn", `Turn duration ${n}`, last("rotation_start"), push, "Start of the rotation to push-off.", "Mark the start of the rotation and the push-off.");
    });
  }
  return out;

  function strokeMetrics() {
    const alt = alternating(meta.stroke);
    const L = all("entry_left"), R = all("entry_right"), both = all("entry_both");
    const cycles: { v: number; side: string; t: number }[] = [];
    const seg = (a: ClipEvent[], side: string) => a.slice(1).forEach((e, i) => { const v = e.t - a[i]!.t; if (v < 4) cycles.push({ v, side, t: e.t }); });
    if (alt) { seg(L, "left"); seg(R, "right"); } else seg(both, "both");
    cycles.sort((a, b) => a.t - b.t);
    const conv = alt ? "One cycle is one left and one right arm stroke, measured from a hand entry to the next entry of the same hand." : "One cycle is one simultaneous arm stroke, measured from entry to entry.";
    const need = alt ? "Mark at least two entries of the same hand. Four or more cycles give a steadier number." : "Mark at least two entries.";
    if (problem || !cycles.length) {
      for (const [k, l, u] of [["cycle", "Stroke cycle", "s"], ["rate", "Stroke rate", "cycles/min"], ["tempo", "Stroke tempo", "s per arm stroke"]] as const) na(k, "stroke", l, u, problem ?? need);
    } else {
      const v = cycles.map((c) => c.v), m = mean(v), u = 2 * tick((alt ? (L[0] ?? R[0]) : both[0])!.frame) / Math.sqrt(v.length), c = v.length < 3 ? "low" as const : conf(u / m), series = v.map((x) => r(x, 3));
      out.push({ key: "cycle", group: "stroke", label: "Stroke cycle", value: r(m), unit: "s", uncertainty: r(u, 3), method: `Average of ${v.length} cycle${v.length > 1 ? "s" : ""}. ${conv}`, status: "measured", confidence: c, series });
      out.push({ key: "rate", group: "stroke", label: "Stroke rate", value: r(60 / m, 1), unit: "cycles/min", uncertainty: r((60 / m) * (u / m), 1), method: `60 divided by the average cycle time. ${alt ? `Counted as full cycles. The same swim is ${r(120 / m, 0)} individual arm strokes per minute.` : "Each cycle is one arm stroke."}`, status: "measured", confidence: c });
      out.push({ key: "tempo", group: "stroke", label: "Stroke tempo", value: r(m / (alt ? 2 : 1)), unit: "s per arm stroke", uncertainty: r(u / (alt ? 2 : 1), 3), method: alt ? "Average cycle time divided by two, for one arm stroke." : "Average time of one arm stroke.", status: "measured", confidence: c });
      if (v.length >= 3) {
        out.push({ key: "consistency", group: "stroke", label: "Cycle-to-cycle variation", value: r((sd(v) / m) * 100, 1), unit: "%", uncertainty: r((u / m) * 100, 1), method: "Standard deviation of the cycle times as a share of the average. Lower means steadier.", status: "measured", confidence: c });
        if (v.length >= 6) { const k = Math.floor(v.length / 3), ch = (mean(v.slice(-k)) / mean(v.slice(0, k)) - 1) * 100;
          out.push({ key: "drift", group: "stroke", label: "Cycle time change across the clip", value: r(ch, 1), unit: "%", uncertainty: r((u / m) * 140, 1), method: "Average of the last third of cycles compared with the first third. Positive means slowing.", status: "measured", confidence: c }); }
      } else na("consistency", "stroke", "Cycle-to-cycle variation", "%", "Mark at least three cycles.");
      if (alt && L.length > 1 && R.length > 1) {
        // Share of each cycle that passes between a left entry and the right entry that follows it.
        const sh = L.slice(0, -1).flatMap((a, i) => { const x = R.find((e) => e.t > a.t && e.t < L[i + 1]!.t); return x ? [((x.t - a.t) / (L[i + 1]!.t - a.t)) * 100] : []; });
        if (sh.length) out.push({ key: "symmetry", group: "stroke", label: "Left-to-right share of the cycle", value: r(mean(sh), 0), unit: "%", uncertainty: r((2 * tick(L[0]!.frame) / m) * 100, 0), method: "Time from a left entry to the next right entry, as a share of the whole cycle. 50% is even. Breathing often shifts it slightly.", status: "measured", confidence: sh.length < 3 ? "low" : "medium" });
      }
    }
    const catches = evs.filter((e) => e.type.startsWith("catch_"));
    if (problem || catches.length < 2) na("catch", "stroke", "Catch-to-catch time", "s", problem ?? "Mark each visible catch. At least two are needed.");
    else {
      const gaps = catches.slice(1).map((c, i) => c.t - catches[i]!.t), m = mean(gaps), u = 2 * tick(catches[0]!.frame) / Math.sqrt(gaps.length);
      out.push({ key: "catch", group: "stroke", label: "Catch-to-catch time", value: r(m), unit: "s", uncertainty: r(u, 3), method: "Time between consecutive marked catches. A catch is a visual event estimate (the hand starts to move backward), not a force reading.", status: "estimated", confidence: gaps.length < 3 ? "low" : "medium", series: gaps.map((g) => r(g, 3)), eventIds: catches.map((c) => c.id) });
    }
  }
}
