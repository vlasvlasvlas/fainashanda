import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseHMS, formatHMS,
  nextNYEMidnight, computePressPlayAt,
  filmStatus, listTimezones, normalizeTimezone,
  formatLocalTime, formatLocalDate, formatLocalDateTime, isSameLocalDate
} from '../js/timezone.js'

test('parseHMS basic', () => {
  assert.equal(parseHMS('02:30:55'), 2 * 3600 + 30 * 60 + 55)
})

test('parseHMS single-digit hours', () => {
  assert.equal(parseHMS('0:30:03'), 30 * 60 + 3)
})

test('parseHMS malformed throws', () => {
  assert.throws(() => parseHMS('bad'))
  assert.throws(() => parseHMS('01:60:00'))
})

test('formatHMS roundtrip', () => {
  for (const s of [0, 5, 60, 3600, 9055, 7261]) {
    assert.equal(parseHMS(formatHMS(s)), s)
  }
})

test('formatHMS always HH:MM:SS', () => {
  assert.equal(formatHMS(0), '00:00:00')
  assert.equal(formatHMS(3661), '01:01:01')
})

function localParts(date, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false
  }).formatToParts(date)
  const o = Object.fromEntries(parts.filter(p => p.type !== 'literal').map(p => [p.type, p.value]))
  return `${o.year}-${o.month}-${o.day} ${o.hour === '24' ? '00' : o.hour}:${o.minute}:${o.second}`
}

test('nextNYEMidnight (Buenos Aires, mid-year) lands on Jan 1 00:00:00', () => {
  const now = new Date('2026-06-15T12:00:00Z')
  const out = nextNYEMidnight(now, 'America/Argentina/Buenos_Aires')
  assert.equal(localParts(out, 'America/Argentina/Buenos_Aires'), '2027-01-01 00:00:00')
})

test('nextNYEMidnight inside 24h grace window (01:00 and 23:59:59 local Jan 1) returns that same NYE', () => {
  // 01:00 AR Jan 1 2027 = 04:00 UTC
  const early = new Date('2027-01-01T04:00:00Z')
  assert.equal(localParts(nextNYEMidnight(early, 'America/Argentina/Buenos_Aires'), 'America/Argentina/Buenos_Aires'), '2027-01-01 00:00:00')
  // 07:00 AR Jan 1 2027 = 10:00 UTC (still Jan 1, within 24h window)
  const morning = new Date('2027-01-01T10:00:00Z')
  assert.equal(localParts(nextNYEMidnight(morning, 'America/Argentina/Buenos_Aires'), 'America/Argentina/Buenos_Aires'), '2027-01-01 00:00:00')
  // 23:59:59 AR Jan 1 2027 = 2027-01-02T02:59:59Z
  const endOfJan1 = new Date('2027-01-02T02:59:59Z')
  assert.equal(localParts(nextNYEMidnight(endOfJan1, 'America/Argentina/Buenos_Aires'), 'America/Argentina/Buenos_Aires'), '2027-01-01 00:00:00')
})

test('nextNYEMidnight past 24h grace window (00:00:00 local Jan 2) rolls to next year', () => {
  // 00:00:00 AR Jan 2 2027 = 03:00:00 UTC
  const now = new Date('2027-01-02T03:00:00Z')
  const out = nextNYEMidnight(now, 'America/Argentina/Buenos_Aires')
  assert.equal(localParts(out, 'America/Argentina/Buenos_Aires'), '2028-01-01 00:00:00')
})

test('nextNYEMidnight (Auckland, NZDT) correct across DST zone', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  const out = nextNYEMidnight(now, 'Pacific/Auckland')
  assert.equal(localParts(out, 'Pacific/Auckland'), '2027-01-01 00:00:00')
})

test('nextNYEMidnight (UTC) exact', () => {
  const now = new Date('2026-06-15T00:00:00Z')
  const out = nextNYEMidnight(now, 'UTC')
  assert.equal(out.toISOString(), '2027-01-01T00:00:00.000Z')
})

test('computePressPlayAt subtracts cue seconds and offset', () => {
  const midnight = new Date('2027-01-01T03:00:00Z') // AR local midnight
  const out = computePressPlayAt(midnight, parseHMS('02:30:55'), 0)
  // 03:00:00 UTC minus 2h30m55s = 00:29:05 UTC = 21:29:05 AR previous day
  assert.equal(out.toISOString(), '2027-01-01T00:29:05.000Z')
})

