# Defainacaunda Films — Design Doc

**Date:** 2026-12-28
**Status:** Draft, pending approval

## Intent and why

A small, static web app that curates films whose iconic scenes land at **12:00:00 AM on New Year's Eve** if you press play at the right time. The site works two ways:

- Any day of the year: a **gallery** you browse for fun, like a film-nerd trivia poster wall.
- On December 31 (or on demand): a **countdown tool** that, given the user's timezone, tells them the exact local second to hit play on their own copy (streaming, Blu-ray, VLC) and then rides along with a synced karaoke-style subtitle overlay so they can confirm their player is in sync as the climax approaches.

The concept has to click within three seconds of landing: "watch these movies so the best scene hits at midnight". The hero of the landing page is one sentence plus a single example (Avengers: Endgame at 9:29:05 PM in your local time → "I am Iron Man" at midnight).

## Goals

- Static site, no backend, deployable to GitHub Pages from `main`.
- Zero runtime API dependencies. Everything (posters, data, SRT snippets) is committed to the repo.
- Gallery mode: browse all films with genre filter + text search.
- Countdown mode: per-film, timezone-aware countdown to the exact local press-play second.
- Timezone auto-detected from browser (`Intl`), with a dropdown override.
- "Now Playing" view (after press-play moment) with a synced timer and a karaoke-style SRT scroller for the last ~90 seconds before the climax.
- Each film links out to **IMDb** and **Letterboxd**.
- Data schema reserves a `torrent` field for a future addition, but no torrent UI is built now.
- Visual: classic cinema marquee (black background, warm gold serif, understated), with a **festive mode** that auto-enables on Dec 31 (dorado más saturado, light confetti).
- **Bilingual UI** (English + Spanish) via a minimal i18n layer. Language auto-detected from `navigator.language`, user can toggle in header. Climax lines and SRT snippets stay in the original English — that's the magic, not something to translate.

## Non-goals

- No in-browser video playback. The user plays the film on their own player. The site is a companion.
- No accounts, no persistence beyond `localStorage` (for last-used timezone and audio-cue preference).
- No CMS. Adding a film means editing JSON and committing a poster + SRT snippet.
- No support for ad-supported tiers with mid-roll ads. We tell the user, in the UI, to use an ad-free copy.
- No live auto-correction of edition drift (streaming bumpers, extended cuts). We provide a manual "offset" input and that's it.

## Anti-goals

Things that would make this a failure even if it technically works:

- **Needs API keys to run.** If someone forks the repo and has to configure anything before `index.html` works, we failed.
- **Doesn't work offline.** The whole point is "it's 23:50 on Dec 31, wifi is flaky, I hit refresh". It must work from cache.
- **Breaks on Dec 31.** This is literally a one-night-a-year tool. Any bug that surfaces that night is catastrophic. Favor conservative, well-tested logic over clever features.
- **Concept takes more than one paragraph to explain.** If a visitor has to read a FAQ to understand what the site is, we failed.

## Constraints

- GitHub Pages compatible: plain static files, no server-side rendering, no Node runtime.
- No build step. Vanilla ES modules, vanilla CSS. The repo you clone is the site that ships.
- Poster rights: use images from TMDB or Wikimedia sources, keep them small (<100 KB each, max ~800px tall), and include an `ATTRIBUTION.md` in `/posters/`. The builder settles sourcing per-film.
- SRT snippets must be hand-curated to the last **~90 seconds** leading into the climax, not full-film SRTs. (Shipping full third-party subtitles raises licensing issues and bloats the repo.) The snippets are short enough to qualify as fair-use quotation of the dialogue leading to one iconic line.
- Supports modern evergreen browsers only (Chrome, Firefox, Safari, Edge current). No IE, no polyfills.

## Approaches considered

### A — All static, zero dependencies (chosen)

Vanilla HTML/CSS/JS. All data (movies, posters, SRT snippets) committed to the repo. Hash-based routing (`#/`, `#/film/:id`, `#/film/:id/countdown`). Deploys to GitHub Pages as-is. Timezone via `Intl`. No build step, no package.json, no npm.

**Pros:** zero fragility, zero API keys, works offline, loads instantly, survives for years without maintenance. Crucial on Dec 31 night.

