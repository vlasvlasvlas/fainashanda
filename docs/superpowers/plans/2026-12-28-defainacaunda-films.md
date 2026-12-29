# Defainacaunda Films Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a static, zero-dependency bilingual web app that curates 22 films whose iconic scenes land at 12:00:00 AM on New Year's Eve if you press play at the right time.

**Architecture:** Hash-routed single-page app rendered by pure view functions that return HTML strings. Timezone math and SRT parsing are pure, heavily tested. DOM lifecycle (timers, event delegation) is a thin shell on top. All data (`data/movies.json`), posters, SRT snippets, fonts, and the audio cue are committed to the repo. Tests run with Node's built-in `node:test` runner — zero npm dependencies at any stage.

**Tech Stack:** Vanilla HTML/CSS/ES modules. `Intl` for timezone/locale. `node:test` for tests. GitHub Pages for hosting.

**Spec:** `docs/superpowers/specs/2026-12-28-defainacaunda-films-design.md`

## Global Constraints

- Static site, GitHub Pages compatible. No build step. The repo you clone is the site that ships.
- Zero runtime dependencies. No npm packages, no CDNs. Fonts and audio are committed under `/assets/`.
- Works offline from first paint on. No `fetch` to anywhere except same-origin files.
- Vanilla ES modules (`<script type="module">`) and vanilla CSS. Modern evergreen browsers only.
- Theme palette: background `#0a0a0a`, default gold `#d4a94b`, festive gold `#f4c552`. Serif **Cinzel** for titles, sans **Inter** for body, both OFL, self-hosted under `/assets/fonts/`.
- Posters ≤100 KB JPG, ≤800 px tall, named `posters/<imdb_id>.jpg`.
- SRT snippets are ≤~90 seconds of dialogue ending at `cue_timestamp`, saved at `srt/<imdb_id>.srt`, timestamps anchored to real film time (not re-based to zero).
- Languages at launch: English (`en`) and Spanish (`es`). Climax lines and SRT text are **not** translated; UI chrome and `scene_short`/`scene_long` are.
- Seed catalog: exactly the 22 films listed in the spec, by `imdb_id`.

## Review Focus

Spec-implied inputs or failure modes that no task's happy-path test exercises but that would hurt a user. For each, the test that pins it is added to the owning task.

1. **Browser tab throttling / suspended timers.** When the countdown tab is backgrounded for several seconds, `setInterval` and `requestAnimationFrame` drift or pause. On focus, the displayed time must re-sync from `Date.now()` rather than from an accumulated tick count. Owned by Task 8.
2. **Timezone with DST transition inside the NYE night.** For a zone that shifts DST at some point on Dec 31 or Jan 1, computing midnight by "UTC + fixed offset" is wrong. `nextNYEMidnight` must use `Intl.DateTimeFormat` with the IANA zone, not a cached numeric offset. Owned by Task 3.
3. **Film whose press-play time has passed when the user lands on detail.** Detail button must correctly pick between `[START COUNTDOWN]`, `[JOIN IN PROGRESS]`, and `[TOO LATE TONIGHT]` across all three ranges, including the boundary seconds. Owned by Task 7.
4. **Malformed SRT input.** Overlapping cues, out-of-order indices, Windows `\r\n` line endings, blank text lines inside a cue, trailing whitespace. Parser must not throw; renderer must skip gracefully. Owned by Task 4.
5. **`navigator.language` returns a regional tag like `es-AR` or `pt-BR`.** Language detection must prefix-match to the base language, defaulting to `en` only when there is no `es*` match. Owned by Task 2.

---

## File structure

