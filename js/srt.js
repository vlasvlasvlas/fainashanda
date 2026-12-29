const TIMESTAMP_RE = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' }

function decodeEntities(s) {
  return s.replace(/&(#?\w+);/g, (m, e) => ENTITIES[e] ?? m)
}

function stripTags(s) {
  return s.replace(/<[^>]+>/g, '')
}

function toMs(h, m, s, ms) {
  return (Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000 + Number(ms)
}

export function parseSRT(text) {
  if (typeof text !== 'string') return []
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const blocks = normalized.split(/\n\s*\n/)
  const cues = []
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trimEnd())
    while (lines.length && lines[0].trim() === '') lines.shift()
    if (lines.length < 2) continue
    // Optional index line; find the first line that matches a timestamp.
    let tsIdx = 0
    if (!TIMESTAMP_RE.test(lines[0])) tsIdx = 1
    if (tsIdx >= lines.length) continue
    const m = lines[tsIdx].match(TIMESTAMP_RE)
    if (!m) continue
    const start_ms = toMs(m[1], m[2], m[3], m[4])
    const end_ms = toMs(m[5], m[6], m[7], m[8])
    const text = lines.slice(tsIdx + 1).join('\n').trim()
    if (!text) continue
    cues.push({ start_ms, end_ms, text: decodeEntities(stripTags(text)) })
  }
  return cues
}

export function findActive(cues, filmMs) {
  let prev, current, next
  for (const c of cues) {
    if (c.end_ms <= filmMs) {
      prev = c
    } else if (c.start_ms <= filmMs && filmMs < c.end_ms) {
      current = c
    } else if (c.start_ms > filmMs) {
      next = c
      break
    }
  }
  return { prev, current, next }
}
