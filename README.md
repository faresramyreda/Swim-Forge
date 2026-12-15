# SWIMFORGE

World Class Swimming Coach & Gym & Nutrition

A swimming companion: goals and meets, a conservative training plan, check-ins, and frame-by-frame video review with honest measurements.

## [Download the offline app: Swimforge-Offline.html](https://github.com/faresramyreda/Swim-Forge/blob/main/Swimforge-Offline.html)

One file, 10 MB. No installation, no server and no internet needed.

1. Open the link above and select **Download raw file** (the arrow icon at the top right of the file). GitHub may say the file is too large to preview. That is normal.
2. Double-click the downloaded file to open it in Chrome or Edge on a computer.
3. Choose **Explore a sample** to look around, or **Set up my profile** to begin.

Your data stays in your own browser. [More about the offline file](#the-offline-file)

![Landing page with a start you can drag through](docs/screenshots/landing.jpg)

> The swimmer, times and sessions in these screenshots are invented, and the video is a drawing made for testing.

**Contents:** [Offline file](#the-offline-file) | [Start it](#start-it) | [How to use it](#how-to-use-it) | [Film a good clip](#film-a-good-clip) | [Common problems](#common-problems) | [Optional services](#what-needs-an-outside-service) | [For developers](#architecture)

## The offline file

[**Swimforge-Offline.html**](https://github.com/faresramyreda/Swim-Forge/blob/main/Swimforge-Offline.html) is the whole app in one 10 MB file. Download it, then double-click it. It needs no installation, server or internet.

- **Browser:** use the latest Chrome or Edge on a computer. It has been tested in Chrome. Firefox and Safari have not been tested, and may not read every video format.
- **Your data** stays in that browser on that device. Use **Settings**, then **Save a backup**, to protect it or move it.
- **Not included:** AI model answers, AVI files, and links that open on another device. To send a plan or report to a coach, save its page as a PDF.

Build it yourself with `npm run build:offline`. It appears in `dist/`. Test it with `npm run test:offline`.

## Start it

You need three free programs:

| Program | Windows | Mac | Ubuntu or Debian |
|---|---|---|---|
| Node.js 22+ | [nodejs.org](https://nodejs.org) | [nodejs.org](https://nodejs.org) | [nodejs.org](https://nodejs.org) |
| Python 3.10+ | [python.org](https://www.python.org/downloads/) | [python.org](https://www.python.org/downloads/) | `sudo apt install python3 python3-venv` |
| FFmpeg | `winget install ffmpeg` | `brew install ffmpeg` | `sudo apt install ffmpeg` |

Then, in a terminal:

```bash
git clone https://github.com/faresramyreda/Swim-Forge
cd Swim-Forge
npm install
npm run setup:worker     # Python packages for video processing, needed once
npm run dev              # database, video worker and web app together
```

Open **http://localhost:3000**. Press `Ctrl+C` in the terminal to stop. Next time, only `npm run dev` is needed.

Your data stays on your computer, in the `.data` folder. For a faster version, run `npm run build` once, then use `npm start`.

## How to use it

### 1. Look around first

Choose **Explore a sample account** on the first page. It opens a filled-in account with a plan, race times and two reviewed clips. Change anything you like: it is private to you and is deleted after seven days.

### 2. Create your account

Choose **Create account**, then answer seven short steps: age range, swimming level, events and best times, a normal week, equipment, next meet, and height and weight. Most can be skipped.

- Enter the week you swim **now**, not the one you hope for. The plan never goes above it.
- Height and weight are optional and never affect the plan.

**Under 18?** Go to **Settings**, choose **Create guardian link**, and send it to a parent or guardian. Plans and sharing open once they approve. Video also needs them to allow video storage on the same page.

While the app runs only on your computer, its links open only on that computer. Let your guardian or coach use it there, or [deploy the app](#deploy) to send links to other people.

### 3. Set goals and add a meet

On **My goals**, choose **Add a goal**. There are three kinds: next session, this season and long term. A goal with a target time shows the gap to your recorded best, and suggests a talk with your coach when the gap is large.

Choose **Add a meet** for a countdown and training phases built around the date.

![Goals for the next session and this season](docs/screenshots/goals.jpg)

### 4. Create your training plan

On the **Dashboard**, choose **Create my plan**. You get four weeks of pool sessions and dryland work, with rest days and a lighter week where it fits.

![Dashboard with the meet countdown, today's session and the weekly focus](docs/screenshots/dashboard.jpg)

**Training plan** shows every week. The orange line marks today.

![Training plan by week](docs/screenshots/plan.jpg)

- **Share with my coach** makes a link where they can comment, approve and lock the plan.
- **Lock plan** stops any change until you unlock it.
- **Rebuild from today** makes a new plan after you change your profile or meets. Logged sessions are kept.

### 5. Do a session and log it

Open a session to see the sets, why it is in the plan, and what to do with less time. Afterwards, choose **Log as completed** or **I missed this one**. Missed sessions are never added back.

![A session with its sets and the log form](docs/screenshots/session.jpg)

### 6. Check in

**Check-ins** takes about a minute a day: how it went, energy, sleep, and any pain or illness. There is a short weekly review on the same page.

![Daily check-in](docs/screenshots/checkin.jpg)

- After poor sleep, low energy or hard sessions, a **suggestion** may appear for lighter days. Nothing changes until you accept it.
- If you report pain, illness, dizziness or unusual fatigue, **training pauses** and sessions are hidden until you confirm that you are ready.

### 7. Review a video

**Upload.** On **Video analysis**, choose **Upload a clip**. Pick the file, trim it if you want, and describe what is in it. Say **Yes** if the start signal or the 15 m marker is in the clip, because those unlock the start measurements.

![Describing a clip before upload](docs/screenshots/upload.jpg)

**Events.** Processing takes a few seconds for a short clip. Then move to the exact frame and choose what happens in it.

![Marking events on exact frames](docs/screenshots/video-events.jpg)

| To do this | Use |
|---|---|
| Move one frame | Left and right arrow keys, after clicking the video |
| Move ten frames | Shift with an arrow key |
| Play or pause | Space |
| Jump anywhere | Click the dark lane under the video |
| Use the detected start beep | **Listen**, then **Use this signal** |
| Get help with the first movement | **Find first movement for me**, then draw a box around the swimmer on the block |

Not sure what counts as a breakout or a catch? Open **How each event is defined**.

**Distance.** Choose **Add a reference**, click a pool marking on the swimmer's lane, and type its distance from the wall. Three or more correct for perspective.

![Setting the scale from pool markings](docs/screenshots/video-distance.jpg)

**Technique.** Answer what you can see, ideally with your coach. Choose **Can't see** when you are unsure.

![Technique checklist](docs/screenshots/video-technique.jpg)

**Report.** Choose **Finish and save report**. You get up to three things to work on, each with a cue and a drill, and every measurement with its method, uncertainty and confidence. The top points also appear on your dashboard and shape your next plan.

![A finished report](docs/screenshots/video-report.jpg)

**Compare.** With two finished reports, choose **Compare clips**. The table tells you when a change is too small to trust.

![Comparing two clips](docs/screenshots/compare.jpg)

### 8. Follow your progress

**Progress** shows personal bests, race history, sessions per week and video measurements. Add times one by one, or choose **Import CSV** with a file like this:

```csv
date,distance,stroke,course,time,meet
2026-11-11,100,freestyle,lcm,59.64,Autumn open
2026-11-11,200,freestyle,lcm,2:10.38,Autumn open
```

`course` is `lcm` (50 m pool), `scm` (25 m) or `scy` (25 yards). The `meet` column is optional.

![Personal bests and race history](docs/screenshots/progress.jpg)

### 9. Ask the companion

**Training companion** answers from your own records: your next session, your progress, a training term, or questions to take to your coach. It sends pain, weight and supplement questions to the right person instead of answering them.

![The training companion](docs/screenshots/companion.jpg)

### 10. Work with your coach

Your coach needs no account. They open your link, read the plan or the video report, and leave a comment. Links last 30 days, and you can end them in **Settings** under **Active links**.

![What a coach sees](docs/screenshots/coach-view.jpg)

### On a phone, and in the dark

The layout adapts to small screens, and the moon button switches to the dark theme.

![Four pages on a phone](docs/screenshots/mobile.jpg)

## Film a good clip

- Use a tripod, or rest the phone on something solid. Distances need a still camera.
- Film at **60 frames per second or more**, in good light, with the whole swimmer in view.
- Upload the original file. Exported slow motion cannot be timed.
- Ask permission from anyone who can be recognised.

| To review | Film from |
|---|---|
| Start and 15 m | The side, level with the block, in one recording that includes the beep and the 15 m marker |
| Underwater and breakout | The side, with lane or floor markings visible |
| Stroke and catch | Underwater, from the side or front quarter, for at least five cycles |
| Head and breathing | The side or front quarter, for at least three breaths |
| Flip turn | The side at the wall, from the last strokes in to the breakout |

## Common problems

| What you see | What to do |
|---|---|
| "Video processing is off" in the terminal | Install FFmpeg, run `npm run setup:worker`, then start the app again |
| A clip stays on "Waiting for a worker" | Same as above. The clip is safe and starts once the worker runs |
| A measurement says it is not available | Open "not available, and why" in the report. It names the missing mark or the filming problem |
| Port 3000 is in use | Set another one: `PORT=3001 npm run dev` (Mac, Linux or Git Bash) |
| You forgot your password | Set `DATABASE_URL` to your database, keep the app running, and run `npm run reset-password -- name@example.com`. For the built-in database it is `postgres://swim:swim@127.0.0.1:5544/swimforge` |

## What needs an outside service

| Feature | Without setup | To turn it on |
|---|---|---|
| Accounts, goals, plan, check-ins, progress | Works | Nothing |
| Video processing and measurements | Works | FFmpeg and Python, as above |
| Companion chat | Answers from built-in rules and your records, and says so | `AI_API_KEY` (see `.env.example`), then the swimmer turns on AI processing in Settings |
| AI technique suggestions | Hidden | As above, with a model that accepts images and `AI_VISION=true` |
| Cloud video storage | Files on local disk | `STORAGE_DRIVER=s3` and the `S3_` values |
| Email | Not included. Guardian and coach links are copied by hand. Reset a password with `npm run reset-password -- name@example.com` | Would need an email provider |

## How video analysis works

The worker reads every frame and the sound. It reports frame timing, dropped frames, edits, slow motion, sharpness and camera movement, and finds start beeps. A person then confirms key events on exact frames. The app calculates times, distances and rates from those marks.

**It does not recognise technique or track joints by itself.** Technique points come from a person's answers to a checklist, or from an AI model's suggestions, which are labelled until a person confirms them. Force and catch strength are never reported.

Accuracy has been checked against two drawn clips with known event times, not real pool footage. Expect real splash, glare and noise to make automatic suggestions weaker. Marks you confirm by eye are unaffected.

- `src/lib/video/measure.ts`: every metric, its method, its uncertainty and when it refuses to answer
- `src/lib/video/checklist.ts`: technique points, cues and priority weights
- `worker/analyze.py`: frame, sound and motion processing

## Architecture

```
Browser ── Next.js (pages and API) ── PostgreSQL ── video workers (Python, OpenCV, FFmpeg)
   └────────── signed, expiring links ────────── private storage (disk or S3) ──┘
```

- **Next.js, React, TypeScript, Tailwind.** One codebase for pages and API. Every API handler goes through `src/lib/api.ts`: sign-in, same-origin check, rate limit, validation.
- **PostgreSQL with Drizzle.** Drizzle replaces Prisma because its migrations need no downloaded engine. The schema is in `src/db/schema.ts`.
- **The queue is a table.** Workers claim jobs with `FOR UPDATE SKIP LOCKED`, so there is no Redis to run. A crashed worker's clip returns to the queue after 90 seconds, for up to three attempts.
- **Python for video.** One decode pass makes both the playback copy and the analysis frames.

### Handling more video

Run more workers: `WORKER_PROCESSES=4`, or start `python worker/main.py` on more machines with the same database and S3 storage. The web app never decodes video. In testing on two CPU cores, 12 clips of 10 seconds (7,560 frames at 720p) took about 30 seconds.

## Safety rules in code

- Plans never exceed the sessions, minutes or distance a swimmer reports. Suggestions can only reduce load, and change nothing until accepted. A locked plan cannot be changed.
- Symptoms in a check-in hide all sessions until the swimmer resumes.
- Chat questions about weight, pain, supplements, breath-holds and similar get fixed replies before any AI model is called (`src/lib/safety.ts`).
- Under 18, plans, video and sharing need a guardian's approval. Their identity cannot be verified.

## Deploy

Docker: set `DB_PASSWORD` and `APP_SECRET`, then `docker compose up --build`. Add workers with `--scale worker=4`.

Without Docker: set the values in `.env.example`, run `npm run db:migrate`, `npm run build` and `npx next start`, and run `python worker/main.py` beside it. Use HTTPS, back up the database, and keep the storage bucket private. For S3, allow `GET` and `PUT` from your domain in the bucket's CORS settings, with the `content-type` and `range` headers.

Before real swimmers use it, have a qualified coach review the training templates, and get legal advice on children's data in your country.

## Tests

```bash
npm test                 # measurement, plan and safety rules
npm run test:worker      # video processing (pip install pytest)
npm run build && npx playwright install chromium && npm run test:e2e
npm run test:services    # S3, AI providers, crash recovery, load (pip install "moto[server]")
```

After a schema change, run `npm run db:generate`.
