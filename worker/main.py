"""Video worker. Run as many copies as you like, on as many machines as you like: jobs are claimed with SKIP LOCKED."""
import json, logging, multiprocessing as mp, os, signal, socket, sys, tempfile, threading, time
import psycopg
from psycopg.types.json import Jsonb
import analyze, storage

logging.basicConfig(level=logging.INFO, format="%(asctime)s worker %(process)d %(message)s"); log = logging.getLogger("worker")
DSN = os.environ.get("DATABASE_URL", ""); STALE = 90

class Stop:
    """A plain flag. Setting an mp.Event from a signal handler can deadlock with a waiting thread."""
    flag = False
    def set(self, *_): self.flag = True
    def is_set(self): return self.flag
    def wait(self, seconds):
        end = time.monotonic() + seconds
        while not self.flag and time.monotonic() < end: time.sleep(0.1)
stop = Stop()

CLAIM = """update job set status='running', attempts=attempts+1, locked_by=%s, heartbeat_at=now(), stage='Starting', progress=1, error=null
where id=(select id from job where status='queued' and run_after<=now() order by (kind='refine') desc, created_at for update skip locked limit 1) returning id, kind, video_id, payload, attempts, max_attempts"""

class Beat:
    """Keeps the claim alive from its own connection while a job runs."""
    def __init__(self, jid, me): self.jid, self.me, self.p, self.s, self.done = jid, me, 1, "Starting", threading.Event()
    def __enter__(self): self.c = psycopg.connect(DSN, autocommit=True); self.t = threading.Thread(target=self.loop, daemon=True); self.t.start(); return self
    def loop(self):
        while not self.done.wait(1.0):
            try: self.c.execute("update job set heartbeat_at=now(), progress=%s, stage=%s where id=%s and locked_by=%s and status='running'", (self.p, self.s, self.jid, self.me))
            except psycopg.Error: log.warning("heartbeat failed")
    def set(self, p, s): self.p, self.s = p, s
    def __exit__(self, *a): self.done.set(); self.t.join(); self.c.close()

def work(db, store, me, row):
    jid, kind, vid, payload, attempts, maximum = row; mine = (jid, me)
    v = db.execute("select user_id, storage_key, proxy_key, meta from video_upload where id=%s", (vid,)).fetchone()
    if not v: return
    uid, skey, pkey, meta = v
    try:
        with tempfile.TemporaryDirectory(prefix="swim-") as d, Beat(jid, me) as beat:
            if kind == "process":
                db.execute("update video_upload set status='processing' where id=%s", (vid,)); beat.set(3, "Opening the clip")
                src = store.fetch(skey, f"{d}/src"); px, po = f"{d}/proxy.mp4", f"{d}/poster.jpg"
                auto = analyze.process(src, px, po, (meta.get("trimStart"), meta.get("trimEnd")), beat.set); beat.set(94, "Saving")
                k1, k2 = f"{uid}/{vid}/proxy.mp4", f"{uid}/{vid}/poster.jpg"; store.put(px, k1, "video/mp4"); store.put(po, k2, "image/jpeg")
                with db.transaction():
                    ok = db.execute("update job set status='done', progress=100, stage='Done' where id=%s and locked_by=%s and status='running' returning id", mine).fetchone()
                    if ok:
                        here = db.execute("update video_upload set status='ready', proxy_key=%s, poster_key=%s, updated_at=now() where id=%s returning id", (k1, k2, vid)).fetchone()
                        db.execute("update video_analysis set auto=%s, updated_at=now() where video_id=%s", (Jsonb(auto), vid))
                        if not here: ok = None
                if not ok and not db.execute("select 1 from video_upload where id=%s", (vid,)).fetchone(): [store.delete(k) for k in (k1, k2)]   # deleted while we worked
                log.info("processed %s: %d frames in %.1fs", vid, auto["probe"]["frames"], auto["processing"]["seconds"])
            else:
                beat.set(20, "Looking at that area"); src = store.fetch(pkey, f"{d}/proxy.mp4"); p = payload
                r = analyze.first_movement(src, p["box"], p["from"], p["to"]) if p["task"] == "first_movement" else analyze.rhythm(src, p["box"], p["from"], p["to"])
                db.execute("update job set status='done', progress=100, stage='Done', result=%s where id=%s and locked_by=%s and status='running'", (Jsonb({**r, "task": p["task"]}), *mine))
    except Exception as e:
        known = isinstance(e, analyze.ClipError); final = known or attempts >= maximum; log.exception("job %s failed", jid) if not known else log.info("job %s: %s", jid, e)
        msg = str(e) if known else "Processing failed. Your clip is safe. Try again, or export it as MP4 first."
        with db.transaction():
            r = db.execute("update job set status=%s, error=%s, stage=%s, run_after=now()+make_interval(secs=>%s) where id=%s and locked_by=%s and status='running' returning id", ("failed" if final else "queued", msg, "Failed" if final else "Waiting to try again", 5 * 4 ** (attempts - 1), *mine)).fetchone()
            if r and final and kind == "process": db.execute("update video_upload set status='failed' where id=%s", (vid,))

