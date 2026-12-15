export type ClipMode = "race" | "start" | "underwater" | "stroke" | "head" | "turn";
export type Stroke = "freestyle" | "backstroke" | "breaststroke" | "butterfly" | "im";
export type CameraView = "side_above" | "side_under" | "front" | "front_quarter" | "behind" | "overhead";

export interface ClipMeta {
  stroke: Stroke; distance: number | null; course: "lcm" | "scm" | "scy"; view: CameraView;
  direction: "left_to_right" | "right_to_left" | "toward" | "away"; modes: ClipMode[];
  hasStartSignal: boolean; has15m: boolean; hasWallMarks: boolean; hasSyncedTiming: boolean;
  playback: "normal" | "slow" | "unknown"; trimStart: number | null; trimEnd: number | null;
}
export type EventType =
  | "start_signal" | "first_movement" | "block_departure" | "water_entry" | "cross_15m"
  | "kick" | "breakout" | "first_stroke" | "entry_left" | "entry_right" | "entry_both" | "catch_left" | "catch_right" | "catch_both"
  | "approach_start" | "last_stroke" | "rotation_start" | "wall_contact" | "push_off" | "finish";
export interface ClipEvent {
  id: string; type: EventType; t: number; frame: number;
  /** Image position as a fraction of width and height. */
  x?: number; y?: number;
  /** Distance from the wall that the person read off a pool marking. */
  readM?: number;
  source: "marked" | "audio" | "motion";
}
export interface CalPoint { x: number; y: number; m: number }
export interface Calibration { points: CalPoint[]; frame: number }
export interface AutoResult {
  version: number;
  probe: { width: number; height: number; codec: string; frames: number; durationS: number; nominalFps: number; measuredFps: number;
    vfr: boolean; droppedFrames: number; captureFps: number | null; hasAudio: boolean };
  /** Present when intervals vary. Otherwise times are t0 + i / measuredFps. */
  frameTimes: number[] | null; t0: number;
  quality: { sharpness: number; brightness: number; contrast: number; cameraDriftPct: number; cameraStable: boolean; cuts: number[]; slowMotionSuspected: boolean; notes: string[] };
  startSignals: { t: number; score: number; hz: number }[];
  motion: { step: number; values: number[] };
  processing: { seconds: number; worker: string };
}
export type Answer = "yes" | "partly" | "no" | "unseen";
export interface ChecklistAnswers { [item: string]: { answer: Answer; source: "person" | "ai"; note?: string } }
export type Confidence = "high" | "medium" | "low";
export interface Metric {
  key: string; group: "start" | "underwater" | "stroke" | "turn"; label: string; value: number | null; unit: string;
  uncertainty: number | null; method: string; status: "measured" | "estimated" | "unavailable"; confidence: Confidence | null;
  reason?: string; series?: number[]; eventIds?: string[];
}
