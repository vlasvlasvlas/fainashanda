const HMS_RE = /^\d{1,2}:[0-5]\d:[0-5]\d$/

const REQUIRED = [
  'imdb_id', 'title', 'year', 'genre', 'cut',
  'runtime', 'cue_timestamp',
  'climax_line', 'poster', 'srt', 'imdb_url', 'letterboxd_url'
]

export function validateMovie(m) {
  const errors = []
  if (!m || typeof m !== 'object') return ['not an object']

  for (const k of REQUIRED) {
    if (m[k] === undefined || m[k] === null || m[k] === '') {
      errors.push(`missing field: ${k}`)
    }
  }

  for (const k of ['scene_short', 'scene_long']) {
    const v = m[k]
    if (!v || typeof v !== 'object') {
      errors.push(`missing field: ${k}.{en,es}`)
    } else {
      if (!v.en) errors.push(`missing field: ${k}.en`)
      if (!v.es) errors.push(`missing field: ${k}.es`)
    }
  }

  if (m.cue_timestamp && !HMS_RE.test(m.cue_timestamp)) {
    errors.push(`malformed cue_timestamp: ${m.cue_timestamp}`)
  }
  if (m.runtime && !HMS_RE.test(m.runtime)) {
    errors.push(`malformed runtime: ${m.runtime}`)
  }

  if (!('torrent' in m)) {
    errors.push('missing field: torrent (use null)')
  } else if (m.torrent !== null && typeof m.torrent !== 'object') {
    errors.push('torrent must be null or object')
  }

  return errors
}

export async function loadMovies(baseURL = '') {
  const res = await fetch(`${baseURL}data/movies.json`)
  if (!res.ok) throw new Error(`Failed to load movies: ${res.status}`)
  return res.json()
}

export async function loadSources(baseURL = '') {
  try {
    const res = await fetch(`${baseURL}data/sources.json`)
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}
