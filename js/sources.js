export function safeHref(url) {
  if (typeof url !== 'string') return ''
  const trimmed = url.trim()
  if (/^(magnet:|https?:\/\/)/i.test(trimmed)) return trimmed
  return ''
}

export function validateSource(s) {
  const errors = []
  if (!s || typeof s !== 'object') return ['source must be an object']
  if (!s.id || typeof s.id !== 'string') errors.push('missing field: id')
  const hasLabel = typeof s.label === 'string'
    ? s.label.trim().length > 0
    : Boolean(s.label && typeof s.label === 'object' && (s.label.en || s.label.es))
  if (!hasLabel) errors.push('missing field: label')
  const hasTpl = typeof s.url_template === 'string'
    ? s.url_template.trim().length > 0
    : Boolean(s.url_template && typeof s.url_template === 'object' && (s.url_template.en || s.url_template.es))
  if (!hasTpl) errors.push('missing field: url_template')
  return errors
}

function pickLocalized(val, lang = 'en') {
  if (typeof val === 'string') return val
  if (val && typeof val === 'object') return val[lang] || val.en || val.es || ''
  return ''
}

function interpolateTemplate(tpl, movie) {
  return tpl.replace(/\{(imdb_id|title|year)\}/g, (_, key) => {
    const raw = movie?.[key]
    if (raw === undefined || raw === null) return ''
    return encodeURIComponent(String(raw))
  })
}

/**
 * Resolves watch links for a movie from `sources` (data/sources.json),
 * prepending `movie.watch_url` if explicitly set on the movie.
 * Returns [{ id, label, href, isMagnet }].
 */
export function resolveWatchLinks(movie, sources = [], lang = 'en') {
  const out = []
  const seen = new Set()

  if (movie?.watch_url) {
    const href = safeHref(movie.watch_url)
    if (href) {
      seen.add(href)
      out.push({
        id: 'custom',
        label: lang === 'es' ? 'Ver película' : 'Watch film',
        href,
        isMagnet: /^magnet:/i.test(href)
      })
    }
  }

  if (Array.isArray(sources)) {
    for (const s of sources) {
      if (!s || typeof s !== 'object' || s.enabled === false) continue
      const tpl = pickLocalized(s.url_template, lang)
      if (!tpl) continue
      const href = safeHref(interpolateTemplate(tpl, movie))
      if (!href || seen.has(href)) continue
      seen.add(href)
      const label = pickLocalized(s.label, lang) || s.id || (lang === 'es' ? 'Ver' : 'Watch')
      out.push({
        id: s.id || label,
        label,
        href,
        isMagnet: /^magnet:/i.test(href)
      })
    }
  }

  return out
}
