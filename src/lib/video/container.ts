/** Container signatures. The video is still decoded before anything trusts it. */
export function looksLikeVideo(h: Uint8Array) {
  const s = (a: number, b: number) => String.fromCharCode(...h.subarray(a, b)), k = s(4, 8);
  return ["ftyp", "moov", "mdat", "wide"].includes(k) || (h[0] === 0x1a && h[1] === 0x45 && h[2] === 0xdf && h[3] === 0xa3) || (s(0, 4) === "RIFF" && s(8, 12) === "AVI ");
}
