import { daysBetween } from "./format";
/** Transparent status: compares the goal with the swimmer's own recorded best and the time left. It never predicts a result. */
export function goalCheck(a: { targetMs: number; bestMs: number | null; today: string; date: string | null }): { label: string; detail: string; flag: boolean } {
  if (a.bestMs === null) return { label: "No recorded time yet", detail: "Add a time for this event and pool to see the gap.", flag: false };
  const gap = (a.bestMs - a.targetMs) / a.bestMs * 100, sec = (a.bestMs - a.targetMs) / 1000;
  if (gap <= 0) return { label: "Target reached", detail: "Your recorded best is at or under this time.", flag: false };
  const days = a.date ? daysBetween(a.today, a.date) : null, text = `${sec.toFixed(2)} s to find, which is ${gap.toFixed(1)}% of your best.`;
  if (days !== null && days < 0) return { label: "Date has passed", detail: `${text} Choose a new date, or review the goal with your coach.`, flag: false };
  // A deliberately cautious flag for a conversation, not a forecast.
  const big = gap > 8 || (days !== null && ((days < 42 && gap > 2) || (days < 120 && gap > 4)));
  return big ? { label: "Review with your coach", detail: `${text} That is a large change${days !== null ? ` for ${Math.max(1, Math.round(days / 7))} weeks` : ""}. Your coach can help set a step in between.`, flag: true } : { label: "In progress", detail: text, flag: false };
}
export const PROCESS = [["starts", "Starts"], ["turns", "Turns"], ["underwater", "Underwater phase"], ["efficiency", "Stroke efficiency"], ["pacing", "Pacing"], ["finish", "Finish"]] as const;