**Cons:** adding a new film is manual (edit JSON, add poster, add SRT snippet). Fine, since the catalog is ~22 fixed films.

### B — TMDB + OpenSubtitles dynamic

Fetch posters and metadata from TMDB at runtime, fetch full SRTs from OpenSubtitles, require users to supply API keys.

**Pros:** hi-res posters always, easy to add new films by title.

**Cons:** anyone forking has to configure keys; if TMDB rate-limits or goes down on Dec 31 night the tool is dead; full SRTs are hundreds of KB when we only need 90 seconds. Rejected.

### C — Hybrid: TMDB for posters, static for the rest

Posters fetched from TMDB at runtime, everything else static. Rejected for the same "it dies on Dec 31 if TMDB has a bad night" reason, and because there's no meaningful benefit for a 22-film fixed catalog over just committing the images once.

**Decision: A.**

## The how (decided here)

### File structure

```
/
├── index.html
├── main.js                  # entry, routing
├── styles.css               # single stylesheet
├── js/
│   ├── router.js            # hash-based router
│   ├── data.js              # loads /data/movies.json, caches
│   ├── gallery.js           # renders grid, filter, search
│   ├── detail.js            # renders film detail page
│   ├── countdown.js         # computes press-play time, renders countdown
│   ├── nowplaying.js        # ride-along timer + SRT karaoke
│   ├── srt.js               # parses .srt files into cue objects
│   ├── timezone.js          # auto-detect + override
│   ├── theme.js             # festive-mode auto-enable on Dec 31
│   └── i18n/
│       ├── index.js         # lang detection, toggle, t() helper
│       ├── en.js            # English strings
│       └── es.js            # Spanish strings
├── assets/
│   ├── cue.wav
│   ├── fonts/               # Cinzel (OFL), Inter (OFL) self-hosted
│   └── ATTRIBUTION.md
├── data/
│   └── movies.json          # the whole catalog
├── posters/
│   ├── tt4154796.jpg
│   ├── tt0167261.jpg
│   └── ATTRIBUTION.md
├── srt/
│   ├── tt4154796.srt        # last ~90s only
│   └── ...
├── docs/
│   └── superpowers/specs/   # this doc
└── README.md
```

### Data schema (`data/movies.json`)

Array of film objects:

```json
{
  "imdb_id": "tt4154796",
  "title": "Avengers: Endgame",
  "year": 2019,
  "genre": "Sci-Fi / Action",
  "cut": "Disney+ / Blu-ray",
  "runtime": "03:01:00",
  "cue_timestamp": "02:30:55",
  "scene_short": "Tony Stark snaps",
  "scene_long": "Tony Stark says \"I am Iron Man\" and snaps.",
  "climax_line": "I am Iron Man.",
  "poster": "posters/tt4154796.jpg",
  "srt": "srt/tt4154796.srt",
  "imdb_url": "https://www.imdb.com/title/tt4154796/",
  "letterboxd_url": "https://letterboxd.com/film/avengers-endgame/",
  "torrent": null
}
```

- `imdb_id` is the primary key and the filename stem for poster + SRT.
- `cue_timestamp` is `HH:MM:SS` measured from frame 0 of the user's cut.
- `climax_line` is the one-line payoff. Rendered large on the Now Playing view when the clock hits 00:00:00.
- `torrent` is reserved. Shape to be decided later, likely `{ "magnet": "...", "source": "..." }` or an array thereof. The builder adds the field (as `null`) to every entry now so the schema is stable.

### Seed film list (22 films)

Compiled from the sources pasted in brainstorming (Word of the Year List, Reddit r/movies, Hobbs Independent, Yahoo). Builder confirms Letterboxd slugs and gathers posters + SRT snippets per film:

