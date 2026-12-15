import { files } from "./files";
export { looksLikeVideo } from "../lib/video/container";
export const driver = "browser", MAX_BYTES = 1024 ** 3, VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-matroska": "mkv", "video/x-m4v": "m4v" };
export const signedUpload = async (key: string, _s: number, mime: string) => ({ url: key, headers: { "content-type": mime } });
export const signedRead = (key: string) => files.url(key);
export async function objectInfo(key: string) { const b = await files.get(key); return b ? { size: b.size, head: new Uint8Array(await b.slice(0, 32).arrayBuffer()) } : null; }
export const writeObject = (key: string, data: Uint8Array, mime: string) => files.put(key, new Blob([data as BlobPart], { type: mime }));
