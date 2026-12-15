import { files } from "./files";
export const offline: boolean = true;
export const goTo = (path: string) => { if (location.hash === `#${path}`) dispatchEvent(new HashChangeEvent("hashchange")); else location.hash = path; };
export const saveTheme = (t: string) => localStorage.setItem("theme", t);
export const shareUrl = (path: string) => `#${path}`;
export function putFile(url: string, _h: Record<string, string>, file: File, on: { progress: (n: number) => void; done: () => void; fail: (why: string) => void }) {
  files.put(url, file).then(() => { on.progress(100); on.done(); }, () => on.fail("There is not enough space in this browser for the clip. Trim it, or delete older clips."));
  return () => {};
}
