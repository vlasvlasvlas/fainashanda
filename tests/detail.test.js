import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderDetail } from '../js/detail.js'

const MOVIE = {
  imdb_id: 'tt4154796',
  title: 'Avengers: Endgame',
  year: 2019,
  genre: 'Sci-Fi / Action',
  cut: 'Disney+ / Blu-ray',
  runtime: '03:01:00', // 10860 s
  cue_timestamp: '02:30:55', // 9055 s
  scene_short: { en: 'Tony snaps', es: 'Tony chasquea' },
  scene_long: { en: 'EN long.', es: 'ES larga.' },
  climax_line: 'I am Iron Man.',
  poster: 'posters/tt4154796.jpg',
  srt: 'srt/tt4154796.srt',
  imdb_url: 'https://www.imdb.com/title/tt4154796/',
  letterboxd_url: 'https://letterboxd.com/film/avengers-endgame/',
  torrent: null
}

test('future: data-cta="start"', () => {
  const html = renderDetail(MOVIE, {
    now: new Date('2026-06-15T12:00:00Z'),
    tz: 'America/Argentina/Buenos_Aires',
    lang: 'en', offsetSec: 0
  })
  assert.ok(html.includes('data-cta="start"'), html.slice(0, 2000))
})

test('in_progress: data-cta="join"', () => {
  // AR midnight 2027-01-01 = 2027-01-01T03:00:00Z. Press-play = that minus 9055s = 2027-01-01T00:29:05Z.
  // Movie runtime 10860s. "now" during press-play+100s should be in_progress.
  const now = new Date('2027-01-01T00:30:45Z') // 100s after press-play
  const html = renderDetail(MOVIE, {
    now, tz: 'America/Argentina/Buenos_Aires', lang: 'en', offsetSec: 0
  })
  assert.ok(html.includes('data-cta="join"'), 'expected join, got: ' + html.slice(0, 2000))
})

test('too_late: data-cta="disabled"', () => {
  // press-play + runtime (10860s) ~ 2027-01-01T03:30:05Z. Pick later.
  const now = new Date('2027-01-01T04:00:00Z')
  const html = renderDetail(MOVIE, {
    now, tz: 'America/Argentina/Buenos_Aires', lang: 'en', offsetSec: 0
  })
  assert.ok(html.includes('data-cta="disabled"'))
})

test('detail contains imdb and letterboxd anchors', () => {
  const html = renderDetail(MOVIE, {
    now: new Date('2026-06-15T12:00:00Z'),
    tz: 'UTC', lang: 'en', offsetSec: 0
  })
  assert.ok(html.includes(MOVIE.imdb_url))
  assert.ok(html.includes(MOVIE.letterboxd_url))
})

test('lang es renders Spanish scene_long', () => {
  const html = renderDetail(MOVIE, {
    now: new Date('2026-06-15T12:00:00Z'),
    tz: 'UTC', lang: 'es', offsetSec: 0
  })
  assert.ok(html.includes('ES larga.'))
})

test('lang en renders English scene_long', () => {
  const html = renderDetail(MOVIE, {
    now: new Date('2026-06-15T12:00:00Z'),
    tz: 'UTC', lang: 'en', offsetSec: 0
  })
  assert.ok(html.includes('EN long.'))
})