| imdb_id | Title | Year | Cue | Climax | Genre |
|---|---|---|---|---|---|
| tt4154796 | Avengers: Endgame | 2019 | 2:30:55 | "I am Iron Man." | Sci-Fi / Action |
| tt4154756 | Avengers: Infinity War | 2018 | 2:12:51 | Thanos snaps | Sci-Fi / Action |
| tt0098635 | When Harry Met Sally… | 1989 | 1:29:33 | NYE speech & kiss | Rom-Com |
| tt1343092 | The Great Gatsby | 2013 | 0:30:03 | Gatsby's toast | Drama |
| tt0088763 | Back to the Future | 1985 | 1:40:53 | Clock tower lightning | 80s Classic |
| tt0075148 | Rocky | 1976 | 1:29:18 | Top of the stairs | Sports |
| tt0109830 | Forrest Gump | 1994 | 1:41:12 | NYE with Lt. Dan | Drama |
| tt0167261 | LOTR: The Two Towers (Extended) | 2002 | 2:46:42 | "So it begins" | Fantasy |
| tt0167260 | LOTR: The Return of the King | 2003 | 2:45:11 | Ring destroyed | Fantasy |
| tt1201607 | Harry Potter and the Deathly Hallows Pt. 2 | 2011 | 1:49:55 | Harry vs. Voldemort finale | Fantasy |
| tt0137523 | Fight Club | 1999 | 2:15:41 | Buildings collapse | Cult Classic |
| tt0076759 | Star Wars: A New Hope | 1977 | 1:57:15 | Death Star explodes | Sci-Fi / Action |
| tt0121766 | Star Wars: Revenge of the Sith | 2005 | 0:57:22 | "Hello there" | Sci-Fi / Action |
| tt0816692 | Interstellar | 2014 | 2:12:28 | Docking scene | Sci-Fi / Action |
| tt0133093 | The Matrix | 1999 | 2:01:05 | Neo stops the bullets | Sci-Fi / Action |
| tt1375666 | Inception | 2010 | 2:20:18 | Spinning top cuts to black | Sci-Fi / Action |
| tt4633694 | Spider-Man: Into the Spider-Verse | 2018 | 1:25:12 | Leap of Faith | Animation |
| tt0382932 | Ratatouille | 2007 | 1:34:50 | Ego's first bite | Animation |
| tt3783958 | La La Land | 2016 | 1:57:02 | Final knowing smile | Musical |
| tt0126029 | Shrek | 2001 | 0:01:28 | "All Star" opening | Animation |
| tt0298148 | Shrek 2 | 2004 | 1:18:45 | "Holding Out for a Hero" | Animation |
| tt1259521 | The Cabin in the Woods | 2012 | 1:29:53 | Giant hand rises | Horror |

### Genres

Finite set, decided here to keep the filter chips sane:
`Sci-Fi / Action`, `Fantasy`, `Rom-Com`, `Drama`, `Animation`, `80s Classic`, `Sports`, `Cult Classic`, `Horror`, `Musical`.

Builder assigns each film to exactly one, using the scraped data as a starting point.

### Routing

Hash-based, three routes:

- `#/` — gallery
- `#/film/:imdb_id` — film detail
- `#/film/:imdb_id/countdown` — countdown + now-playing (same view, two phases)

Hash routing is the only option that works on GitHub Pages without 404 fallbacks.

### Timezone handling

- On first load, read `Intl.DateTimeFormat().resolvedOptions().timeZone`. Store in `localStorage.tz`.
- UI dropdown lists ~30 common timezones (all continents) + the auto-detected one pinned at top. Changing it writes to `localStorage.tz`.
- Target moment: `Jan 1, 00:00:00` in the selected timezone, for the "next" NYE from today's date. Computed via `Intl.DateTimeFormat` with the selected timezone to render, and raw `Date` arithmetic for the diff.
- Press-play time = midnight − `cue_timestamp` − (user offset buffer, default 0s, selectable −2s / −1s / 0s / +1s / +2s for cast/stream drift).

### "Next NYE" semantics and grace window

To keep the site feeling alive year-round and safe around the actual midnight:

- "Target midnight" is the next `Jan 1, 00:00:00` strictly after now, in the selected timezone. **Exception:** between `Dec 31 00:00` and `Jan 1 06:00` (selected TZ), target stays locked on *that* NYE's midnight, even after it has passed. This prevents mid-watch users from seeing the whole UI flip at 00:01 into next year's countdown.
- Between Feb 1 and Dec 30: gallery renders as normal, film detail shows a note "Your press-play time for the next NYE is HH:MM:SS (TZ). Come back on Dec 31 for the live countdown." Pressing "Start countdown" from Feb–Dec still works and shows a day-level countdown (`in 184 d 06h 12m`).
- From Dec 30 onwards, countdown is live-seconds down to zero.

