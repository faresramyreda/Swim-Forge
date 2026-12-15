# Swimforge for developers

[Back to the user guide](../README.md)

The repository holds two versions built from the same code:

| | Offline file | Full version |
|---|---|---|
| Runs in | A browser, from one HTML file | Node.js, PostgreSQL and Python video workers |
| Data | That browser only | A database and private storage, with accounts |
| Coach and guardian links | Same device, or a PDF | Any device that can reach the server |
| AI models | No | Optional |
| Good for | One swimmer on one computer | A team, several devices, or hosting |

## Run the full version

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

On a phone the layout adapts, and the moon button switches to the dark theme. While the app runs only on your computer, its links open only on that computer. [Deploy it](#deploy) to use them elsewhere.

![Four pages of the full version on a phone](screenshots/mobile.jpg)

### Setup problems

| What you see | What to do |
|---|---|
| "Video processing is off" in the terminal | Install FFmpeg, run `npm run setup:worker`, then start the app again |
| A clip stays on "Waiting for a worker" | Same as above. The clip is safe and starts once the worker runs |
| Port 3000 is in use | `PORT=3001 npm run dev` (Mac, Linux or Git Bash) |
| A forgotten password | With the app running: `DATABASE_URL=postgres://swim:swim@127.0.0.1:5544/swimforge npm run reset-password -- name@example.com` |

## Build the offline file

```bash
npm install
npm run build:offline        # writes dist/Swimforge-Offline.html
npm run test:offline         # opens it from disk with the network off
```

`src/offline/` holds the browser stand-ins for the server: PostgreSQL compiled to WebAssembly (PGlite), IndexedDB for videos, a small router, and `analyze.ts`, the browser version of `worker/analyze.py`. Pages, API handlers, plan rules and measurements are the same files in both versions. To release a new one, copy it over `Swimforge-Offline.html` in the top folder.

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
