"""Video measurements. Everything here is computed from pixels, samples and file timestamps.

Nothing in this module names a swimmer's technique. It reports clip quality, finds candidate start signals,
and suggests event times that a person confirms in the app.
"""
import json, os, subprocess, time
import cv2
import numpy as np

cv2.setNumThreads(int(os.environ.get("OPENCV_THREADS", "1")))     # workers scale by process, not by thread
VERSION = 1
MAX_SECONDS = float(os.environ.get("MAX_CLIP_SECONDS", "900"))
SMALL_W = 320
SAFE = ["-protocol_whitelist", "file,pipe"]

class ClipError(Exception):
    """A problem the person can fix. Shown as written, never retried."""

def run(cmd, timeout=120):
    p = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout)
    if p.returncode: raise ClipError("This file could not be read as a video. Export it again as MP4 and retry.")
    return p.stdout

def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", *SAFE, "-print_format", "json", "-show_format", "-show_streams", path]))
    v = next((s for s in j.get("streams", []) if s.get("codec_type") == "video" and not s.get("disposition", {}).get("attached_pic")), None)
    if not v: raise ClipError("There is no video track in this file.")
    tags = {k.lower(): str(x) for k, x in {**j["format"].get("tags", {}), **v.get("tags", {})}.items()}
    cap = next((tags[k] for k in ("com.android.capture.fps", "com.apple.quicktime.capture-fps") if k in tags), None)
    try: cap = float(cap) if cap else None
    except ValueError: cap = None
    num, den = (v.get("avg_frame_rate") or "0/1").split("/")
    return dict(codec=v.get("codec_name", "?"), width=int(v["width"]), height=int(v["height"]), duration=float(j["format"].get("duration") or v.get("duration") or 0),
                nominal=float(num) / float(den) if float(den) else 0.0, capture=cap, audio=any(s.get("codec_type") == "audio" for s in j["streams"]), encoder=tags.get("encoder", ""))

def frame_times(path):
    out = run(["ffprobe", "-v", "error", *SAFE, "-select_streams", "v:0", "-show_entries", "packet=pts_time", "-of", "csv=p=0", path], 300).decode()
    return np.sort(np.array([float(x.strip(",")) for x in out.split() if x.strip(",") not in ("", "N/A")]))

def timing(t):
    d = np.diff(t)
    if len(d) < 3: raise ClipError("The clip is too short to analyse.")
    med = float(np.median(d)); off = np.abs(d - med) > 0.1 * med
    dropped = int(np.sum(np.round(d[d > 1.5 * med] / med) - 1))
    return dict(measured=float((len(t) - 1) / (t[-1] - t[0])), vfr=bool(off.mean() > 0.01 or dropped > 0), dropped=dropped)