### Behavior when press-play time has already passed

On Dec 31 at 23:30 local, films with early press-play times are no longer start-from-zero playable. The detail page handles this:

- If `now < press_play_time`: normal `[START COUNTDOWN]` button.
- If `press_play_time ≤ now < press_play_time + runtime`: button becomes `[JOIN IN PROGRESS]`. Pressing it drops the user straight into the Phase 2 Now Playing view with the elapsed offset pre-filled, so they can scrub their own player to that point and hit play, and the karaoke overlay still lands the climax at midnight.
- If `now ≥ press_play_time + runtime`: button disabled, labeled `[TOO LATE TONIGHT]`, with a chip row below suggesting still-viable films ordered by shortest press-play-to-midnight gap.

### Festive mode window

`theme.js` enables festive mode from `Dec 31 00:00` to `Jan 1 23:59` in the user's selected timezone. This covers users still watching at 00:30, and the transition never happens during the climax.

### Search scope

Case-insensitive substring match across: `title`, `year`, `scene_short`, `scene_long`, `climax_line`. No fuzzy matching. Genre chips combine with search via AND.

### Internationalization (i18n)

- Two languages at launch: English (`en`) and Spanish (`es`).
- `js/i18n/en.js` and `js/i18n/es.js` each export a flat `{ key: string }` object. `js/i18n/index.js` exports `t(key, params?)` with `{0}`, `{1}` interpolation.
- Auto-detect: `navigator.language.startsWith('es') ? 'es' : 'en'`. Persisted to `localStorage.lang`.
- Header has a `[EN | ES]` toggle.
- **Not translated:** `climax_line`, SRT snippet text, film titles (kept in their canonical release title). These are content, not UI.
- Strings in data (e.g. `scene_short`, `scene_long`) are stored bilingually in the JSON:

```json
"scene_short": { "en": "Tony Stark snaps", "es": "Tony Stark chasquea" },
"scene_long":  { "en": "Tony Stark says \"I am Iron Man\" and snaps.",
                 "es": "Tony Stark dice \"I am Iron Man\" y chasquea." }
```

### Festive mode

- Default theme: black `#0a0a0a` background, warm gold `#d4a94b` accents, **Cinzel** (OFL) for titles, **Inter** (OFL) for body. Both self-hosted under `/assets/fonts/`.
- Festive variant (see window rule above): brighter gold `#f4c552`, slow confetti canvas in background (low density, decorative, no perf hit), and a "✨ 31/12 ✨" badge in the header.

### Pages

**Gallery (`#/`)**

Text sketch:

```
┌───────────────────────────────────────────────────┐
│  DEFAINACAUNDA FILMS                              │
│  Press play at the right time. The best scene     │
│  of each film lands at midnight on New Year's Eve.│
│                                                   │
│  Example: start Avengers: Endgame at 9:29:05 PM   │
│  (America/Argentina/Buenos_Aires). At 12:00:00 AM │
│  Tony Stark says "I am Iron Man".                 │
│                                                   │
│  [All] [Sci-Fi] [Fantasy] [Rom-Com] [Drama] ...   │
│  [ search films, scenes, lines...            🔍 ] │
│                                                   │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐              │
│  │POSTER│ │POSTER│ │POSTER│ │POSTER│              │
│  └──────┘ └──────┘ └──────┘ └──────┘              │
│  Endgame  Infinity  Rocky    Gatsby               │
│  2:30:55  2:12:51   1:29:18  0:30:03              │
└───────────────────────────────────────────────────┘
```

The example line is **dynamic**: it uses the auto-detected timezone and picks Endgame (or a random-but-stable film) so the concept lands immediately. This is the "understood in three seconds" lever.

**Film detail (`#/film/:imdb_id`)**

```
┌───────────────────────────────────────────────────┐
│  ← Back                                           │
│  ┌────────┐                                       │
│  │        │  AVENGERS: ENDGAME                    │
│  │ POSTER │  2019 · Sci-Fi / Action               │
│  │        │  Disney+ / Blu-ray cut                │
│  └────────┘                                       │
│                                                   │
│  The midnight scene                               │
│  At 02:30:55 — Tony Stark says "I am Iron Man".   │
│                                                   │
│  Press play at                                    │
│    9:29:05 PM  (America/Argentina/Buenos_Aires)   │
│    [ TZ ▾ ]   [ Offset: 0s ▾ ]                    │
│                                                   │
│  [ START COUNTDOWN ]                              │
│                                                   │
│  [ IMDb ↗ ]  [ Letterboxd ↗ ]                     │
└───────────────────────────────────────────────────┘
```

