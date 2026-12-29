import { t } from './i18n/index.js'
import { parseHMS, nextNYEMidnight, computePressPlayAt, formatLocalTime, formatHMS } from './timezone.js'

const GENRES = [
  'Sci-Fi / Action', 'Fantasy', 'Rom-Com', 'Drama', 'Animation',
  '80s Classic', 'Sports', 'Cult Classic', 'Horror', 'Musical'
]

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function filterMovies(movies, { genre = null, query = '', lang = 'en' } = {}) {
  const q = query.trim().toLowerCase()
  return movies.filter(m => {
    if (genre && m.genre !== genre) return false
    if (!q) return true
    const fields = [
      m.title,
      String(m.year),
      m.scene_short?.[lang] || m.scene_short?.en || '',
      m.scene_long?.[lang] || m.scene_long?.en || '',
      m.climax_line || ''
    ]
    return fields.some(f => f.toLowerCase().includes(q))
  })
}

function renderCard(movie, { tz, lang, pressPlayAt, now }) {
  const poster = escapeHtml(movie.poster)
  const pressIso = pressPlayAt.toISOString()
  const initial = countdownText(now, pressPlayAt, parseHMS(movie.runtime), lang)
  return `
    <a class="card" href="#/film/${escapeHtml(movie.imdb_id)}">
      <span class="poster" style="background-image:url('${poster}')" aria-label="${escapeHtml(movie.title)} poster"></span>
      <div class="card-overlay">
        <span class="card-countdown" data-press-at="${pressIso}" data-runtime="${escapeHtml(movie.runtime)}">${escapeHtml(initial)}</span>
      </div>
      <div class="info">
        <div class="title">${escapeHtml(movie.title)}</div>
        <div class="meta">${escapeHtml(movie.year)} · ${escapeHtml(t('genre.' + movie.genre, {}, lang))}</div>
      </div>
    </a>
  `
}

function countdownText(now, pressPlayAt, runtimeSec, lang) {
  const rem = Math.floor((pressPlayAt.getTime() - now.getTime()) / 1000)
  if (rem <= -runtimeSec) return t('card.too_late', {}, lang)
  if (rem <= 0) return t('card.now', {}, lang)
  if (rem >= 2 * 24 * 3600) {
    const d = Math.floor(rem / 86400)
    const h = Math.floor((rem % 86400) / 3600)
    const m = Math.floor((rem % 3600) / 60)
    return t('countdown.days', { d, h, m }, lang)
  }
  return formatHMS(rem)
}

export function tickGalleryCountdowns(nodes, now, lang) {
  for (const node of nodes) {
    const pressIso = node.getAttribute('data-press-at')
    const runtime = node.getAttribute('data-runtime')
    if (!pressIso || !runtime) continue
    const pressAt = new Date(pressIso)
    const runtimeSec = parseHMS(runtime)
    node.textContent = countdownText(now, pressAt, runtimeSec, lang)
  }
}

export function startGalleryCountdownLoop(root, { getNow = () => new Date(), getLang = () => 'en', schedule } = {}) {
  const sched = schedule || ((cb, ms) => setTimeout(cb, ms))
  let stopped = false
  function tick() {
    if (stopped || !root) return
    const nodes = root.querySelectorAll ? root.querySelectorAll('.card-countdown') : []
    tickGalleryCountdowns(nodes, getNow(), getLang())
    sched(tick, 1000)
  }
  tick()
  return () => { stopped = true }
}

export function renderGallery(movies, state) {
  const { tz, lang, now, genre, query, offsetSec = 0 } = state
  const nye = nextNYEMidnight(now, tz)

  // Hero example: use Endgame if present, else the first film
  const hero = movies.find(m => m.imdb_id === 'tt4154796') || movies[0]
  const heroPressPlay = hero ? computePressPlayAt(nye, parseHMS(hero.cue_timestamp), offsetSec) : null
  const heroTime = hero ? formatLocalTime(heroPressPlay, tz, lang) : ''
  const heroLine = hero?.climax_line || ''

  const exampleHtml = hero ? t('gallery.example', {
    title: escapeHtml(hero.title),
    time: escapeHtml(heroTime),
    tz: escapeHtml(tz),
    line: escapeHtml(heroLine)
  }, lang) : ''

  const genreChipsHtml = [
    `<button class="chip" data-genre="" aria-pressed="${!genre}">${t('genre.all', {}, lang)}</button>`,
    ...GENRES.map(g => `<button class="chip" data-genre="${escapeHtml(g)}" aria-pressed="${g === genre}">${escapeHtml(t('genre.' + g, {}, lang))}</button>`)
  ].join('')

  const filtered = filterMovies(movies, { genre, query, lang })

  const cards = filtered.map(m => {
    const pressAt = computePressPlayAt(nye, parseHMS(m.cue_timestamp), offsetSec)
    return renderCard(m, { tz, lang, pressPlayAt: pressAt, now })
  }).join('')

  const grid = filtered.length === 0
    ? `<div class="no-results">${t('gallery.no_results', {}, lang)}</div>`
    : `<div class="grid">${cards}</div>`

  return `
    <section class="gallery">
      <div class="gallery-hero">
        <h1>${t('gallery.title', {}, lang)}</h1>
        <p class="subtitle">${t('gallery.subtitle', {}, lang)}</p>
        <p class="example">${exampleHtml}</p>
      </div>
      <div class="filters" role="group">${genreChipsHtml}</div>
      <div class="search-row">
        <input type="search" id="gallery-search" placeholder="${t('gallery.search_placeholder', {}, lang)}" value="${escapeHtml(query || '')}" aria-label="${t('gallery.search_placeholder', {}, lang)}">
      </div>
      ${grid}
    </section>
  `
}

export function attachGalleryEvents(root, onChange) {
  root.querySelectorAll('.chip').forEach(btn => {
    btn.addEventListener('click', () => {
      const g = btn.getAttribute('data-genre')
      onChange({ genre: g || null })
    })
  })
  const input = root.querySelector('#gallery-search')
  if (input) {
    let timer
    input.addEventListener('input', () => {
      clearTimeout(timer)
      timer = setTimeout(() => onChange({ query: input.value }), 120)
    })
  }
}
