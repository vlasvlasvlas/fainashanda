# The Faina Shanda · The Final Countdown

[![Live on GitHub Pages](https://img.shields.io/badge/Live-vlasvlasvlas.github.io%2Ffainashanda-d4a94b?style=flat-square)](https://vlasvlasvlas.github.io/fainashanda/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-23232b?style=flat-square)](#architecture)
[![Tests](https://img.shields.io/badge/tests-125%20passing-34d399?style=flat-square)](#run-tests)
[![Add a Movie](https://img.shields.io/badge/catalog-suggest%20a%20movie-ecc568?style=flat-square)](https://github.com/vlasvlasvlas/fainashanda/issues/new?template=add-movie.md&labels=add-movie&title=%5BAdd%20Movie%5D%20)

> **EN:** Hit play on cue. Land the iconic scene at `00:00:00` on New Year's Eve.  
> **ES:** Dale play a horario. La escena épica cae a las `00:00:00` del Año Nuevo.
>
> **Live:** [https://vlasvlasvlas.github.io/fainashanda/](https://vlasvlasvlas.github.io/fainashanda/) · [¿Qué es Faina Shanda? / What is Faina Shanda? ↗](https://www.youtube.com/watch?v=nElXffYrpLY)

---

## How it works / Cómo funciona

Pick a film from the catalog and let the app compute the exact local second to hit play on your own player (ad-free streaming, Blu-ray, or local file).

For example, with **Forrest Gump**:

```text
  Play at 22:18:48  ──▶  Cue 01:41:12  ──▶  00:00:00 "Happy New Year, Lieutenant Dan."
```

- **Before T-0:** Every thumbnail and film page runs a live per-second countdown (`2d 10:41:04` → `00:00:01`) to your local press-play moment.
- **At T-0 (`00:00:00`):** Plays an optional chime (even if the tab is in the background) and transitions into **Now Playing** with a live synced subtitle overlay for the final seconds into midnight.
- **Already started?** The timer flips to green and counts **up** live from `00:00:00` (`PONELA EN` / `SEEK TO 00:14:22`) so you know the exact `HH:MM:SS` to scrub your player to and still hit the climax at midnight.
- **After midnight (Jan 1):** Films still finishing stay live (`00:00 PASSED`), finished films show `Too late tonight` for the rest of Jan 1 (24h grace window aligned with festive mode), and at **Jan 2 `00:00:00`** local every view automatically rolls over to next year's countdown.

---

## Features

- **Live T-0 countdown + count-up seek timecode** on every poster card and detail view.
- **Timezone-aware & DST-safe** via `Intl.DateTimeFormat`, with a full Jan 1 (24h) grace window aligned with festive mode so the UI stays on that NYE until Jan 2 `00:00:00` local, then rolls over to next year.
- **Now Playing companion** with SRT karaoke cues, climax reveal at `00:00:00`, and an **"I'm out of sync"** (`±1s / ±5s`) live drift adjuster stored per session.
- **Bilingual UI (EN / ES)** — shows **The Faina Shanda** in Spanish and **The Final Countdown** in English, auto-detected from browser language and LATAM/Spain IANA timezones (with manual header toggle).
- **Festive NYE mode** auto-enables on Dec 31 & Jan 1 (brighter gold + subtle confetti; preview anytime with [`?festive=1`](https://vlasvlasvlas.github.io/fainashanda/?festive=1)).
- **Search, filter & sort** by starts soonest, starts latest, IMDb rating, title, or release year.
- **100% static & offline-first** — vanilla HTML/CSS/ES modules, zero npm dependencies, zero runtime API keys.

---

## Catalog (26 films)

<details>
<summary>View all 26 midnight cues</summary>

| Film | Year | Midnight Cue | Scene | IMDb |
|---|---:|---|---|---:|
| [Avengers: Endgame](https://www.imdb.com/title/tt4154796/) | 2019 | `02:30:55` | Tony Stark snaps | 8.4 |
| [Avengers: Infinity War](https://www.imdb.com/title/tt4154756/) | 2018 | `02:12:51` | Thanos snaps | 8.4 |
| [When Harry Met Sally...](https://www.imdb.com/title/tt0098635/) | 1989 | `01:29:33` | NYE speech & kiss | 7.7 |
| [The Great Gatsby](https://www.imdb.com/title/tt1343092/) | 2013 | `00:30:03` | Gatsby's toast | 7.2 |
| [Back to the Future](https://www.imdb.com/title/tt0088763/) | 1985 | `01:40:53` | Clock tower lightning | 8.5 |
| [Rocky](https://www.imdb.com/title/tt0075148/) | 1976 | `01:29:18` | Top of the stairs | 8.1 |
| [Forrest Gump](https://www.imdb.com/title/tt0109830/) | 1994 | `01:41:12` | NYE toast with Lt. Dan | 8.8 |
| [The Lord of the Rings: The Two Towers](https://www.imdb.com/title/tt0167261/) | 2002 | `02:46:42` | "So it begins" | 8.8 |
| [The Lord of the Rings: The Return of the King](https://www.imdb.com/title/tt0167260/) | 2003 | `02:45:11` | The Ring destroyed | 9.0 |
| [Harry Potter and the Deathly Hallows: Part 2](https://www.imdb.com/title/tt1201607/) | 2011 | `01:49:55` | Harry vs. Voldemort | 8.1 |
| [Fight Club](https://www.imdb.com/title/tt0137523/) | 1999 | `02:15:41` | Buildings collapse | 8.8 |
| [Star Wars: A New Hope](https://www.imdb.com/title/tt0076759/) | 1977 | `01:57:15` | Death Star explodes | 8.6 |
| [Star Wars: Revenge of the Sith](https://www.imdb.com/title/tt0121766/) | 2005 | `00:57:22` | "Hello there" | 7.7 |
| [Interstellar](https://www.imdb.com/title/tt0816692/) | 2014 | `02:12:28` | Docking scene | 8.7 |
| [The Matrix](https://www.imdb.com/title/tt0133093/) | 1999 | `02:01:05` | Neo stops the bullets | 8.7 |
| [Inception](https://www.imdb.com/title/tt1375666/) | 2010 | `02:20:18` | The spinning top | 8.8 |
| [Spider-Man: Into the Spider-Verse](https://www.imdb.com/title/tt4633694/) | 2018 | `01:25:12` | Leap of faith | 8.4 |
| [Ratatouille](https://www.imdb.com/title/tt0382932/) | 2007 | `01:34:50` | Ego's first bite | 8.1 |
| [La La Land](https://www.imdb.com/title/tt3783958/) | 2016 | `01:57:02` | Final knowing smile | 8.0 |
| [Shrek](https://www.imdb.com/title/tt0126029/) | 2001 | `00:01:28` | "All Star" opening | 7.9 |
| [Shrek 2](https://www.imdb.com/title/tt0298148/) | 2004 | `01:18:45` | "Holding Out for a Hero" | 7.4 |
| [The Cabin in the Woods](https://www.imdb.com/title/tt1259521/) | 2012 | `01:29:53` | Giant hand rises | 7.0 |
| [The Shining](https://www.imdb.com/title/tt0081505/) | 1980 | `02:08:39` | Jack's axe blow | 8.4 |
| [Phantom Thread](https://www.imdb.com/title/tt5776858/) | 2017 | `01:45:13` | Reynolds Woodcock's NYE | 7.4 |
| [It's a Wonderful Life](https://www.imdb.com/title/tt0038650/) | 1946 | `02:08:35` | Auld Lang Syne sing-along | 8.6 |
| [Sunset Boulevard](https://www.imdb.com/title/tt0043014/) | 1950 | `01:49:33` | Norma's final close-up | 8.4 |

</details>

---

## Add a movie / Sumar una película

Know another film whose iconic scene lands at `00:00:00`?

👉 **[Open an Add Movie issue on GitHub](https://github.com/vlasvlasvlas/fainashanda/issues/new?template=add-movie.md&labels=add-movie&title=%5BAdd%20Movie%5D%20)**

### Configuring Watch Sources (`data/sources.json`)

The watch button URLs are configured as an array in [`data/sources.json`](data/sources.json) — no JS edits needed. Supported placeholders: `{imdb_id}`, `{title}`, `{year}`:

```json
[
  {
    "id": "justwatch",
    "label": {
      "en": "Where to watch",
      "es": "Dónde ver"
    },
    "url_template": {
      "en": "https://www.justwatch.com/us/search?q={title}",
      "es": "https://www.justwatch.com/ar/buscar?q={title}"
    },
    "enabled": true
  },
  {
    "id": "option-2",
    "label": {
      "en": "Option 2",
      "es": "Opción 2"
    },
    "url_template": {
      "en": "https://example.com/movie/{imdb_id}",
      "es": "https://example.com/movie/{imdb_id}"
    },
    "enabled": false
  }
]
```

- Gallery cards always link `▶ Ver` / `▶ Watch` to the **first** enabled source in the array.
- Film detail and Now Playing automatically expose all additional sources if you add more than one entry.
- Set `"enabled": false` on any entry to temporarily disable it without deleting it.

### Optional per-film links in `data/movies.json`

Each entry in `data/movies.json` also supports:

- `"watch_url"` *(optional)* — per-film override prepended ahead of `data/sources.json`.
- `"torrent"` *(optional, `null` by default)* — object or array of objects to surface Magnet/Torrent links on cards and detail pages:

```json
"torrent": {
  "magnet": "magnet:?xt=urn:btih:...",
  "label": "1080p BluRay"
}
```

---

## Run locally

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000` (or `http://localhost:8000/?festive=1` to preview festive mode).

## Run tests

Requires Node 20+ (uses Node's built-in `node:test`, zero packages to install):

```bash
node --test tests/*.test.js
```

## Refresh posters (TMDB)

All 26 posters are already committed under `posters/<imdb_id>.jpg`. If you add new films and want to fetch posters from TMDB:

```bash
TMDB_API_KEY=your_key_here node scripts/fetch-posters.mjs
```

---

## Architecture

```text
/
├── index.html                   # App shell
├── main.js                      # Hash routing, state, audio unlock, header/footer
├── styles.css                   # Single dark-cinema stylesheet
├── js/
│   ├── gallery.js               # Live T-0/seek poster grid, search, genre & sort
│   ├── detail.js                # Film detail, timeline bar, 3-state live CTA
│   ├── countdown.js             # Phase 1 countdown & Phase 2 Now Playing + SRT karaoke
│   ├── timezone.js              # DST-safe NYE midnight math, 24h Jan 1 grace window, formatters
│   ├── srt.js                   # Tolerant SRT parser & active cue lookup
│   ├── theme.js                 # Festive Dec 31–Jan 1 watcher & confetti canvas
│   ├── router.js / lifecycle.js # Hash router & timer teardown
│   └── i18n/                    # EN/ES dictionaries + regional timezone auto-detect
├── data/movies.json             # 26-film catalog
├── posters/                     # Local JPEG posters (zero runtime API calls)
├── srt/                         # Short ~90s climax subtitle snippets
├── assets/cue.wav               # T-0 audio chime
└── tests/                       # 125 unit tests (node:test)
```

## License

[MIT](LICENSE)