**Countdown + Now Playing (`#/film/:imdb_id/countdown`)**

Two phases, same route.

Phase 1 — countdown to press-play:

```
┌───────────────────────────────────────────────────┐
│  PRESS PLAY AT                                    │
│                                                   │
│           9 : 29 : 05  PM                         │
│       America/Argentina/Buenos_Aires              │
│                                                   │
│         — in  02 : 14 : 03 —                      │
│                                                   │
│  Avengers: Endgame                                │
│  Scene lands at 00:00:00                          │
│                                                   │
│  [ TZ ▾ ]  [ Offset ▾ ]  [ 🔔 audio cue ☐ ]       │
└───────────────────────────────────────────────────┘
```

At T-10s: large pulsing visual. At T-0: loud "ding" (if audio cue enabled) + screen flashes "PRESS PLAY NOW".

Phase 2 — Now Playing (after press-play moment has passed):

```
┌───────────────────────────────────────────────────┐
│  ● NOW PLAYING                                    │
│                                                   │
│  Avengers: Endgame                                │
│  02:29:12 / 02:30:55     Scene in 00:01:43        │
│                                                   │
│  ┌─────────────────────────────────────────────┐  │
│  │                                             │  │
│  │   Mr. Stark, I don't feel so good...        │  │ ← past line, faded
│  │                                             │  │
│  │   I don't want to go, I don't want to go.   │  │ ← current line, bright
│  │                                             │  │
│  │   (silence)                                 │  │ ← next line, dim
│  │                                             │  │
│  └─────────────────────────────────────────────┘  │
│                                                   │
│  [ I'm out of sync ▾ ]                            │
└───────────────────────────────────────────────────┘
```

At `cue_timestamp` exactly, `climax_line` fills the screen in large serif, and if festive mode is on, confetti blooms.

### SRT parsing and karaoke

- Parse `.srt` into `[{ start_ms, end_ms, text }]`.
- SRT timestamps are measured from film frame 0 (so cue 02:29:30,000 means 2h 29m 30s into the film).
- Site-local "film clock" starts at `press-play moment`. At any wall-clock time `t`, `film_t = t − press_play_time`.
- Render cues whose `start_ms ≤ film_t < end_ms` as the bright current line; the previous cue fades, the next appears dim.
- SRT snippets ship with cues anchored to real film timestamps (not re-based to 0), so the math is just subtraction.

### "I'm out of sync" button

If the user realizes their player drifted, this opens a small manual offset input ("my player is 3 seconds behind") that shifts the film clock. Writes to `sessionStorage` only (not persistent) because drift is per-session.

### Audio cue

- Pre-loaded single short WAV (`/assets/cue.wav`, ≤10 KB).
- Plays once at T-0 if the toggle is on.
- Toggle default off; persisted to `localStorage`.

## What's left to the builder

- **Poster sourcing** for each of the 22 films. ≤800px height, JPG ≤100 KB, named `posters/<imdb_id>.jpg`. Source URL and license in `posters/ATTRIBUTION.md`. Neutral placeholder of the same dimensions if rights are unclear.
- **SRT snippet curation** for each film: ~90-second file ending at `cue_timestamp` with the climax line as the last cue. English, trimmed from standard subs, timestamps anchored to real film time, saved at `srt/<imdb_id>.srt`.
- **Letterboxd URL verification** for each film (same-name remakes, slug variants).
- **Audio cue file** (`assets/cue.wav`): short warm chime ~1s, royalty-free, documented.
- **Font files**: Cinzel + Inter OFL releases downloaded into `assets/fonts/`, documented.
- **Timezone dropdown list**: choose ~30 common IANA zones (one per continent/region).
- **Confetti density and palette** in festive mode. Decoration only, must not affect countdown timing.
- **Spanish translation** of in-data fields (`scene_short.es`, `scene_long.es`) for each of the 22 films.

## Out of scope for this doc

Torrent integration (deferred; schema field reserved only).
