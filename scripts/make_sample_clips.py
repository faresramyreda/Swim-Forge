"""Draw two synthetic start clips with known event times. They are drawings, not footage of a person.

The worker's tests compare its output with the truth file, and the sample account uses the same clips.
"""
import json, math, subprocess, sys
from pathlib import Path
import cv2, numpy as np
W, H, FPS, SR, WATER = 1280, 720, 60, 48000, 250
px = lambda m: (60 + 70.67 * m) / (1 + 0.008 * m)              # metres to pixels, with perspective
def make(path, breakout_t, breakout_m, kicks, cycle, seed, secs=10.5):
    sig, move, leave, entry, first = 1.5, 1.667, 2.217, 2.583, round((breakout_t + 0.25) * FPS) / FPS
    ent = []; t, side = first, "right"
    while t < secs - 0.15: ent.append((side, round(t * FPS) / FPS)); side = "left" if side == "right" else "right"; t += cycle / 2
    kt = [round((2.95 + i * (breakout_t - 0.3 - 2.95) / (kicks - 1)) * FPS) / FPS for i in range(kicks)]
    speed = 1.75; pos = lambda t: float(np.interp(t, [0, move, leave, entry, breakout_t, secs], [0.1, 0.1, 0.9, 3.0, breakout_m, breakout_m + speed * (secs - breakout_t)]))
    c15 = math.ceil((breakout_t + (15 - breakout_m) / speed) * FPS - 1e-6) / FPS
    bg = np.zeros((H, W, 3), np.uint8); bg[:WATER] = (228, 214, 196)
    for y in range(WATER, H): k = (y - WATER) / (H - WATER); bg[y] = (int(190 - 70 * k), int(150 - 65 * k), int(70 - 40 * k))
    cv2.rectangle(bg, (0, WATER - 60), (int(px(0)) + 40, WATER - 48), (90, 90, 95), -1); cv2.rectangle(bg, (0, WATER - 48), (int(px(0)), H), (150, 160, 160), -1)
    for m in range(0, 21, 5):
        x = int(px(m)); cv2.line(bg, (x, WATER + 10), (x, H), (235, 235, 235) if m != 15 else (60, 170, 245), 3, cv2.LINE_AA); cv2.putText(bg, f"{m} m", (x + 8, H - 24), 0, 0.8, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.line(bg, (0, H - 70), (W, H - 70), (70, 45, 20), 10); cv2.line(bg, (0, WATER), (W, WATER), (250, 235, 215), 3)
    for x in range(20, W, 60): cv2.line(bg, (x, 120), (x + 24, 120), (200, 186, 170), 2)
    cv2.putText(bg, "SYNTHETIC SAMPLE. Drawn for testing, not real footage.", (330, 50), 0, 0.75, (90, 70, 50), 2, cv2.LINE_AA)
    rng = np.random.default_rng(seed); noise = [rng.integers(0, 3, (H, W, 1), np.uint8).repeat(3, 2) for _ in range(4)]
    n = int(secs * FPS); wav = rng.normal(0, 0.004, int(secs * SR))
    a = int(sig * SR); b = np.arange(int(0.35 * SR)); wav[a:a + len(b)] += 0.45 * np.sin(2 * np.pi * 1000 * b / SR)
    for _, e in [("", entry)] + ent: i = int(e * SR); k = np.arange(int(0.25 * SR)); seg = wav[i:i + len(k)]; seg += (rng.normal(0, 0.09, len(k)) * np.exp(-k / (0.07 * SR)))[: len(seg)]
    wav = np.clip(wav, -1, 1)
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", str(path) + ".pcm", "-c:v", "libx264", "-preset", "medium", "-crf", "25", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", str(path)], stdin=subprocess.PIPE) if (Path(str(path) + ".pcm").write_bytes((wav * 32767).astype(np.int16).tobytes()) or True) else None
    skin, suit, cap = (120, 165, 215), (80, 40, 25), (40, 90, 235); L = lambda im, a, b, c, w: cv2.line(im, tuple(int(v * 8) for v in a), tuple(int(v * 8) for v in b), c, w, cv2.LINE_AA, 3)
    for f in range(n):
        t = f / FPS; im = cv2.add(bg, noise[f % 4]); m = pos(t); x = px(m); k = 1 / (1 + 0.02 * m)
        if t < leave:                                              # crouch, then drive
            g = 0 if t < move - 1e-6 else max(0.06, (t - move) / (leave - move)); hip = (44 + 26 * g, WATER - 112 - 14 * g); sh = (68 + 50 * g, WATER - 92 - 44 * g); foot = (40, WATER - 62)
            L(im, foot, hip, skin, 13); L(im, hip, sh, suit, 18); L(im, sh, (sh[0] + 6 + 50 * g, WATER - 62 - 64 * g), skin, 9); cv2.circle(im, (int(sh[0] + 14), int(sh[1] + 12 - 16 * g)), 12, cap, -1, cv2.LINE_AA)
        elif t < entry:
            u = (t - leave) / (entry - leave); y = WATER - 130 - 60 * math.sin(u * math.pi * 0.8) + 125 * u * u; a = -0.15 + 0.75 * u; d = (math.cos(a), math.sin(a)); h = (x, y)
            L(im, (h[0] - d[0] * 125, h[1] - d[1] * 125), (h[0] - d[0] * 60, h[1] - d[1] * 60), skin, 12); L(im, (h[0] - d[0] * 60, h[1] - d[1] * 60), h, suit, 18); L(im, h, (h[0] + d[0] * 52, h[1] + d[1] * 52), skin, 8); cv2.circle(im, (int(h[0]), int(h[1])), 12, cap, -1, cv2.LINE_AA)
        else:
            under = t < breakout_t; y = WATER + (30 + 95 * math.sin(math.pi * min(1, (t - entry) / (breakout_t - entry)) ** 0.7) if under else 8); ph = 0
            if under: j = np.searchsorted(kt, t); lo = kt[j - 1] if j else entry; hi = kt[j] if j < len(kt) else breakout_t; ph = math.cos(2 * math.pi * (t - lo) / max(0.1, hi - lo)) if t >= kt[0] - 0.4 else 0
            h = (x, y); hip = (x - 62 * k, y + 5 - 7 * ph); kn = (x - 98 * k, y + 8 + 5 * ph); ft = (x - 132 * k, y + 8 + 22 * ph)
            L(im, kn, hip, skin, 12); L(im, ft, kn, skin, 9); L(im, hip, h, suit, 18); cv2.circle(im, (int(x + 4), int(y)), int(12 * k) + 1, cap, -1, cv2.LINE_AA)
            if under or t < first: L(im, h, (x + 56 * k, y + 2), skin, 8)
            else:
                for s, off in (("right", 0), ("left", cycle / 2)):
                    u = ((t - first - off) / cycle) % 1; th = 2 * math.pi * u; hx, hy = x + 58 * k * math.cos(th) + 4, y + 62 * k * math.sin(th) * (1 if u < 0.5 else 0.75); L(im, (x - 6, y), (hx, hy), skin if s == "right" else (95, 135, 180), 8)
                for _, e in ent:
                    if 0 <= t - e < 0.22: q = (t - e) / 0.22; r2 = np.random.default_rng(int(e * 1000)); [cv2.circle(im, (int(x + 60 * k + r2.normal(0, 10 + 16 * q)), int(WATER - 26 * math.sin(math.pi * q) * r2.random() - 2)), 3, (255, 252, 246), -1, cv2.LINE_AA) for _ in range(16)]
        if 0 <= t - entry < 0.5: q = (t - entry) / 0.5; r2 = np.random.default_rng(7); [cv2.circle(im, (int(px(3.0) + r2.normal(0, 14 + 22 * q)), int(WATER - 60 * math.sin(math.pi * q) * r2.random())), 4, (255, 252, 246), -1, cv2.LINE_AA) for _ in range(34)]
        p.stdin.write(im.tobytes())
    p.stdin.close(); assert p.wait() == 0; Path(str(path) + ".pcm").unlink()
    fr = lambda t: int(round(t * FPS)); xy = lambda t, y=WATER + 8: dict(x=round(px(pos(t)) / W, 5), y=round(y / H, 5))
    ev = [("start_signal", sig), ("first_movement", move), ("block_departure", leave), ("water_entry", entry), *[("kick", t) for t in kt], ("breakout", breakout_t), ("first_stroke", first), *[(f"entry_{s}", t) for s, t in ent]]
    if c15 < secs: ev.append(("cross_15m", c15))
    truth = dict(signal=sig, breakoutM=breakout_m, cycle=cycle, fps=FPS, frames=n, events=[dict(type=k, t=fr(t) / FPS, frame=fr(t), **(xy(t) if k == "breakout" else {})) for k, t in ev], calibration=[dict(x=round(px(m) / W, 5), y=round((WATER + 8) / H, 5), m=m) for m in (0, 5, 10, 15)])
    Path(path).with_suffix(".json").write_text(json.dumps(truth)); print(path, Path(path).stat().st_size // 1024, "KB")
if __name__ == "__main__":
    out = Path(sys.argv[1] if len(sys.argv) > 1 else "samples"); out.mkdir(exist_ok=True)
    make(out / "start-a.mp4", 5.0, 10.2, 5, 1.2, 1); make(out / "start-b.mp4", 5.4, 11.6, 6, 1.1333, 2)