```
/
├── index.html                      # <div id="app"></div> + module script
├── main.js                         # wires router + state
├── styles.css                      # one stylesheet, CSS vars for theme
├── js/
│   ├── router.js                   # hash router
│   ├── data.js                     # loads data/movies.json
│   ├── gallery.js                  # grid + filter + search
│   ├── detail.js                   # film detail + 3-state CTA
│   ├── countdown.js                # Phase 1 countdown + timer
│   ├── nowplaying.js               # Phase 2 ride-along + SRT karaoke
│   ├── srt.js                      # SRT parser + active-cue lookup
│   ├── timezone.js                 # TZ math, press-play, nextNYEMidnight
│   ├── theme.js                    # festive window + confetti
│   └── i18n/
│       ├── index.js                # detect, get/set, t()
│       ├── en.js                   # English strings
│       └── es.js                   # Spanish strings
├── data/
│   └── movies.json                 # 22 films
├── posters/
│   ├── tt4154796.jpg               # etc, 22 posters
│   └── ATTRIBUTION.md
├── srt/
│   ├── tt4154796.srt               # etc, 22 snippets
│   └── ATTRIBUTION.md
├── assets/
│   ├── cue.wav
│   ├── fonts/                      # Cinzel, Inter (OFL)
│   └── ATTRIBUTION.md
├── tests/
│   └── *.test.js
├── docs/superpowers/specs/         # design doc (committed)
├── docs/superpowers/plans/         # this plan (committed)
├── README.md
├── LICENSE                         # MIT
└── .gitignore
```

Tests run with `node --test tests/*.test.js`.

---

### Task 1: Scaffold repo, data schema, data loader

