import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderCountdown, renderNowPlaying, startCountdownLoop } from '../js/countdown.js'

const MOVIE = {
  imdb_id: 'tt4154796',
  title: 'Avengers: Endgame',
  runtime: '03:01:00',
  cue_timestamp: '02:30:55',
  climax_line: 'I am Iron Man.'
}

test('renderCountdown shows HH:MM:SS of time remaining', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() - (2 * 3600 + 14 * 60 + 3) * 1000)
  const html = renderCountdown(MOVIE, { now, pressPlayAt: press, lang: 'en', tz: 'UTC' })
  assert.ok(/02[:\s]*14[:\s]*03/.test(html), html)
})

test('renderCountdown data-phase imminent at T-5s', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() - 5000)
  const html = renderCountdown(MOVIE, { now, pressPlayAt: press, lang: 'en', tz: 'UTC' })
  assert.ok(html.includes('data-phase="imminent"'))
})

test('renderCountdown data-phase go at T-0', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime())
  const html = renderCountdown(MOVIE, { now, pressPlayAt: press, lang: 'en', tz: 'UTC' })
  assert.ok(html.includes('data-phase="go"'))
})

test('renderCountdown shows day-level when >= 24h away (Dec 30 -> Dec 31)', () => {
  const press = new Date('2027-01-01T00:29:05Z') // Dec 31 21:29:05 ART
  const now = new Date('2026-12-30T15:00:00Z')   // Dec 30 12:00:00 ART
  const html = renderCountdown(MOVIE, {
    now, pressPlayAt: press, lang: 'es', tz: 'America/Argentina/Buenos_Aires'
  })
  assert.ok(html.includes('1d 09:29:05'), 'expected 1d 09:29:05, got: ' + html)
  assert.ok(html.includes('31 dic · 21:29:05'), 'expected date + time when pressPlayAt is another day')
})

test('renderCountdown shows day-level when far away', () => {
  const press = new Date('2027-01-01T00:00:00Z')
  const now = new Date('2026-06-15T00:00:00Z')
  const html = renderCountdown(MOVIE, { now, pressPlayAt: press, lang: 'en', tz: 'UTC' })
  assert.ok(/\d+\s*d/.test(html), 'should show "N d" form; got: ' + html)
})

test('renderNowPlaying shows elapsed film time', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() + 60 * 1000)
  const html = renderNowPlaying(MOVIE, {
    now, pressPlayAt: press, cues: [], drift_ms: 0, lang: 'en', runtimeSec: 10860
  })
  assert.ok(/00:01:00/.test(html))
})

test('renderNowPlaying karaoke shows current cue', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() + 60 * 1000)
  const cues = [{ start_ms: 50000, end_ms: 70000, text: 'Current cue line' }]
  const html = renderNowPlaying(MOVIE, {
    now, pressPlayAt: press, cues, drift_ms: 0, lang: 'en', runtimeSec: 10860
  })
  assert.ok(html.includes('Current cue line'), html.slice(0, 1000))
})

test('renderNowPlaying climax--visible when film time reaches cue_timestamp', () => {
  const cueSec = 2 * 3600 + 30 * 60 + 55
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() + cueSec * 1000)
  const html = renderNowPlaying(MOVIE, {
    now, pressPlayAt: press, cues: [], drift_ms: 0, lang: 'en', runtimeSec: 10860
  })
  assert.ok(html.includes('climax--visible'))
  assert.ok(html.includes('I am Iron Man.'))
})

// Review Focus 1: tab throttling / resumed clock
test('startCountdownLoop re-reads clock each tick (survives throttled tab)', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const clockVals = [
    new Date(press.getTime() - 10000).getTime(), // start at T-10
    new Date(press.getTime() - 50000).getTime(), // weird but tests re-read
    new Date(press.getTime() + 1000).getTime() // after T-0
  ]
  let idx = 0
  const fakeNow = () => new Date(clockVals[Math.min(idx++, clockVals.length - 1)])
  const root = { innerHTML: '', dataset: {}, setAttribute: () => {}, getAttribute: () => null, querySelector: () => null }
  // Use a scheduler that invokes tick immediately a fixed number of times
  const ticks = []
  let scheduleCount = 0
  const sched = cb => { if (scheduleCount++ < 3) ticks.push(cb) }
  let reached = false
  const onReach = () => { reached = true }

  const stop = startCountdownLoop(root, () => ({
    now: fakeNow(), pressPlayAt: press, movie: MOVIE, lang: 'en', tz: 'UTC'
  }), onReach, { scheduler: sched, audioElement: null })

  // run the ticks
  while (ticks.length) ticks.shift()()

  stop()
  // onReach fires when the last fakeNow call returns >= pressPlayAt
  assert.equal(reached, true)
})

test('renderCountdown uses ceil so T-400ms still shows 00:00:01 (never 00:00:00 early)', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() - 400)
  const html = renderCountdown(MOVIE, { now, pressPlayAt: press, lang: 'en', tz: 'UTC' })
  assert.ok(html.includes('00:00:01'), html)
  assert.ok(html.includes('data-phase="imminent"'))
})

test('renderNowPlaying positive drift_ms shifts elapsed clock forward and shows go-banner right after T-0', () => {
  const press = new Date('2027-01-01T00:29:05Z')
  const now = new Date(press.getTime() + 1000)
  const html = renderNowPlaying(MOVIE, {
    now, pressPlayAt: press, cues: [], drift_ms: 5000, lang: 'es', runtimeSec: 10860
  })
  assert.ok(html.includes('00:00:06'), 'expected +5s drift to advance 00:00:01 -> 00:00:06')
  assert.ok(html.includes('go-banner--visible'), 'expected visible GO banner in first 4s after T-0')
})
