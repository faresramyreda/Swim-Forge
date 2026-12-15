import { readFile } from "node:fs/promises"; import path from "node:path";
export const sampleClip = async (n: string): Promise<{ bytes: Uint8Array; truth: { events: never[]; calibration: never[] } }> => ({ bytes: await readFile(path.join(process.cwd(), "samples", `${n}.mp4`)), truth: JSON.parse(await readFile(path.join(process.cwd(), "samples", `${n}.json`), "utf8")) });