def process(src, proxy, poster, trim, on_progress):
    began = time.time(); info = probe(src)
    if max(info["width"], info["height"]) > 8192: raise ClipError("The picture is larger than 8K. Export a smaller version.")
    a, b = trim; length = (b if b is not None else info["duration"]) - (a or 0)
    if info["duration"] and (a or 0) >= info["duration"]: raise ClipError("The selected part starts after the clip ends.")
    if length > MAX_SECONDS: raise ClipError(f"The selected part is longer than {int(MAX_SECONDS // 60)} minutes. Trim it, then upload again.")
    seek = (["-ss", f"{a:.3f}"] if a else []) + (["-t", f"{length:.3f}"] if b is not None else [])
    # One decode feeds both the playback copy and the small grey frames used for analysis.
    probe_out = run(["ffmpeg", "-v", "error", "-nostdin", *SAFE, *seek, "-i", src, "-map", "0:v:0", "-frames:v", "1", "-vf", f"scale={SMALL_W}:-2,format=gray", "-f", "rawvideo", "-"])
    h = len(probe_out) // SMALL_W
    if h < 8: raise ClipError("No picture could be decoded from this file.")
    graph = f"[0:v:0]split=2[a][b];[a]scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)',format=yuv420p[p];[b]scale={SMALL_W}:{h},format=gray[g]"
    log = open(proxy + ".log", "wb+")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-nostdin", "-y", *SAFE, *seek, "-i", src, "-filter_complex", graph,
        "-map", "[p]", "-map", "0:a:0?", "-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-g", "15", "-bf", "0", "-fps_mode", "passthrough", "-enc_time_base:v", "1:90000", "-video_track_timescale", "90000",
        "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-map_metadata", "-1", "-movflags", "+faststart", proxy,
        "-map", "[g]", "-f", "rawvideo", "-fps_mode", "passthrough", "pipe:1"], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=log, bufsize=SMALL_W * h * 8)
    guess = max(1, int(length * (info["nominal"] or 30))); every = max(1, int((info["nominal"] or 30) / 5)); look = Look(every)
    n = 0
    try:
        while True:
            buf = p.stdout.read(SMALL_W * h)
            if len(buf) < SMALL_W * h: break
            look.add(np.frombuffer(buf, np.uint8).reshape(h, SMALL_W)); n += 1
            if n % 60 == 0: on_progress(5 + int(80 * min(1, n / guess)), "Reading every frame")
        if p.wait(60): log.seek(0); raise ClipError("The video stopped decoding part way through. The file may be damaged.")
    finally:
        if p.poll() is None: p.kill(); p.wait()
        log.close(); os.unlink(log.name)
    on_progress(86, "Checking timestamps")
    t = frame_times(proxy); m = min(n, len(t)); t = t[:m]; tm = timing(t); pr = probe(proxy)
    on_progress(90, "Listening for a start signal")
    signals = start_signals(proxy) if pr["audio"] else []
    run(["ffmpeg", "-v", "error", "-nostdin", "-y", "-ss", f"{max(0, t[m // 3]):.3f}", "-i", proxy, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "4", poster])
    q = look.summary(t); cap = info["capture"]
    q["slowMotionSuspected"] = bool(cap and cap > 1.5 * tm["measured"])
    if tm["dropped"]: q["notes"].append(f"{tm['dropped']} frame{'s are' if tm['dropped'] > 1 else ' is'} missing from the recording.")
    if not pr["audio"]: q["notes"].append("There is no sound, so a start beep cannot be detected.")
    return dict(version=VERSION, probe=dict(width=pr["width"], height=pr["height"], codec=info["codec"], frames=m, durationS=round(float(t[-1] - t[0]), 3), nominalFps=round(info["nominal"], 3),
            measuredFps=round(tm["measured"], 4), vfr=tm["vfr"], droppedFrames=tm["dropped"], captureFps=cap, hasAudio=pr["audio"]),
        t0=round(float(t[0]), 5), frameTimes=[round(float(x), 5) for x in t] if tm["vfr"] else None, quality=q, startSignals=signals, motion=look.timeline(t), processing=dict(seconds=round(time.time() - began, 2), worker=f"v{VERSION}"))

class Look:
    """Per-frame picture checks, written to stay cheap: one absdiff per frame and the rest a few times a second."""
    def __init__(self, every):
        self.every, self.i, self.prev, self.ref, self.pts = every, 0, None, None, None
        self.energy, self.sharp, self.bright, self.contrast, self.drift, self.lost = [], [], [], [], [], 0
        self.hist = None; self.hcorr = []
    def add(self, f):
        self.energy.append(0.0 if self.prev is None else float(cv2.mean(cv2.absdiff(f, self.prev))[0]))
        hist = cv2.calcHist([f], [0], None, [32], [0, 256]); self.hcorr.append(1.0 if self.hist is None else float(cv2.compareHist(self.hist, hist, cv2.HISTCMP_CORREL)))
        self.hist, self.prev = hist, f.copy()
        if self.i % self.every == 0:
            self.sharp.append(float(cv2.Laplacian(f, cv2.CV_32F).var())); m, s = cv2.meanStdDev(f); self.bright.append(float(m[0, 0])); self.contrast.append(float(s[0, 0])); self.camera(self.prev)
        self.i += 1
    def camera(self, f):
        if self.ref is None:
            self.ref, self.pts = f, cv2.goodFeaturesToTrack(f, 200, 0.01, 7); return
        if self.pts is None or len(self.pts) < 12: self.lost += 1; return
        q, ok, _ = cv2.calcOpticalFlowPyrLK(self.ref, f, self.pts, None, winSize=(21, 21), maxLevel=3); ok = ok.ravel() == 1
        M, inl = cv2.estimateAffinePartial2D(self.pts[ok], q[ok], ransacReprojThreshold=1.5) if ok.sum() >= 8 else (None, None)
        if M is None or inl.sum() < 0.35 * len(self.pts): self.lost += 1; return
        c = np.array([f.shape[1] / 2, f.shape[0] / 2]); self.drift.append(float(np.hypot(*(M[:, :2] @ c + M[:, 2] - c))) / f.shape[1] * 100)
    def summary(self, t):
        e = np.array(self.energy[: len(t)]); typical = np.median(e) + 1e-6; notes = []
        cuts = [round(float(t[i]), 3) for i in range(2, len(e) - 1) if e[i] > 18 and e[i] > 8 * max(typical, 0.5) and self.hcorr[i] < 0.75 and e[i + 1] < e[i] / 3]
        drift = float(np.percentile(self.drift, 95)) if self.drift else 100.0; unsure = self.lost > 0.5 * max(1, len(self.sharp))
        s, b, c = (float(np.median(x)) for x in (self.sharp, self.bright, self.contrast))
        if s < 40: notes.append("The picture looks soft or blurred.")
        if b < 45: notes.append("The picture is dark.")
        if b > 215: notes.append("The picture is very bright, so detail may be lost.")
        if c < 18: notes.append("Contrast is low, so the swimmer may be hard to see.")
        if unsure: notes.append("There were too few fixed points to confirm that the camera is steady, so it is treated as moving.")
        return dict(sharpness=round(s, 1), brightness=round(b, 1), contrast=round(c, 1), cameraDriftPct=round(drift, 2), cameraStable=bool(drift < 1.0 and not unsure), cuts=cuts, notes=notes)
    def timeline(self, t, points=240):
        e = np.array(self.energy[: len(t)]); span = t[-1] - t[0]; k = min(points, len(e)); ix = np.minimum((t - t[0]) / span * k, k - 1).astype(int)
        v = np.bincount(ix, e, k) / np.maximum(1, np.bincount(ix, minlength=k)); top = np.percentile(v, 98) or 1
        return dict(step=round(float(span / k), 4), values=[round(float(min(1, x / top)), 3) for x in v])

