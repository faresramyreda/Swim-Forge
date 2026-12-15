import json, subprocess, sys
from pathlib import Path
import pytest
sys.path.insert(0, str(Path(__file__).resolve().parents[1])); import analyze
S = Path(__file__).resolve().parents[2] / "samples"
@pytest.fixture(scope="session")
def a(tmp_path_factory):
    d = tmp_path_factory.mktemp("a"); return analyze.process(str(S / "start-a.mp4"), str(d / "p.mp4"), str(d / "p.jpg"), (None, None), lambda *_: None), d / "p.mp4", json.loads((S / "start-a.json").read_text())
def test_timing_and_quality(a):
    r, _, truth = a; assert r["probe"]["frames"] == truth["frames"] and abs(r["probe"]["measuredFps"] - 60) < 0.01 and not r["probe"]["vfr"] and r["frameTimes"] is None
    assert r["quality"]["cameraStable"] and not r["quality"]["cuts"] and not r["quality"]["slowMotionSuspected"]
def test_start_signal_within_10_ms(a): assert abs(a[0]["startSignals"][0]["t"] - a[2]["signal"]) < 0.010 and abs(a[0]["startSignals"][0]["hz"] - 1000) < 40
def test_first_movement_within_two_frames(a):
    r = analyze.first_movement(str(a[1]), dict(x=0, y=0.1, w=0.15, h=0.25), 1.5, 3); want = next(e["t"] for e in a[2]["events"] if e["type"] == "first_movement"); assert r["found"] and abs(r["t"] - want) <= 2.1 / 60
def test_no_movement_is_reported_as_not_found(a): assert analyze.first_movement(str(a[1]), dict(x=0.5, y=0.02, w=0.3, h=0.12), 1.5, 3) == {"found": False}
def test_rhythm_matches_arm_strokes(a):
    r = analyze.rhythm(str(a[1]), dict(x=0.4, y=0.2, w=0.6, h=0.3), 5.3, 10.3); assert r["found"] and min(abs(r["periodS"] - a[2]["cycle"] / 2), abs(r["periodS"] - a[2]["cycle"])) < 0.03
def enc(tmp_path, *args): out = tmp_path / "x.mp4"; subprocess.run(["ffmpeg", "-v", "error", "-y", *args, str(out)], check=True); return out
def go(p, tmp_path, trim=(None, None)): return analyze.process(str(p), str(tmp_path / "p.mp4"), str(tmp_path / "p.jpg"), trim, lambda *_: None)
def test_dropped_frames_keep_true_times(tmp_path):
    r = go(enc(tmp_path, "-i", str(S / "start-a.mp4"), "-vf", "select='not(between(n,200,209))'", "-fps_mode", "passthrough", "-t", "8"), tmp_path); assert r["probe"]["vfr"] and r["probe"]["droppedFrames"] == 10 and abs(r["frameTimes"][200] - 210 / 60) < 0.002
def test_cut_is_flagged(tmp_path):
    r = go(enc(tmp_path, "-t", "2", "-i", str(S / "start-a.mp4"), "-f", "lavfi", "-t", "2", "-i", "testsrc=s=1280x720:r=60", "-filter_complex", "[0:v]format=yuv420p,setsar=1[a];[1:v]format=yuv420p,setsar=1[b];[a][b]concat=n=2:v=1"), tmp_path); assert any(abs(c - 2) < 0.05 for c in r["quality"]["cuts"])
def test_moving_camera_is_flagged(tmp_path): assert not go(enc(tmp_path, "-t", "3", "-i", str(S / "start-a.mp4"), "-vf", "crop=1000:560:'60+40*t':40"), tmp_path)["quality"]["cameraStable"]
def test_trim_starts_the_clock_at_the_selection(tmp_path): r = go(S / "start-a.mp4", tmp_path, (1.0, 4.0)); assert abs(r["probe"]["durationS"] - 3) < 0.05 and abs(r["startSignals"][0]["t"] - 0.5) < 0.02
def test_bad_file_gives_a_clear_error(tmp_path):
    (tmp_path / "x.mp4").write_bytes(b"\0\0\0\x18ftypmp42" + b"junk" * 200)
    with pytest.raises(analyze.ClipError): go(tmp_path / "x.mp4", tmp_path)
