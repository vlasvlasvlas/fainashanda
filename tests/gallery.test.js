import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { filterMovies, sortMovies, renderGallery, cardCountdownState, tickGalleryCountdowns, startGalleryCountdownLoop } from '../js/gallery.js'

async function loadMovies() {
  const text = await readFile(new URL('../data/movies.json', import.meta.url), 'utf8')
  return JSON.parse(text)
}

test('filterMovies no filters returns all catalog movies', async () => {
  const movies = await loadMovies()
  assert.equal(filterMovies(movies, { genre: null, query: '', lang: 'en' }).length, movies.length)
})

test('filterMovies by genre Fantasy returns 3 films', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: 'Fantasy', query: '', lang: 'en' })
  assert.equal(r.length, 3)
  for (const m of r) assert.equal(m.genre, 'Fantasy')
})

test('filterMovies by query "stark" matches Endgame via climax_line', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: null, query: 'stark', lang: 'en' })
  assert.ok(r.some(m => m.imdb_id === 'tt4154796'))
})

test('filterMovies by year "1985" matches Back to the Future', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: null, query: '1985', lang: 'en' })
  assert.ok(r.some(m => m.imdb_id === 'tt0088763'))
})

test('filterMovies combined Animation + spider returns Spider-Verse only', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: 'Animation', query: 'spider', lang: 'en' })
  assert.equal(r.length, 1)
  assert.equal(r[0].imdb_id, 'tt4633694')
})

test('filterMovies query case-insensitive', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: null, query: 'ROCKY', lang: 'en' })
  assert.ok(r.some(m => m.imdb_id === 'tt0075148'))
})

test('filterMovies query matches Spanish scene_long when lang is es', async () => {
  const movies = await loadMovies()
  const r = filterMovies(movies, { genre: null, query: 'chasquea', lang: 'es' })
  assert.ok(r.length >= 1) // Endgame or Infinity War
})

test('renderGallery output contains a card per filtered movie', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'America/Argentina/Buenos_Aires', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  const matches = html.match(/class="card"/g) || []
  assert.equal(matches.length, movies.length)
})

test('renderGallery hero example contains a time string and Forrest Gump title', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'America/Argentina/Buenos_Aires', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  assert.ok(html.includes('Forrest Gump'), 'hero should mention Forrest Gump')
  assert.ok(html.includes('Happy New Year, Lieutenant Dan.'), 'hero should include the NYE toast line')
  assert.ok(/\d{1,2}:\d{2}:\d{2}/.test(html), 'hero should include a time')
})

test('renderGallery cards expose data-press-at with ISO press-play time', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'America/Argentina/Buenos_Aires', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  const matches = html.match(/data-press-at="[^"]+"/g) || []
  assert.equal(matches.length, movies.length)
  // Values must parse as valid dates in the future (for June 15 2026 base).
  for (const raw of matches) {
    const iso = raw.match(/data-press-at="([^"]+)"/)[1]
    const d = new Date(iso)
    assert.ok(!isNaN(d.getTime()))
    assert.ok(d.getTime() > new Date('2026-06-15T12:00:00Z').getTime())
  }
})

test('renderGallery cards have a .card-countdown node', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'UTC', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  const matches = html.match(/class="card-countdown"/g) || []
  assert.equal(matches.length, movies.length)
})

// tickGalleryCountdowns imported at top of file

test('tickGalleryCountdowns writes "NOW" when now >= pressAt and shorter than runtime', () => {
  // Build a tiny DOM-like structure matching the real one
  const press = new Date('2027-01-01T00:29:05Z')
  const now = press // at the moment
  const nodes = [{
    pressAt: press.toISOString(),
    runtime: '03:01:00',
    textContent: '',
    getAttribute(k) { return k === 'data-press-at' ? this.pressAt : k === 'data-runtime' ? this.runtime : null }
  }]
  tickGalleryCountdowns(nodes, now, 'en')
  assert.ok(/NOW/i.test(nodes[0].textContent), `got: ${nodes[0].textContent}`)
})

test('tickGalleryCountdowns writes HMS form when within 24h', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() - (2 * 3600 + 14 * 60 + 3) * 1000)
  const nodes = [{
    pressAt: press.toISOString(),
    runtime: '03:01:00',
    textContent: '',
    getAttribute(k) { return k === 'data-press-at' ? this.pressAt : k === 'data-runtime' ? this.runtime : null }
  }]
  tickGalleryCountdowns(nodes, now, 'en')
  assert.ok(/02:14:03/.test(nodes[0].textContent), `got: ${nodes[0].textContent}`)
})