**Files:**
- Create: `index.html` (placeholder with `<div id="app"></div>` and `<script type="module" src="main.js"></script>`)
- Create: `main.js` (empty stub exporting nothing)
- Create: `styles.css` (empty for now)
- Create: `.gitignore`, `LICENSE` (MIT), `README.md` (one-paragraph pitch in both languages + `python3 -m http.server 8000` note)
- Create: `data/movies.json` (array of 22 entries, from the spec's seed table; `poster` and `srt` paths filled in, actual files land in Task 10)
- Create: `js/data.js`
- Create: `tests/data.test.js`

**Interfaces:**
- Produces from `js/data.js`:
  - `loadMovies(baseURL?: string): Promise<Movie[]>` — fetches `data/movies.json`, validates shape, returns array.
  - Type `Movie`: `{ imdb_id, title, year, genre, cut, runtime, cue_timestamp, scene_short: {en,es}, scene_long: {en,es}, climax_line, poster, srt, imdb_url, letterboxd_url, torrent }`.
  - `validateMovie(obj): string[]` — returns array of error messages; empty means valid.

- [ ] **Step 1: Write failing tests**

```js
// tests/data.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateMovie } from '../js/data.js'

test('movies.json has exactly 22 entries', async () => {
  const text = await readFile(new URL('../data/movies.json', import.meta.url), 'utf8')
  const data = JSON.parse(text)
  assert.equal(data.length, 22)
})

test('every movie passes schema validation', async () => {
  const text = await readFile(new URL('../data/movies.json', import.meta.url), 'utf8')
  const data = JSON.parse(text)
  for (const m of data) {
    assert.deepEqual(validateMovie(m), [], `invalid: ${m.imdb_id}`)
  }
})

test('validateMovie flags missing required fields', () => {
  const errors = validateMovie({ imdb_id: 'tt1' })
  assert.ok(errors.length > 0)
  assert.ok(errors.some(e => e.includes('title')))
})

test('validateMovie accepts torrent: null and torrent object', () => {
  const base = { imdb_id: 'tt1', title: 'X', year: 2020, genre: 'Drama', cut: 'Standard',
    runtime: '01:30:00', cue_timestamp: '01:29:00',
    scene_short: {en: 'a', es: 'a'}, scene_long: {en: 'b', es: 'b'},
    climax_line: 'c', poster: 'posters/tt1.jpg', srt: 'srt/tt1.srt',
    imdb_url: 'https://imdb.com/title/tt1/', letterboxd_url: 'https://letterboxd.com/film/x/' }
  assert.deepEqual(validateMovie({ ...base, torrent: null }), [])
  assert.deepEqual(validateMovie({ ...base, torrent: { magnet: 'magnet:?xt=...', source: 'YTS' } }), [])
})
```

- [ ] **Step 2: Run — expect failures (`validateMovie is not a function`, no `movies.json`)**

```
node --test tests/data.test.js
```

- [ ] **Step 3: Create `data/movies.json`** with the 22 entries from the spec seed table. For each: fill the metadata, `torrent: null`, English `scene_short`/`scene_long` from the spec, Spanish translations provided by the implementer (concise, same meaning). `imdb_url` is `https://www.imdb.com/title/<imdb_id>/`; `letterboxd_url` uses the canonical slug (implementer verifies in Task 10 for the poster/SRT pass — for now, use the lowercase kebab-case title + year if unambiguous).

- [ ] **Step 4: Implement `js/data.js`**

```js
export async function loadMovies(baseURL = '') {
  const res = await fetch(`${baseURL}data/movies.json`)
  if (!res.ok) throw new Error(`Failed to load movies: ${res.status}`)
  return res.json()
}

export function validateMovie(m) { /* required keys, type checks */ }
```

Required keys for `validateMovie`: `imdb_id`, `title`, `year`, `genre`, `cut`, `runtime`, `cue_timestamp`, `scene_short.en`, `scene_short.es`, `scene_long.en`, `scene_long.es`, `climax_line`, `poster`, `srt`, `imdb_url`, `letterboxd_url`. `torrent` must be `null` or an object.

- [ ] **Step 5: Run — expect pass**

- [ ] **Step 6: Commit**

```
git init
git add -A
git commit -m "scaffold: repo structure, 22-film catalog, data loader"
```

---

### Task 2: i18n layer

**Files:**
- Create: `js/i18n/en.js`, `js/i18n/es.js`, `js/i18n/index.js`
- Create: `tests/i18n.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces from `js/i18n/index.js`:
  - `detectLanguage(navLang: string): 'en' | 'es'`
  - `getLanguage(storage?: Storage): 'en' | 'es'`
  - `setLanguage(lang: 'en' | 'es', storage?: Storage): void`
  - `t(key: string, params?: Record<string, string|number>, lang?: 'en'|'es'): string`
  - Strings dictionaries exported as default objects from `en.js` and `es.js`.

- [ ] **Step 1: Write failing tests**

Tests cover:
- `detectLanguage('es')` → `'es'`; `detectLanguage('es-AR')` → `'es'`; `detectLanguage('pt-BR')` → `'en'`; `detectLanguage('')` → `'en'`. **(covers Review Focus 5)**
- `t('gallery.title')` returns Spanish string when lang is `'es'`, English when `'en'`.
- `t('countdown.in', { time: '02:14:03' })` interpolates `{time}`.
- Unknown key returns the key itself (debug-friendly fallback).
- `setLanguage('es', mockStorage)` then `getLanguage(mockStorage)` → `'es'`.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement strings in `en.js` and `es.js`**

Minimum keys for v1: `gallery.title`, `gallery.subtitle`, `gallery.example`, `gallery.search_placeholder`, `genre.all`, plus one per genre, `detail.scene_header`, `detail.press_play_at`, `detail.start_countdown`, `detail.join_in_progress`, `detail.too_late_tonight`, `detail.imdb`, `detail.letterboxd`, `countdown.press_play_at`, `countdown.in`, `countdown.scene_lands`, `countdown.audio_cue`, `countdown.press_play_now`, `nowplaying.label`, `nowplaying.scene_in`, `nowplaying.out_of_sync`, `common.back`, `common.timezone`, `common.offset`, `festive.badge`.

- [ ] **Step 4: Implement `js/i18n/index.js`**

- [ ] **Step 5: Run — expect pass**

- [ ] **Step 6: Commit**

---

### Task 3: Timezone and countdown math

**Files:**
- Create: `js/timezone.js`
- Create: `tests/timezone.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces from `js/timezone.js`:
  - `parseHMS(s: string): number` — `'02:30:55'` → `9055` seconds. Throws `TypeError` on malformed.
  - `formatHMS(seconds: number): string` — inverse, always `HH:MM:SS`.
  - `detectTimezone(): string` — `Intl.DateTimeFormat().resolvedOptions().timeZone`.
  - `getTimezone(storage?: Storage): string`
  - `setTimezone(tz: string, storage?: Storage): void`
  - `listTimezones(detected: string): {value: string, label: string}[]` — ~30 common zones with detected pinned at top.
  - `nextNYEMidnight(now: Date, tz: string): Date` — returns the `Date` representing Jan 1 00:00:00 in `tz`, next strictly after `now`, with grace window: if `now` falls between Dec 31 00:00 and Jan 1 06:00 local, return that same NYE's midnight (even if already past).
  - `computePressPlayAt(nyeMidnight: Date, cueSeconds: number, offsetSec: number): Date` — subtracts `cueSeconds + offsetSec`.
  - `formatLocalTime(d: Date, tz: string, lang: 'en'|'es'): string` — `'9:29:05 PM'` for en, `'21:29:05'` for es (24h).
  - `filmStatus(now: Date, pressPlayAt: Date, runtimeSec: number): 'future' | 'in_progress' | 'too_late'`.

- [ ] **Step 1: Write failing tests**

Tests cover:
- `parseHMS('02:30:55') === 9055`; `parseHMS('0:30:03') === 1803`; `parseHMS('bad')` throws.
- `formatHMS(9055) === '02:30:55'`; roundtrip property.
- `nextNYEMidnight(new Date('2026-06-15T12:00:00Z'), 'America/Argentina/Buenos_Aires')` returns the instant equal to `2027-01-01T03:00:00Z` (UTC-3, no DST).
- `nextNYEMidnight(new Date('2027-01-01T04:00:00Z'), 'America/Argentina/Buenos_Aires')` (01:00 AR, inside grace) returns `2027-01-01T03:00:00Z`.
- `nextNYEMidnight(new Date('2027-01-01T10:00:00Z'), 'America/Argentina/Buenos_Aires')` (07:00 AR, past grace) returns next year's midnight.
- **DST case (Review Focus 2):** `nextNYEMidnight(new Date('2026-12-31T12:00:00Z'), 'Pacific/Auckland')` returns the correct NZDT-adjusted midnight. Compare to `Intl.DateTimeFormat` of the returned instant in `Pacific/Auckland` reporting `01/01` `00:00:00`.
- `computePressPlayAt(nyeMidnight, parseHMS('02:30:55'), 0)` returns midnight minus 9055 seconds.
- `filmStatus(now, pressPlayAt, 10800)` returns `'future'` / `'in_progress'` / `'too_late'` across the three ranges, including boundary equality.
- `listTimezones('America/Argentina/Buenos_Aires')[0].value === 'America/Argentina/Buenos_Aires'`.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement**

Implementation note for `nextNYEMidnight`: use `Intl.DateTimeFormat(tz, { year, month, day, hour, minute, second })` to find a UTC instant whose formatted-in-`tz` value equals `YYYY-01-01 00:00:00`. Binary search over a small range is unnecessary; compute the year-boundary via the `formatToParts` trick: find year of `now` in `tz`, construct a candidate for Jan 1 of year+1 using an iterative adjustment loop (≤2 iterations).

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Commit**

---

### Task 4: SRT parser

**Files:**
- Create: `js/srt.js`
- Create: `tests/srt.test.js`
- Create: `tests/fixtures/sample.srt`, `tests/fixtures/malformed.srt`

**Interfaces:**
- Produces from `js/srt.js`:
  - Type `Cue: { start_ms: number, end_ms: number, text: string }`.
  - `parseSRT(text: string): Cue[]` — tolerant parser. Strips HTML tags, decodes common entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&#39;`), handles CRLF, skips cues with unparseable timestamps rather than throwing.
  - `findActive(cues: Cue[], filmMs: number): { prev?: Cue, current?: Cue, next?: Cue }`.

- [ ] **Step 1: Write failing tests**

Tests cover:
- Well-formed SRT with 3 cues parses to 3 `Cue` objects with correct `start_ms`, `end_ms`, `text`.
- CRLF file parses identically to LF.
- `<i>text</i>` is stripped to `text`.
- `&amp;` → `&`.
- **Malformed SRT (Review Focus 4):** input with out-of-order indices, overlapping cues, blank line inside dialogue, trailing whitespace, one unparseable timestamp block. Parser returns the valid cues; count matches expectation.
- `findActive(cues, filmMs)` correctly identifies prev/current/next at various instants, including before all cues, between cues, and after all cues.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Commit**

---

### Task 5: Router, shell HTML, base CSS

**Files:**
- Modify: `index.html` — real head with title/meta/fonts/css link, `<div id="app"></div>`, `<script type="module" src="main.js"></script>`.
- Modify: `main.js` — boot: loadMovies, init i18n, init router, mount initial route.
- Modify: `styles.css` — CSS variables for theme, base typography, layout primitives, utility classes for the components ahead. Uses Cinzel + Inter via `@font-face` from `/assets/fonts/`.
- Create: `js/router.js`
- Create: `tests/router.test.js`

**Interfaces:**
- Consumes from previous tasks: `loadMovies`, `getLanguage`, `getTimezone`, `t`.
- Produces from `js/router.js`:
  - `createRouter(routes: Array<{pattern: RegExp, handler: (params: string[]) => void}>, { onNotFound }): { start(): void, navigate(hash: string): void }`.
  - Patterns matched in order. `handler` receives captured groups.
  - Routes used in `main.js`: `/^#\/?$/` → gallery, `/^#\/film\/([^/]+)$/` → detail, `/^#\/film\/([^/]+)\/countdown$/` → countdown.

- [ ] **Step 1: Write failing tests** for `createRouter`

Tests cover: `navigate('#/')` triggers gallery handler; `navigate('#/film/tt123')` triggers detail with `['tt123']`; unknown hash triggers `onNotFound`. Use a stub `window` with `location.hash` and `addEventListener('hashchange')`.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement `js/router.js`**

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Build `index.html`, `main.js`, `styles.css` base**

`main.js` boots: load movies, resolve initial language and TZ, instantiate router with placeholder handlers that render `t('...')` into `#app`. `styles.css` defines:
```
:root {
  --bg: #0a0a0a; --fg: #efe7d6; --gold: #d4a94b; --gold-festive: #f4c552;
  --font-serif: 'Cinzel', serif; --font-sans: 'Inter', system-ui, sans-serif;
}
body[data-festive="true"] { --gold: var(--gold-festive); }
```
`@font-face` blocks reference `assets/fonts/Cinzel-*.woff2` and `assets/fonts/Inter-*.woff2` (files land in Task 10; CSS references them now).

- [ ] **Step 6: Manual smoke** — run `python3 -m http.server 8000`, open `http://localhost:8000`, confirm page loads, title appears, no console errors beyond the still-missing font files.

- [ ] **Step 7: Commit**

---

### Task 6: Gallery view

**Files:**
- Create: `js/gallery.js`
- Modify: `main.js` (wire gallery route)
- Modify: `styles.css` (grid, chips, search)
- Create: `tests/gallery.test.js`

**Interfaces:**
- Consumes: `Movie[]` from Task 1, `t` from Task 2, `formatLocalTime`, `nextNYEMidnight`, `computePressPlayAt`, `parseHMS` from Task 3.
- Produces from `js/gallery.js`:
  - `filterMovies(movies: Movie[], { genre?: string, query: string, lang: 'en'|'es' }): Movie[]`
  - `renderGallery(movies: Movie[], state: { tz: string, lang: 'en'|'es', now: Date, genre?: string, query: string }): string` — returns HTML.
  - `attachGalleryEvents(root: HTMLElement, onChange: (newState) => void): void` — delegates clicks on chips and input to update state.

- [ ] **Step 1: Write failing tests**

Tests cover `filterMovies`:
- No filter → all 22.
- `genre: 'Fantasy'` → only fantasy films.
- `query: 'stark'` → Endgame (`climax_line` match), case-insensitive.
- `query: '1985'` → Back to the Future (year match).
- `query: 'ring'` → Return of the King (climax match).
- Combined `genre: 'Animation'` + `query: 'spider'` → Spider-Verse only.

Tests cover `renderGallery`:
- Output HTML string contains `t('gallery.title')`.
- Output contains hero example line with a `<time>` or marked span holding a valid `HH:MM:SS` press-play time for Endgame in the given TZ.
- Output contains one card element per filtered movie (assert count via regex on a stable class, e.g. `/class="card"/g`).
- Each card contains an `<a href="#/film/<imdb_id>">`.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement** `filterMovies`, `renderGallery`, `attachGalleryEvents`.

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Wire gallery route in `main.js`**, add grid/chip/search CSS.

- [ ] **Step 6: Manual smoke** — open site, verify 22 cards render, filter by Fantasy chip reduces to 3, typing "stark" reduces to 1.

- [ ] **Step 7: Commit**

---

### Task 7: Film detail view with 3-state CTA

**Files:**
- Create: `js/detail.js`
- Modify: `main.js` (wire detail route)
- Modify: `styles.css` (detail layout)
- Create: `tests/detail.test.js`

**Interfaces:**
- Consumes: `Movie` from Task 1, `t` from Task 2, `nextNYEMidnight`, `computePressPlayAt`, `parseHMS`, `formatLocalTime`, `filmStatus` from Task 3.
- Produces from `js/detail.js`:
  - `renderDetail(movie: Movie, state: { now: Date, tz: string, lang: 'en'|'es', offsetSec: number }): string`
  - Button has a stable `data-cta` attribute whose value is `'start'`, `'join'`, or `'disabled'` matching `filmStatus`.

- [ ] **Step 1: Write failing tests**

Tests cover (using a fixed Endgame movie object):
- Normal case (`now` well before `pressPlayAt`): HTML contains `data-cta="start"` and the start-countdown label from i18n.
- **`now` after `pressPlayAt` but within runtime (Review Focus 3):** `data-cta="join"`, label matches `detail.join_in_progress`.
- **`now` after `pressPlayAt + runtime`:** `data-cta="disabled"`, label matches `detail.too_late_tonight`.
- Boundary: `now === pressPlayAt + 0ms` → `'join'`; `now === pressPlayAt + runtime` → `'disabled'`.
- Output contains both `imdb_url` and `letterboxd_url` as anchor hrefs.
- Lang `'es'` swaps `scene_long` to Spanish.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Wire detail route + CSS**, manual smoke (click a card, land on detail).

- [ ] **Step 6: Commit**

---

### Task 8: Countdown (Phase 1) + Now Playing (Phase 2)

**Files:**
- Create: `js/countdown.js`, `js/nowplaying.js`
- Modify: `main.js` (wire countdown route)
- Modify: `styles.css` (big digits, karaoke overlay, climax reveal)
- Create: `tests/countdown.test.js`, `tests/nowplaying.test.js`

**Interfaces:**
- Consumes: Task 1 `Movie`, Task 2 `t`, Task 3 math, Task 4 `parseSRT`+`findActive`.
- Produces from `js/countdown.js`:
  - `renderCountdown(movie: Movie, state: { now: Date, pressPlayAt: Date, lang, tz }): string`
  - `startCountdownLoop(root: HTMLElement, getState: () => CountdownState, onReachPressPlay: () => void, options?: { audioCueEnabled: boolean, audioElement?: HTMLAudioElement }): () => void` — returns stop fn. Loop uses `requestAnimationFrame` and reads `Date.now()` every frame so a throttled tab re-syncs on resume.
- Produces from `js/nowplaying.js`:
  - `renderNowPlaying(movie: Movie, state: { now: Date, pressPlayAt: Date, cues: Cue[], drift_ms: number, lang: 'en'|'es' }): string`
  - `startNowPlayingLoop(root: HTMLElement, getState: () => NPState, onClimax: () => void): () => void`
- The countdown→nowplaying transition is managed in `main.js`: `startCountdownLoop` invokes `onReachPressPlay`, which then renders the Now Playing shell and starts `startNowPlayingLoop`.

- [ ] **Step 1: Write failing tests** for pure render functions

Tests cover `renderCountdown`:
- `now` 2h 14m 3s before `pressPlayAt` renders `02 : 14 : 03` in the countdown slot (assert via regex).
- `now` 5s before renders T-10 pulse class on container (`data-phase="imminent"`).
- `now === pressPlayAt` renders `data-phase="go"` with `countdown.press_play_now` label.

Tests cover `renderNowPlaying`:
- `now - pressPlayAt == 0` (film at 00:00:00) → shows elapsed `00:00:00 / <runtime>`.
- `now - pressPlayAt == runtime - 90s` → karaoke overlay shows cues from the SRT snippet.
- `now - pressPlayAt == cue_timestamp` → climax line fills the main region (assert class `climax--visible`).
- `drift_ms` input shifts the active cue (user offset applied).

**Review Focus 1 (tab throttling):** Add a test for `startCountdownLoop` logic: inject a fake `getNow` that jumps forward 60 seconds between two frames (simulating tab resume). Assert the rendered DOM reflects the new time, not an intermediate accumulated value. Implementation must reflect this by always reading from `getNow()` (defaults to `Date.now`) each tick rather than incrementing a counter.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement** render functions and loops. Loops use `requestAnimationFrame` in the browser; test via injected clock + injected scheduler (defaults to `requestAnimationFrame`, overridable for tests).

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Wire countdown route in `main.js`**: on enter, compute `pressPlayAt`, mount Phase 1, on reach-press-play fetch SRT, mount Phase 2. Audio cue: lazy-load `assets/cue.wav` into an `<audio>` element.

- [ ] **Step 6: Manual smoke** — pick a short film, set offset to make press-play 10s away, confirm countdown ticks, audio cue fires, Phase 2 renders, karaoke shows.

- [ ] **Step 7: Commit**

---

### Task 9: Theme + festive mode

**Files:**
- Create: `js/theme.js`
- Modify: `main.js` (call `applyTheme(isFestiveWindow(now, tz))` on boot and on TZ change)
- Modify: `styles.css` (festive variants, confetti canvas layer)
- Create: `tests/theme.test.js`

**Interfaces:**
- Consumes: nothing except `Date`, `Intl`.
- Produces from `js/theme.js`:
  - `isFestiveWindow(now: Date, tz: string): boolean` — true iff local date in `tz` is Dec 31 **or** Jan 1.
  - `applyTheme(festive: boolean, doc?: Document): void` — sets `data-festive="true|false"` on `<body>`, mounts/unmounts confetti canvas.
  - `startConfetti(canvas: HTMLCanvasElement): () => void` — low-density decorative animation; honors `prefers-reduced-motion` (no-op when reduced).

- [ ] **Step 1: Write failing tests**

Tests cover:
- `isFestiveWindow(new Date('2026-12-31T05:00:00Z'), 'America/Argentina/Buenos_Aires')` → `true` (local date is 2026-12-31).
- `isFestiveWindow(new Date('2027-01-02T04:00:00Z'), 'America/Argentina/Buenos_Aires')` → `false` (local date is 2027-01-02).
- `isFestiveWindow(new Date('2026-12-31T15:00:00Z'), 'Pacific/Auckland')` → `true` (NZ local is 2027-01-01 04:00).
- `applyTheme(true, mockDoc)` sets `body[data-festive="true"]`; `applyTheme(false, mockDoc)` unsets it.

- [ ] **Step 2: Run — expect failures**

- [ ] **Step 3: Implement**. Confetti is a small particle loop drawing gold-tone squares on a fixed `<canvas>` positioned behind `#app` with `pointer-events: none`. Honor `prefers-reduced-motion`.

- [ ] **Step 4: Run — expect pass**

- [ ] **Step 5: Wire in `main.js`**; manual smoke — change system date to Dec 31 or use a test URL param like `?festive=1` for local testing.

- [ ] **Step 6: Commit**

---

### Task 10: Assets curation (posters, SRT, fonts, audio) and final polish

**Files:**
- Create: 22 × `posters/<imdb_id>.jpg` (≤100 KB, ≤800 px tall)
- Create: `posters/ATTRIBUTION.md`
- Create: 22 × `srt/<imdb_id>.srt` (≤~90 s ending at `cue_timestamp`, English)
- Create: `srt/ATTRIBUTION.md`
- Create: `assets/cue.wav` (~1 s warm chime, royalty-free)
- Create: `assets/fonts/Cinzel-Regular.woff2`, `Cinzel-SemiBold.woff2`, `Inter-Regular.woff2`, `Inter-Medium.woff2`
- Create: `assets/ATTRIBUTION.md`
- Modify: `data/movies.json` — verify each `letterboxd_url` resolves (manual check against letterboxd.com).

**Interfaces:** none — this task produces files consumed by earlier code.

- [ ] **Step 1: Gather posters.** For each of the 22 `imdb_id`s, download a legal poster source (Wikipedia Commons, press kit, or TMDB with attribution), resize to ≤800 px tall, encode as JPG ≤100 KB. Record source URL and license in `posters/ATTRIBUTION.md`. Use a shared placeholder (black card with title in Cinzel) for any film whose rights are unclear.

- [ ] **Step 2: Author SRT snippets.** For each film, produce a snippet covering the ~90 seconds up to and including `cue_timestamp`. Last cue text ends with the exact `climax_line` from the catalog. Timestamps anchored to real film time. Source: transcribe or trim from publicly circulating English subs; keep to brief fair-use quotation of dialogue leading to the iconic line.

- [ ] **Step 3: Verify every Letterboxd URL** in `data/movies.json` by opening it and confirming it resolves to the correct film. Fix any wrong slugs.

- [ ] **Step 4: Add audio cue and fonts.** Chime at `assets/cue.wav`. Cinzel Regular/SemiBold and Inter Regular/Medium at `assets/fonts/`, downloaded from Google Fonts' OFL distribution. Record sources in `assets/ATTRIBUTION.md`.

- [ ] **Step 5: Full manual pass.**
  - Open site, confirm all 22 posters render.
  - For three films (one short, one medium, one long), toggle offset, click Start Countdown, let it count a few seconds, confirm visual states.
  - Force `?festive=1` (if supported) or temporarily hard-code `isFestiveWindow` to `true` for a smoke check of confetti + festive gold.
  - Flip language toggle, confirm Spanish strings render.
  - Flip timezone dropdown, confirm press-play times update.

- [ ] **Step 6: Run full test suite one more time**

```
node --test tests/*.test.js
```
Expected: all pass.

- [ ] **Step 7: Commit**

```
git add -A
git commit -m "feat: posters, SRT snippets, fonts, audio cue; final polish"
```

- [ ] **Step 8: Deploy** — enable GitHub Pages on `main` branch, root folder. Confirm the public URL loads and the site is fully static.

---

## Self-review notes

- **Coverage:** Every spec section maps to a task. Gallery hero example and dynamic TZ: Task 6. Three-state CTA: Task 7. Grace window + press-play math: Task 3. Karaoke SRT and climax reveal: Tasks 4 + 8. i18n: Task 2. Festive window: Task 9. 22-film seed: Tasks 1 and 10. Torrent schema field: Task 1 validation accepts it.
- **Review Focus mapping:** 1→Task 8, 2→Task 3, 3→Task 7, 4→Task 4, 5→Task 2. Each has a specific test.
- **Type consistency:** `Movie`, `Cue`, and the `filmStatus` enum names are used identically from the task that defines them through every later task that consumes them. `scene_short` and `scene_long` are `{en, es}` objects everywhere.
- **Proportion:** The plan is ~400 lines for a spec of ~450 lines. Steps carry signatures and test outlines, not function bodies.
