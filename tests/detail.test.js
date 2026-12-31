import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderDetail, startDetailCountdownLoop } from '../js/detail.js'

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

test('detail includes live T-0 countdown slot and audio cue toggle', () => {
  const html = renderDetail(MOVIE, {
    now: new Date('2026-12-29T13:00:00Z'),
    tz: 'UTC', lang: 'es', offsetSec: 0, audioCue: true
  })
  assert.ok(html.includes('id="detail-live-countdown"'))
  assert.ok(html.includes('id="detail-audio-cue" checked'))
})

test('too_late detail does not suggest films whose midnight scene already passed', () => {
  const shortMovie = {
    ...MOVIE,
    imdb_id: 'tt0126029',
    title: 'Shrek',
    runtime: '01:30:00',
    cue_timestamp: '00:01:28'
  }
  const now = new Date('2027-01-01T04:00:00Z') // 01:00 AR Jan 1: past Endgame runtime, Shrek's 00:00 also passed
  const html = renderDetail(MOVIE, {
    now, tz: 'America/Argentina/Buenos_Aires', lang: 'en', offsetSec: 0,
    movies: [MOVIE, shortMovie]
  })
  assert.ok(!html.includes('Still playable tonight'))
  assert.ok(!html.includes('Shrek'))
})

test('detail stays too_late through Jan 1 and rolls over to next NYE at Jan 2 00:00:00 local', () => {
  const tz = 'America/Argentina/Buenos_Aires'
  // Jan 1 23:59:59 AR = 2027-01-02T02:59:59Z
  const jan1Late = renderDetail(MOVIE, {
    now: new Date('2027-01-02T02:59:59Z'), tz, lang: 'es', offsetSec: 0
  })
  assert.ok(jan1Late.includes('data-cta="disabled"'))

  // Jan 2 00:00:00 AR = 2027-01-02T03:00:00Z -> targets Jan 1 2028 00:00:00 AR
  const jan2Start = renderDetail(MOVIE, {
    now: new Date('2027-01-02T03:00:00Z'), tz, lang: 'es', offsetSec: 0
  })
  assert.ok(jan2Start.includes('data-cta="start"'))
  assert.ok(jan2Start.includes('363d 21:29:05'), 'expected next NYE day countdown')
})

test('startDetailCountdownLoop fires onTargetChange when crossing Jan 2 00:00:00 local', () => {
  const tz = 'America/Argentina/Buenos_Aires'
  let now = new Date('2027-01-02T02:59:59Z') // 23:59:59 AR Jan 1
  let scheduled = null
  const changes = []
  const root = { querySelector: () => null }
  const stop = startDetailCountdownLoop(root, {
    getNow: () => now,
    getLang: () => 'es',
    getTz: () => tz,
    onTargetChange: nyeMs => { changes.push(nyeMs); stop() },
    schedule: cb => { scheduled = cb; return 1 },
    clear: () => { scheduled = null }
  })
  assert.equal(changes.length, 0)
  assert.equal(typeof scheduled, 'function')

  now = new Date('2027-01-02T03:00:00Z') // 00:00:00 AR Jan 2 -> rolls over to 2028
  scheduled()
  assert.equal(changes.length, 1)
  assert.equal(new Date(changes[0]).toISOString(), '2028-01-01T03:00:00.000Z')
})

test('in_progress detail shows live count-up seek HH:MM:SS from 00:00:00', () => {
  // Press-play in AR is 2027-01-01T00:29:05Z; +14m 22s = 2027-01-01T00:43:27Z
  const now = new Date('2027-01-01T00:43:27Z')
  const html = renderDetail(MOVIE, {
    now, tz: 'America/Argentina/Buenos_Aires', lang: 'es', offsetSec: 0
  })
  assert.ok(html.includes('data-status="in_progress"'))
  assert.ok(html.includes('Ya arrancó · Ponela en'))
  assert.ok(html.includes('00:14:22'))
})

test('detail shows 1d HH:MM:SS and target date on Dec 30 Argentina time', () => {
  // Dec 30 2026 12:00:00 ART = 15:00:00Z; Endgame press-play = Dec 31 21:29:05 ART = 2027-01-01T00:29:05Z
  const html = renderDetail(MOVIE, {
    now: new Date('2026-12-30T15:00:00Z'),
    tz: 'America/Argentina/Buenos_Aires',
    lang: 'es', offsetSec: 0
  })
  assert.ok(html.includes('21:29:05'), 'expected 21:29:05 ART')
  assert.ok(html.includes('31 dic → 1 ene 00:00:00'), 'expected explicit target date')
  assert.ok(html.includes('1d 09:29:05'), 'expected 1d 09:29:05 instead of 33:29:05')
})

test('detail renders watch sources and torrent/magnet links while ignoring unsafe protocols', () => {
  const sources = [
    { id: 's1', label: 'Opción 1', url_template: 'https://example.com/movie/{imdb_id}' },
    { id: 's2', label: 'Opción 2', url_template: 'https://mirror.example/play?id={imdb_id}' }
  ]
  const withTorrents = {
    ...MOVIE,
    torrent: [
      { magnet: 'magnet:?xt=urn:btih:abcdef123456', label: '1080p BluRay' },
      { url: 'javascript:alert(1)', label: 'Bad' }
    ]
  }
  const html = renderDetail(withTorrents, {
    now: new Date('2026-12-29T13:00:00Z'),
    tz: 'UTC', lang: 'es', offsetSec: 0, sources
  })
  assert.ok(html.includes('https://example.com/movie/tt4154796'))
  assert.ok(html.includes('https://mirror.example/play?id=tt4154796'))
  assert.ok(html.includes('magnet:?xt=urn:btih:abcdef123456'))
  assert.ok(html.includes('1080p BluRay'))
  assert.ok(!html.includes('javascript:'))
})