test('cardCountdownState uses 1d HH:MM:SS between 24h and 48h (never 33:xx:xx)', () => {
  // Dec 30 12:00 ART -> Dec 31 21:29:05 ART = 1d 09:29:05 (33h 29m 05s)
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date('2026-12-30T15:00:00Z')
  const st = cardCountdownState(now, press, 10860, 'es')
  assert.equal(st.status, 'upcoming')
  assert.equal(st.text, '1d 09:29:05')
})

test('cardCountdownState marks past-midnight when elapsed exceeds cue_timestamp', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const cueSec = 2 * 3600 + 30 * 60 + 55 // 02:30:55
  const now = new Date(press.getTime() + (cueSec + 30) * 1000) // 00:00:30 Jan 1
  const st = cardCountdownState(now, press, 10860, 'es', cueSec)
  assert.equal(st.status, 'now')
  assert.equal(st.label, '00:00 PASÓ')
})

test('tickGalleryCountdowns writes day form when >= 48h away', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date('2026-06-15T12:00:00Z')
  const nodes = [{
    pressAt: press.toISOString(),
    runtime: '03:01:00',
    textContent: '',
    getAttribute(k) { return k === 'data-press-at' ? this.pressAt : k === 'data-runtime' ? this.runtime : null }
  }]
  tickGalleryCountdowns(nodes, now, 'en')
  assert.ok(/\d+\s*d/.test(nodes[0].textContent), `got: ${nodes[0].textContent}`)
})

test('tickGalleryCountdowns writes "too late" when past pressAt + runtime', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() + 11000 * 1000) // well past runtime
  const nodes = [{
    pressAt: press.toISOString(),
    runtime: '03:01:00', // 10860 s
    textContent: '',
    getAttribute(k) { return k === 'data-press-at' ? this.pressAt : k === 'data-runtime' ? this.runtime : null }
  }]
  tickGalleryCountdowns(nodes, now, 'en')
  assert.ok(/too late/i.test(nodes[0].textContent), `got: ${nodes[0].textContent}`)
})

test('renderGallery cards link to /film/:id', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'UTC', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  assert.ok(html.includes('href="#/film/tt4154796"'))
})

test('renderGallery escapes values interpolated into hero example', async () => {
  const movies = [{
    imdb_id: 'tt4154796',
    title: 'Avengers & <script>Endgame</script>',
    year: 2019,
    genre: 'Sci-Fi / Action',
    cut: 'X',
    runtime: '03:01:00',
    cue_timestamp: '02:30:55',
    scene_short: { en: 'a', es: 'a' },
    scene_long: { en: 'b', es: 'b' },
    climax_line: 'Tom & Jerry',
    poster: 'posters/tt4154796.svg',
    srt: 'srt/tt4154796.srt',
    imdb_url: 'https://www.imdb.com/title/tt4154796/',
    letterboxd_url: 'https://letterboxd.com/film/avengers-endgame/',
    torrent: null
  }]
  const html = renderGallery(movies, {
    tz: 'UTC', lang: 'en', now: new Date('2026-06-15T00:00:00Z'),
    genre: null, query: '', offsetSec: 0
  })
  assert.ok(!html.includes('<script>'), 'raw <script> leaked into HTML')
  assert.ok(html.includes('&amp;'), 'expected escaped & in hero')
})

test('renderGallery shows no-results message when query matches nothing', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'UTC', lang: 'en',
    now: new Date('2026-06-15T12:00:00Z'), genre: null, query: 'zzzzznothing', offsetSec: 0
  })
  assert.ok(!html.includes('class="card"'))
})

test('tickGalleryCountdowns ticks live seconds even when >= 48h away', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now1 = new Date('2026-12-29T13:18:53Z')
  const now2 = new Date('2026-12-29T13:18:54Z')
  const makeNode = () => ({
    pressAt: press.toISOString(),
    runtime: '03:01:00',
    textContent: '',
    getAttribute(k) { return k === 'data-press-at' ? this.pressAt : k === 'data-runtime' ? this.runtime : null }
  })
  const n1 = makeNode()
  const n2 = makeNode()
  tickGalleryCountdowns([n1], now1, 'es')
  tickGalleryCountdowns([n2], now2, 'es')
  assert.match(n1.textContent, /\d+d \d{2}:\d{2}:\d{2}/)
  assert.notEqual(n1.textContent, n2.textContent, 'countdown should change every second')
})