def housekeeping(db, store):
    """Recover crashed jobs, honour retention settings, and empty the storage deletion list."""
    db.execute("update job set status=case when attempts<max_attempts then 'queued' else 'failed' end, stage='Waiting to try again', error=case when attempts<max_attempts then null else 'Processing stopped unexpectedly. Try again.' end where status='running' and heartbeat_at<now()-make_interval(secs=>%s)", (STALE,))
    db.execute("update video_upload v set status='failed' where status='processing' and not exists(select 1 from job j where j.video_id=v.id and j.kind='process' and j.status in ('queued','running'))")
    with db.transaction():
        rows = db.execute("""delete from video_upload v using swimmer_profile p where p.user_id=v.user_id and ((p.video_retention_days is not null and v.created_at<now()-make_interval(days=>p.video_retention_days))
            or (v.status='pending' and v.created_at<now()-interval '1 day')) returning storage_key, proxy_key, poster_key""").fetchall()
        rows += db.execute("with old as (select id from \"user\" where is_demo and created_at<now()-interval '7 days') select storage_key, proxy_key, poster_key from video_upload where user_id in (select id from old)").fetchall()
        for k in {k for r in rows for k in r if k}: db.execute("insert into storage_deletion(key) values(%s) on conflict do nothing", (k,))
        db.execute("delete from \"user\" where is_demo and created_at<now()-interval '7 days'")
    for (k,) in db.execute("select key from storage_deletion limit 200").fetchall(): store.delete(k); db.execute("delete from storage_deletion where key=%s", (k,))
    db.execute("delete from rate_limit where window_start<now()-interval '1 day'"); db.execute("delete from auth_session where expires_at<now()")

def loop(n):
    signal.signal(signal.SIGINT, stop.set); signal.signal(signal.SIGTERM, stop.set); me = f"{socket.gethostname()}:{os.getpid()}"; store = storage.get(); tidy = 0.0
    while not stop.is_set():
        try:
            with psycopg.connect(DSN, autocommit=True) as db:
                log.info("ready")
                while not stop.is_set():
                    if n == 0 and time.time() - tidy > 10: tidy = time.time(); housekeeping(db, store)
                    row = db.execute(CLAIM, (me,)).fetchone()
                    if row: work(db, store, me, row)
                    else: stop.wait(0.7)
        except psycopg.Error as e: log.warning("database unavailable, retrying: %s", e); stop.wait(3)
        except Exception: log.exception("unexpected error"); stop.wait(3)

if __name__ == "__main__":
    if not DSN: sys.exit("Set DATABASE_URL")
    n = int(os.environ.get("WORKER_PROCESSES") or max(1, (os.cpu_count() or 2) // 2))
    for s in (signal.SIGTERM, signal.SIGINT): signal.signal(s, stop.set)
    ps = {i: mp.Process(target=loop, args=(i,)) for i in range(n)}; [p.start() for p in ps.values()]
    while not stop.is_set():
        stop.wait(2)
        for i, p in list(ps.items()):
            if not p.is_alive() and not stop.is_set(): log.warning("restarting worker %d", i); ps[i] = mp.Process(target=loop, args=(i,)); ps[i].start()
    for p in ps.values(): p.terminate()                 # each finishes its current clip, for up to 30 seconds
    for p in ps.values(): p.join(30)
    for p in ps.values():
        if p.is_alive(): p.kill()                       # the clip goes back to the queue
