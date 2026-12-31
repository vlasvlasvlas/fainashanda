const HMS_RE = /^\d{1,2}:[0-5]\d:[0-5]\d$/

export function parseHMS(s) {
  if (typeof s !== 'string' || !HMS_RE.test(s)) {
    throw new TypeError(`parseHMS: expected HH:MM:SS, got ${JSON.stringify(s)}`)
  }
  const [h, m, sec] = s.split(':').map(Number)
  return h * 3600 + m * 60 + sec
}

export function formatHMS(total) {
  const t = Math.max(0, Math.floor(total))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const pad = n => String(n).padStart(2, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}`
}

export function formatDayHMS(total) {
  const t = Math.max(0, Math.floor(total))
  const d = Math.floor(t / 86400)
  const h = String(Math.floor((t % 86400) / 3600)).padStart(2, '0')
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0')
  const s = String(t % 60).padStart(2, '0')
  return { d, h, m, s }
}

export const DAY_CUTOFF_SEC = 24 * 3600

// Returns {year, month, day, hour, minute, second} as numbers for `date` in `tz`.
function partsInTZ(date, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date)
  const o = {}
  for (const p of parts) {
    if (p.type !== 'literal') o[p.type] = Number(p.value)
  }
  if (o.hour === 24) o.hour = 0
  return o
}

// Return the Date instant representing "YYYY-MM-DD 00:00:00 local in tz".
// Converges in ≤2 iterations: estimate UTC as the wall clock, adjust by the
// offset error reported by partsInTZ.
function midnightInTZ(year, tz) {
  let guess = Date.UTC(year, 0, 1, 0, 0, 0)
  for (let i = 0; i < 3; i++) {
    const p = partsInTZ(new Date(guess), tz)
    const asLocal = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    const targetLocal = Date.UTC(year, 0, 1, 0, 0, 0)
    const diff = targetLocal - asLocal
    if (diff === 0) return new Date(guess)
    guess += diff
  }
  return new Date(guess)
}

export function nextNYEMidnight(now, tz) {
  const p = partsInTZ(now, tz)
  // 24h grace window: all of Jan 1 local stays on that NYE (aligned with the
  // festive window). At Jan 2 00:00:00 local, rolls over to next year's NYE.
  if (p.month === 1 && p.day === 1) {
    return midnightInTZ(p.year, tz)
  }
  // Otherwise, target is Jan 1 of (local year + 1).
  return midnightInTZ(p.year + 1, tz)
}

export function computePressPlayAt(nyeMidnight, cueSeconds, offsetSec = 0) {
  return new Date(nyeMidnight.getTime() - (cueSeconds + offsetSec) * 1000)
}

export function filmStatus(now, pressPlayAt, runtimeSec) {
  const n = now.getTime()
  const p = pressPlayAt.getTime()
  if (n < p) return 'future'
  if (n < p + runtimeSec * 1000) return 'in_progress'
  return 'too_late'
}

export function formatLocalTime(d, tz, lang = 'en') {
  const is24h = lang === 'es'
  const fmt = new Intl.DateTimeFormat(is24h ? 'es-AR' : 'en-US', {
    timeZone: tz,
    hour: is24h ? '2-digit' : 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: is24h ? 'h23' : 'h12'
  })
  return fmt.format(d)
}

export function formatLocalDate(d, tz, lang = 'en') {
  const fmt = new Intl.DateTimeFormat(lang === 'es' ? 'es-AR' : 'en-US', {
    timeZone: tz,
    day: 'numeric',
    month: 'short'
  })
  return fmt.format(d).replace(/\.$/, '')
}

export function formatLocalDateTime(d, tz, lang = 'en') {
  return `${formatLocalDate(d, tz, lang)} · ${formatLocalTime(d, tz, lang)}`
}

export function isSameLocalDate(a, b, tz) {
  const pa = partsInTZ(a, tz)
  const pb = partsInTZ(b, tz)
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day
}

const COMMON_ZONES = [
  'UTC',
  'America/Argentina/Buenos_Aires',
  'America/Santiago',
  'America/Sao_Paulo',
  'America/Lima',
  'America/Bogota',
  'America/Mexico_City',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Europe/London',
  'Europe/Madrid',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Rome',
  'Europe/Athens',
  'Europe/Moscow',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland'
]

const TZ_ALIASES = {
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'America/Catamarca': 'America/Argentina/Catamarca',
  'America/Cordoba': 'America/Argentina/Cordoba',
  'America/Jujuy': 'America/Argentina/Jujuy',
  'America/Mendoza': 'America/Argentina/Mendoza',
  'America/Rosario': 'America/Argentina/Cordoba'
}

export function normalizeTimezone(tz) {
  if (typeof tz !== 'string' || !tz) return tz
  return TZ_ALIASES[tz] || tz
}

export function listTimezones(detected) {
  const norm = normalizeTimezone(detected)
  const zones = [norm, ...COMMON_ZONES.filter(z => z !== norm)]
  return zones.map(z => ({ value: z, label: z.replace(/_/g, ' ') }))
}

const TZ_STORAGE_KEY = 'tz'

export function detectTimezone() {
  try {
    return normalizeTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone) || 'UTC'
  } catch {
    return 'UTC'
  }
}

function isValidTimezone(tz) {
  if (typeof tz !== 'string' || !tz) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function getTimezone(storage) {
  if (storage) {
    try {
      const v = storage.getItem(TZ_STORAGE_KEY)
      if (isValidTimezone(v)) return normalizeTimezone(v)
    } catch { /* noop */ }
  }
  return detectTimezone()
}

export function setTimezone(tz, storage) {
  if (storage) {
    try { storage.setItem(TZ_STORAGE_KEY, tz) } catch { /* noop */ }
  }
}