test('computePressPlayAt honors positive offset (push earlier)', () => {
  const midnight = new Date('2027-01-01T03:00:00Z')
  const a = computePressPlayAt(midnight, parseHMS('02:30:55'), 0)
  const b = computePressPlayAt(midnight, parseHMS('02:30:55'), 2)
  assert.equal(b.getTime(), a.getTime() - 2000)
})

test('filmStatus future', () => {
  const now = new Date('2027-01-01T00:00:00Z')
  const press = new Date('2027-01-01T01:00:00Z')
  assert.equal(filmStatus(now, press, 7200), 'future')
})

test('filmStatus in_progress (now equal to press is in_progress)', () => {
  const now = new Date('2027-01-01T01:00:00Z')
  const press = new Date('2027-01-01T01:00:00Z')
  assert.equal(filmStatus(now, press, 7200), 'in_progress')
})

test('filmStatus too_late at end of runtime boundary', () => {
  const now = new Date('2027-01-01T03:00:00Z')
  const press = new Date('2027-01-01T01:00:00Z')
  assert.equal(filmStatus(now, press, 7200), 'too_late')
})

test('filmStatus too_late past end', () => {
  const now = new Date('2027-01-01T05:00:00Z')
  const press = new Date('2027-01-01T01:00:00Z')
  assert.equal(filmStatus(now, press, 7200), 'too_late')
})

test('listTimezones pins detected zone first', () => {
  const list = listTimezones('America/Argentina/Buenos_Aires')
  assert.equal(list[0].value, 'America/Argentina/Buenos_Aires')
  assert.ok(list.length >= 20)
})

test('formatLocalTime en uses 12h, es uses 24h', () => {
  const d = new Date('2027-01-01T00:29:05Z') // = 21:29:05 AR prior day
  const en = formatLocalTime(d, 'America/Argentina/Buenos_Aires', 'en')
  const es = formatLocalTime(d, 'America/Argentina/Buenos_Aires', 'es')
  assert.ok(/9:29:05.*PM/i.test(en), `en: ${en}`)
  assert.ok(/21:29:05/.test(es), `es: ${es}`)
})

test('formatLocalTime es uses 00:xx:xx (h23) at midnight, never 24:xx:xx', () => {
  const midnightAR = new Date('2027-01-01T03:00:00Z') // 00:00:00 AR
  assert.equal(formatLocalTime(midnightAR, 'America/Argentina/Buenos_Aires', 'es'), '00:00:00')
  const earlyAR = new Date('2027-01-01T03:05:07Z') // 00:05:07 AR
  assert.equal(formatLocalTime(earlyAR, 'America/Argentina/Buenos_Aires', 'es'), '00:05:07')
})

test('normalizeTimezone canonicalizes America/Buenos_Aires and avoids dropdown duplicate', () => {
  assert.equal(normalizeTimezone('America/Buenos_Aires'), 'America/Argentina/Buenos_Aires')
  const list = listTimezones('America/Buenos_Aires')
  assert.equal(list[0].value, 'America/Argentina/Buenos_Aires')
  const baEntries = list.filter(z => z.value.includes('Buenos_Aires'))
  assert.equal(baEntries.length, 1)
})

test('Dec 30 Argentina local time targets Dec 31 press-play -> Jan 1 00:00:00 ART', () => {
  const tz = 'America/Argentina/Buenos_Aires'
  // Dec 30 2026 12:00:00 ART = 15:00:00Z
  const now = new Date('2026-12-30T15:00:00Z')
  const nye = nextNYEMidnight(now, tz)
  assert.equal(localParts(nye, tz), '2027-01-01 00:00:00')
  const press = computePressPlayAt(nye, parseHMS('02:30:55'), 0)
  assert.equal(localParts(press, tz), '2026-12-31 21:29:05')
  assert.equal(isSameLocalDate(now, press, tz), false)
  assert.equal(formatLocalDate(press, tz, 'es'), '31 dic')
  assert.equal(formatLocalDate(nye, tz, 'es'), '1 ene')
  assert.equal(formatLocalDateTime(press, tz, 'es'), '31 dic · 21:29:05')
})