test('cardCountdownState reports imminent within 10 minutes of T-0', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() - 120 * 1000)
  const st = cardCountdownState(now, press, 10860, 'en')
  assert.equal(st.status, 'imminent')
  assert.equal(st.text, '00:02:00')
})

test('cardCountdownState counts up HH:MM:SS after T-0 so user knows exact seek timestamp', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const t1 = cardCountdownState(new Date(press.getTime() + 1000), press, 10860, 'es')
  assert.equal(t1.status, 'now')
  assert.equal(t1.text, '00:00:01')
  assert.equal(t1.label, 'PONELA EN')

  const tLater = cardCountdownState(new Date(press.getTime() + (45 * 60 + 22) * 1000 + 600), press, 10860, 'es')
  assert.equal(tLater.status, 'now')
  assert.equal(tLater.text, '00:45:22')
})

test('cardCountdownState stays counting down right up to T-0 millisecond boundary', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const before = cardCountdownState(new Date(press.getTime() - 400), press, 10860, 'en')
  assert.equal(before.status, 'imminent')
  assert.equal(before.text, '00:00:01')

  const rightAfter = cardCountdownState(new Date(press.getTime() + 400), press, 10860, 'en')
  assert.equal(rightAfter.status, 'now')
  assert.equal(rightAfter.text, 'PLAY NOW')
})

test('sortMovies soonest orders earliest press-play first and pushes too_late to end', async () => {
  const movies = await loadMovies()
  const nye = new Date('2027-01-01T03:00:00Z')
  const earlyNow = new Date('2026-12-29T13:00:00Z')
  const sorted = sortMovies(movies, { sort: 'soonest', nye, now: earlyNow, offsetSec: 0 })
  // Longest cue_timestamp starts earliest (LOTR Two Towers 02:46:42), shortest starts last (Shrek 00:01:28)
  assert.equal(sorted[0].imdb_id, 'tt0167261')
  assert.equal(sorted[sorted.length - 1].imdb_id, 'tt0126029')
})

test('sortMovies imdb orders highest IMDb rating first', async () => {
  const movies = await loadMovies()
  const nye = new Date('2027-01-01T03:00:00Z')
  const sorted = sortMovies(movies, { sort: 'imdb', nye, now: new Date('2026-12-29T13:00:00Z'), offsetSec: 0 })
  assert.equal(sorted[0].imdb_id, 'tt0167260') // Return of the King 9.0
  assert.equal(sorted[sorted.length - 1].imdb_id, 'tt1259521') // Cabin in the Woods 7.0
})

test('renderGallery includes GitHub Add Movie issue link', async () => {
  const movies = await loadMovies()
  const html = renderGallery(movies, {
    tz: 'UTC', lang: 'es',
    now: new Date('2026-12-29T13:00:00Z'), genre: null, query: '', offsetSec: 0
  })
  assert.ok(html.includes('https://github.com/vlasvlasvlas/fainashanda/issues/new?template=add-movie.md'))
})

test('renderGallery cards include IMDb link, watch links [▶ 1][▶ 2] from sources, and Magnet link when torrent is populated', async () => {
  const movies = await loadMovies()
  const sources = [
    { id: 'opt1', label: 'Option 1', url_template: 'https://example.com/movie/{imdb_id}' },
    { id: 'opt2', label: 'Option 2', url_template: 'https://backup.example/movie/{imdb_id}' }
  ]
  const withTorrent = movies.map((m, i) =>
    i === 0 ? { ...m, torrent: { magnet: 'magnet:?xt=urn:btih:0123456789abcdef', label: '1080p' } } : m
  )
  const html = renderGallery(withTorrent, {
    tz: 'UTC', lang: 'es',
    now: new Date('2026-12-29T13:00:00Z'), genre: null, query: '', offsetSec: 0, sources
  })
  assert.ok(html.includes('https://www.imdb.com/title/tt4154796/'))
  assert.ok(html.includes('https://example.com/movie/tt0167261'))
  assert.ok(html.includes('https://backup.example/movie/tt0167261'))
  assert.ok(html.includes('card-watch-btn--alt'))
  assert.ok(html.includes('magnet:?xt=urn:btih:0123456789abcdef'))
})

test('startGalleryCountdownLoop fires onTargetChange when crossing Jan 2 00:00:00 local', () => {
  const tz = 'America/Argentina/Buenos_Aires'
  let now = new Date('2027-01-02T02:59:59Z') // 23:59:59 AR Jan 1
  let scheduled = null
  const changes = []
  const root = { querySelectorAll: () => [] }
  const stop = startGalleryCountdownLoop(root, {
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
