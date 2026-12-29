# Defainacaunda Films

**Press play at the right time. The best scene of each film lands at 12:00:00 AM on New Year's Eve.**

**Dale play en el momento justo. La mejor escena de cada peli cae a las 12:00:00 AM del Año Nuevo.**

22 iconic film scenes, timezone-aware countdown, karaoke-style subtitle overlay for the final seconds, bilingual UI (EN/ES). Static site, zero dependencies.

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

The committed posters are placeholders. To fetch real poster art for all 22 films:

1. Create a free TMDB account and grab an API key at <https://www.themoviedb.org/settings/api>.
2. Run:

```bash
TMDB_API_KEY=your_key_here node scripts/fetch-posters.mjs
```

Posters land in `posters/<imdb_id>.jpg` and `data/movies.json` is updated to point at them. Commit the new files when done.

## Deploy

Enable GitHub Pages on the `main` branch, root folder. The repo you clone is the site that ships.
