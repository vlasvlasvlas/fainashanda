# The Faina Shanda — The Final Countdown

*(EN: **The Final Countdown** · ES: **The Faina Shanda** — [ref. video](https://www.youtube.com/watch?v=nElXffYrpLY))*

**Press play at the right time. The best scene of each film lands at 12:00:00 AM on New Year's Eve.**

**Dale play en el momento justo. La mejor escena de cada peli cae a las 12:00:00 AM del Año Nuevo.**

22 iconic film scenes, live per-thumbnail T-0 countdown (and live count-up seek timecode once a film has started), timezone-aware math, karaoke-style subtitle overlay for the final seconds, bilingual UI (EN/ES). Static site, zero dependencies.

## Add a movie / Sumar una película

Know another film whose iconic scene lands at 00:00:00? Open an issue here:

- https://github.com/vlasvlasvlas/fainashanda/issues/new?template=add-movie.md&labels=add-movie

### Optional torrent / magnet links in `data/movies.json`

Each film entry already reserves a `"torrent"` field (`null` by default). To display a Magnet/Torrent link on the card and detail page, populate it with an object (or array of objects):

```json
"torrent": {
  "magnet": "magnet:?xt=urn:btih:...",
  "label": "1080p BluRay"
}
```

(Or use `"url": "https://..."` instead of `"magnet"`.)

## Run locally

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Run tests

```bash
node --test tests/*.test.js
```

Requires Node 20+.

## Real posters (TMDB)

To refresh or fetch real poster art for all films:

1. Create a free TMDB account and grab an API key at <https://www.themoviedb.org/settings/api>.
2. Run:

```bash
TMDB_API_KEY=your_key_here node scripts/fetch-posters.mjs
```

Posters land in `posters/<imdb_id>.jpg` and `data/movies.json` is updated to point at them. Commit the new files when done.

## Deploy

Enable GitHub Pages on the `main` branch, root folder (`https://github.com/vlasvlasvlas/fainashanda`). The repo you clone is the site that ships.
