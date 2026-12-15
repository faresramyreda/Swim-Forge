/** The few things that differ between the hosted app and the offline file. The offline build swaps in src/offline/platform.ts. */
export const offline: boolean = false;
export const goTo = (path: string) => location.assign(path);
export const saveTheme = (t: string) => { document.cookie = `theme=${t};path=/;max-age=31536000;samesite=lax`; };
export const shareUrl = (path: string) => new URL(path, location.href).toString();
/** Sends a file and returns a function that cancels it. */
export function putFile(url: string, headers: Record<string, string>, file: File, on: { progress: (pct: number) => void; done: () => void; fail: (why: string) => void }): () => void {
  const x = new XMLHttpRequest(); x.open("PUT", url); for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
  x.upload.onprogress = (e) => on.progress(Math.round((e.loaded / file.size) * 100)); x.onload = () => (x.status < 300 ? on.done() : on.fail("The upload was refused. Try again.")); x.onerror = () => on.fail("The connection dropped. Check it and try again."); x.onabort = () => on.fail("Upload cancelled."); x.send(file); return () => x.abort();
}
