/** Large parts of the file are stored compressed, in <script type="text/plain"> tags. */
export async function asset(name: string): Promise<Uint8Array> {
  const el = document.getElementById(`asset:${name}`); if (!el) throw new Error(`missing ${name}`);
  const s = atob(el.textContent!.trim()), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return el.dataset.gz ? new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()) : b;
}
export const sampleClip = async (n: string) => ({ bytes: await asset(`${n}.mp4`), truth: JSON.parse(new TextDecoder().decode(await asset(`${n}.json`))) });