def start_signals(path, sr=16000):
    """Find sustained single-tone sounds that begin suddenly, like an electronic starter."""
    x = np.frombuffer(run(["ffmpeg", "-v", "error", "-nostdin", *SAFE, "-i", path, "-vn", "-af", f"aresample={sr}:async=1:first_pts=0", "-ac", "1", "-f", "s16le", "-"], 300), np.int16).astype(np.float32) / 32768
    win, hop = 512, 160
    if len(x) < win * 4: return []
    w = np.hanning(win).astype(np.float32); n = (len(x) - win) // hop + 1; f = np.fft.rfftfreq(win, 1 / sr); lo, hi = np.searchsorted(f, [400, 4500])
    peak, ton, power = np.empty(n, int), np.empty(n, np.float32), np.empty(n, np.float32)
    view = np.lib.stride_tricks.sliding_window_view(x, win)[::hop]
    for s in range(0, n, 4096):
        S = np.abs(np.fft.rfft(view[s:s + 4096] * w, axis=1))[:, lo:hi] ** 2; tot = S.sum(1) + 1e-9; k = S.argmax(1); r = np.arange(len(k))
        near = sum(S[r, np.clip(k + d, 0, S.shape[1] - 1)] for d in (-2, -1, 0, 1, 2)); peak[s:s + 4096], ton[s:s + 4096], power[s:s + 4096] = k + lo, near / tot, 10 * np.log10(tot)
    hot, out, i = ton > 0.6, [], 0
    while i < n:
        if not hot[i]: i += 1; continue
        j = i
        while j + 1 < n and hot[j + 1] and abs(int(peak[j + 1]) - int(peak[i])) <= 1: j += 1
        before = power[max(0, i - 60):max(1, i - 5)]; snr = float(np.median(power[i:j + 1]) - (np.median(before) if len(before) else -60))
        if (j - i) * hop / sr >= 0.08 and snr > 10:
            hz = float(f[peak[(i + j) // 2]]); a = max(0, i * hop - win); seg = x[a:a + win * 5]; n2 = np.arange(len(seg))
            env = np.abs(np.convolve(seg * np.exp(-2j * np.pi * hz * n2 / sr), np.ones(64) / 64, "same")); up = np.argmax(env > 0.5 * np.percentile(env, 95))
            out.append(dict(t=round(float((a + up) / sr), 4), score=round(float(min(1, snr / 35) * min(1, ton[i:j + 1].mean())), 2), hz=round(hz)))
        i = j + 1
    return sorted(out, key=lambda s: -s["score"])[:5]

def roi_frames(path, box, a, b, width=480):
    """Yield (time, grey crop) for frames with a <= t <= b."""
    t = frame_times(path); info = probe(path); h = int(round(info["height"] * width / info["width"] / 2) * 2); start = max(0.0, a - 0.5)
    x0, y0, x1, y1 = int(box["x"] * width), int(box["y"] * h), int(min(1, box["x"] + box["w"]) * width), int(min(1, box["y"] + box["h"]) * h)
    first = int(np.searchsorted(t, a - 1e-4)); last = int(np.searchsorted(t, b + 1e-4))
    if last - first < 4: raise ClipError("There are too few frames in that range.")
    # Select by frame number, so each crop keeps its exact timestamp.
    raw = run(["ffmpeg", "-v", "error", "-nostdin", *SAFE, "-i", path, "-an", "-vf", f"trim=start_frame={first}:end_frame={last},scale={width}:{h},crop={max(8, x1 - x0)}:{max(8, y1 - y0)}:{x0}:{y0},format=gray", "-fps_mode", "passthrough", "-f", "rawvideo", "-"], 300)
    cw, ch = max(8, x1 - x0), max(8, y1 - y0); fr = np.frombuffer(raw, np.uint8).reshape(-1, ch, cw); k = min(len(fr), last - first)
    return t[first:first + k], fr[:k], first

def first_movement(path, box, signal, to):
    t, fr, first = roi_frames(path, box, max(0, signal - 0.8), to); pre = t < signal
    if pre.sum() < 6: raise ClipError("At least 0.2 seconds of stillness before the signal is needed.")
    blur = np.stack([cv2.GaussianBlur(f, (5, 5), 0) for f in fr]); base = blur[pre].mean(0).astype(np.uint8)
    e = np.array([float(np.mean(np.sort(cv2.absdiff(f, base), axis=None)[-max(4, base.size // 50):])) for f in blur]); m = np.median(e[pre]); s = 1.4826 * np.median(np.abs(e[pre] - m)) + 0.25
    limit = max(m + 6 * s, e[pre].max() + s); hit = e > limit
    for i in range(int(pre.sum()), len(e) - 2):
        if hit[i:i + 3].all(): return dict(found=True, t=round(float(t[i]), 5), frame=first + i, steady=bool(e[pre].max() < m + 6 * s), threshold=round(float(limit), 2))
    return dict(found=False)

def rhythm(path, box, a, b):
    t, fr, _ = roi_frames(path, box, a, b); e = np.array([0.0] + [float(cv2.mean(cv2.absdiff(fr[i], fr[i - 1]))[0]) for i in range(1, len(fr))]); e[0] = e[1]
    dt = float(np.median(np.diff(t))); u = np.arange(t[0], t[-1], dt); y = np.interp(u, t, e); sm = max(1, int(0.12 / dt)); y = np.convolve(np.log1p(y), np.hanning(sm + 2)[1:-1] / np.hanning(sm + 2)[1:-1].sum(), "same"); k = max(3, int(1.5 / dt)) | 1
    y = y - np.convolve(np.pad(y, k // 2, "edge"), np.ones(k) / k, "valid"); y = y / (y.std() + 1e-9); n = len(y)
    ac = np.array([np.mean(y[: n - L] * y[L:]) for L in range(0, n // 2)]); lo, hi = int(0.25 / dt), min(len(ac) - 1, int(2.5 / dt)); best = None
    for L in range(max(1, lo), hi):
        if ac[L] > ac[L - 1] and ac[L] >= ac[L + 1] and ac[L] > 0.2 and (best is None or ac[L] > ac[best] + 0.12): best = L
    if best is None or best * dt * 3 > t[-1] - t[0]: return dict(found=False)
    # Refine on later repeats of the same peak: an error of one sample at the third repeat is a third of a sample per period.
    P0 = float(best)
    for m in (2, 3):
        c, r = int(round(P0 * m)), max(2, int(best * 0.15))
        if c + r + 1 >= len(ac): break
        L = c - r + int(np.argmax(ac[c - r:c + r + 1]))
        if ac[L] > 0.2 and ac[L] >= ac[L - 1] and ac[L] >= ac[L + 1]: P0 = L / m
    P = P0 * dt; return dict(found=True, periodS=round(float(P), 3), perMinute=round(60 / float(P), 1), strength=round(float(min(1, ac[best])), 2))
