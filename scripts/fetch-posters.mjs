#!/usr/bin/env node
// Downloads real poster art for each film in data/movies.json from TMDB.
// Usage:
//   TMDB_API_KEY=xxxxxxxxxxxxxxxxxxxx node scripts/fetch-posters.mjs
//
// Get a free API key at https://www.themoviedb.org/settings/api (takes 5 min).
// Downloaded posters land in posters/<imdb_id>.jpg and data/movies.json
// is rewritten so the `poster` field points to the .jpg file.

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

const KEY = process.env.TMDB_API_KEY
if (!KEY) {
  console.error('Missing TMDB_API_KEY. Get one at https://www.themoviedb.org/settings/api')
  console.error('Then: TMDB_API_KEY=... node scripts/fetch-posters.mjs')
  process.exit(1)
}

const SIZE = 'w500' // 500px wide, great quality/size tradeoff
const moviesPath = join(root, 'data', 'movies.json')
const movies = JSON.parse(await readFile(moviesPath, 'utf8'))

let ok = 0, failed = 0
for (const m of movies) {
  const url = `https://api.themoviedb.org/3/find/${m.imdb_id}?external_source=imdb_id&api_key=${KEY}`
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`TMDB find ${res.status}`)
    const data = await res.json()
    const hit = (data.movie_results && data.movie_results[0]) || null
    if (!hit || !hit.poster_path) throw new Error('no poster_path')
    const imgUrl = `https://image.tmdb.org/t/p/${SIZE}${hit.poster_path}`
    const imgRes = await fetch(imgUrl)
    if (!imgRes.ok) throw new Error(`image ${imgRes.status}`)
    const buf = Buffer.from(await imgRes.arrayBuffer())
    const outPath = join(root, 'posters', `${m.imdb_id}.jpg`)
    await writeFile(outPath, buf)
    m.poster = `posters/${m.imdb_id}.jpg`
    console.log(`✓ ${m.imdb_id}  ${m.title}  (${(buf.length / 1024).toFixed(0)} KB)`)
    ok++
  } catch (e) {
    console.error(`✗ ${m.imdb_id}  ${m.title}  — ${e.message}`)
    failed++
  }
  // Be polite to TMDB
  await new Promise(r => setTimeout(r, 120))
}

await writeFile(moviesPath, JSON.stringify(movies, null, 2) + '\n')
console.log(`\nDone: ${ok} ok, ${failed} failed. movies.json updated.`)

// Append to attribution
const attr = join(root, 'posters', 'ATTRIBUTION.md')
const existing = await readFile(attr, 'utf8').catch(() => '')
if (!existing.includes('TMDB')) {
  await writeFile(attr, existing + `\n## TMDB\n\nReal posters fetched from TMDB (https://www.themoviedb.org/).\nPer their terms, this product uses the TMDB API but is not endorsed or certified by TMDB.\n`)
}
