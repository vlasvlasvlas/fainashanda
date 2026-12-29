import { t } from './i18n/index.js'
import {
  parseHMS, nextNYEMidnight, computePressPlayAt,
  formatLocalTime, formatHMS, formatDayHMS
} from './timezone.js'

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

export function sortMovies(movies, { sort = 'soonest', nye, now, offsetSec = 0 } = {}) {
  const copy = [...movies]
  if (sort === 'title') {
    return copy.sort((a, b) => a.title.localeCompare(b.title))
  }
  if (sort === 'year') {
    return copy.sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))
  }
  const pressOf = m => computePressPlayAt(nye, parseHMS(m.cue_timestamp), offsetSec).getTime()
  const isTooLate = m => {
    if (!now) return false
    return now.getTime() >= pressOf(m) + parseHMS(m.runtime) * 1000
  }
  if (sort === 'latest') {
    return copy.sort((a, b) => Number(isTooLate(a)) - Number(isTooLate(b)) || pressOf(b) - pressOf(a))
  }
  // Default: 'soonest' (viable films ordered chronologically by T-0 press-play time, too-late at end)
  return copy.sort((a, b) => Number(isTooLate(a)) - Number(isTooLate(b)) || pressOf(a) - pressOf(b))
}

export function cardCountdownState(now, pressPlayAt, runtimeSec, lang) {
  const rem = Math.floor((pressPlayAt.getTime() - now.getTime()) / 1000)
  if (rem <= -runtimeSec) {
    return {
      status: 'too_late',
      text: t('card.too_late', {}, lang),
      label: t('card.too_late', {}, lang),
      progress: 100
    }
  }
  if (rem <= 0) {
    const elapsedSec = Math.max(0, -rem)
    const progress = Math.min(100, Math.round((elapsedSec / Math.max(1, runtimeSec)) * 100))
    return {
      status: 'now',
      text: t('card.now', {}, lang),
      label: elapsedSec >= 5
        ? t('card.in_progress', { elapsed: formatHMS(elapsedSec) }, lang)
        : t('card.now', {}, lang),
      progress
    }
  }
  const isImminent = rem <= 600 // <= 10 minutes
  const status = isImminent ? 'imminent' : (rem < 24 * 3600 ? 'today' : 'upcoming')
  const label = isImminent ? t('card.get_ready', {}, lang) : t('card.starts_in', {}, lang)
  const text = rem >= 2 * 24 * 3600
    ? t('countdown.days', formatDayHMS(rem), lang)
    : formatHMS(rem)
  // Fill bar rises smoothly over the final 24h leading into T-0
  const progress = rem < 24 * 3600
    ? Math.max(4, Math.min(100, Math.round(((24 * 3600 - rem) / (24 * 3600)) * 100)))
    : 0
  return { status, text, label, progress }
}

function renderCard(movie, { tz, lang, pressPlayAt, now }) {
  const poster = escapeHtml(movie.poster)
  const pressIso = pressPlayAt.toISOString()
  const runtimeSec = parseHMS(movie.runtime)
  const cd = cardCountdownState(now, pressPlayAt, runtimeSec, lang)
  const localPlayTime = formatLocalTime(pressPlayAt, tz, lang)
  const sceneShort = movie.scene_short?.[lang] || movie.scene_short?.en || ''

  return `
    <a class="card" href="#/film/${escapeHtml(movie.imdb_id)}" data-status="${cd.status}">
      <div class="poster-wrap">
        <span class="poster" style="background-image:url('${poster}')" role="img" aria-label="${escapeHtml(movie.title)} poster"></span>
        <div class="card-top">
          <span class="card-year">${escapeHtml(movie.year)}</span>
          <span class="card-play-at" title="${escapeHtml(t('detail.press_play_at', {}, lang))}">
            <span class="play-tri" aria-hidden="true">▶</span> ${escapeHtml(localPlayTime)}
          </span>
        </div>
        <div class="card-hud">
          <div class="card-hud-row">
            <span class="live-dot" aria-hidden="true"></span>
            <span class="card-status-label">${escapeHtml(cd.label)}</span>
          </div>
          <span class="card-countdown" data-press-at="${pressIso}" data-runtime="${escapeHtml(movie.runtime)}">${escapeHtml(cd.text)}</span>
          <div class="card-progress" aria-hidden="true">
            <div class="card-progress-fill" style="width:${cd.progress}%"></div>
          </div>
        </div>
      </div>
      <div class="info">
        <div class="title">${escapeHtml(movie.title)}</div>
        <div class="scene-hook">${escapeHtml(sceneShort)}</div>
        <div class="meta">
          <span class="meta-genre">${escapeHtml(t('genre.' + movie.genre, {}, lang))}</span>
          <span class="meta-cue">${escapeHtml(movie.cue_timestamp)}</span>
        </div>
      </div>
    </a>
  `
}

export function tickGalleryCountdowns(nodes, now, lang) {
  for (const node of nodes) {
    const pressIso = node.getAttribute('data-press-at')
    const runtime = node.getAttribute('data-runtime')
    if (!pressIso || !runtime) continue
    const pressAt = new Date(pressIso)
    const runtimeSec = parseHMS(runtime)
    const cd = cardCountdownState(now, pressAt, runtimeSec, lang)
    node.textContent = cd.text

    if (typeof node.closest === 'function') {
      const card = node.closest('.card')
      if (card) {
        card.setAttribute('data-status', cd.status)
        const labelEl = card.querySelector('.card-status-label')
        if (labelEl) labelEl.textContent = cd.label
        const fillEl = card.querySelector('.card-progress-fill')
        if (fillEl) fillEl.style.width = `${cd.progress}%`
      }
    }
  }
}

export function startGalleryCountdownLoop(root, { getNow = () => new Date(), getLang = () => 'en', onTick, schedule, clear } = {}) {
  const customSchedule = typeof schedule === 'function'
  const sched = schedule || ((cb, ms) => setTimeout(cb, ms))
  const clr = clear || clearTimeout
  let stopped = false
  let timer = null

  function tick() {
    if (stopped || !root) return
    const now = getNow()
    const lang = getLang()
    const nodes = root.querySelectorAll ? root.querySelectorAll('.card-countdown') : []
    tickGalleryCountdowns(nodes, now, lang)
    if (typeof onTick === 'function') onTick(now)
    const delay = customSchedule ? 1000 : Math.max(50, 1000 - (now.getTime() % 1000) + 15)
    timer = sched(tick, delay)
  }

  function handleVisibility() {
    if (typeof document !== 'undefined' && !document.hidden && !stopped) {
      if (timer != null) clr(timer)
      tick()
    }
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibility)
  }

  tick()
  return () => {
    stopped = true
    if (timer != null) clr(timer)
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }
}

export function renderGalleryCards(movies, state) {
  const { tz, lang, now, genre, query, sort = 'soonest', offsetSec = 0 } = state
  const nye = nextNYEMidnight(now, tz)
  const filtered = filterMovies(movies, { genre, query, lang })
  const ordered = sortMovies(filtered, { sort, nye, now, offsetSec })

  if (ordered.length === 0) {
    return {
      count: 0,
      html: `
        <div class="no-results">
          <p>${escapeHtml(t('gallery.no_results', {}, lang))}</p>
          <button class="btn-secondary" type="button" id="reset-filters">${escapeHtml(t('gallery.reset_filters', {}, lang))}</button>
        </div>
      `
    }
  }

  const cards = ordered.map(m => {
    const pressAt = computePressPlayAt(nye, parseHMS(m.cue_timestamp), offsetSec)
    return renderCard(m, { tz, lang, pressPlayAt: pressAt, now })
  }).join('')

  return {
    count: ordered.length,
    html: `<div class="grid">${cards}</div>`
  }
}

export function renderGallery(movies, state) {
  const { tz, lang, now, genre, query = '', sort = 'soonest', offsetSec = 0 } = state
  const nye = nextNYEMidnight(now, tz)

  // Hero example: use Endgame if present, else the first film
  const hero = movies.find(m => m.imdb_id === 'tt4154796') || movies[0]
  const heroPressPlay = hero ? computePressPlayAt(nye, parseHMS(hero.cue_timestamp), offsetSec) : null
  const heroTime = hero ? formatLocalTime(heroPressPlay, tz, lang) : ''
  const heroLine = hero?.climax_line || ''

  const exampleHtml = hero ? t('gallery.example', {
    title: `<strong>${escapeHtml(hero.title)}</strong>`,
    time: `<span class="time">${escapeHtml(heroTime)}</span>`,
    tz: escapeHtml(tz.replace(/_/g, ' ')),
    line: `<span class="line">“${escapeHtml(heroLine)}”</span>`
  }, lang) : ''

  const heroFlowHtml = hero ? `
    <a class="hero-flow" href="#/film/${escapeHtml(hero.imdb_id)}">
      <div class="flow-step">
        <span class="flow-k">${escapeHtml(t('gallery.step_play', {}, lang))}</span>
        <span class="flow-v flow-v--gold">${escapeHtml(heroTime)}</span>
      </div>
      <span class="flow-arrow" aria-hidden="true">→</span>
      <div class="flow-step">
        <span class="flow-k">${escapeHtml(t('gallery.step_cue', {}, lang))}</span>
        <span class="flow-v">${escapeHtml(hero.cue_timestamp)}</span>
      </div>
      <span class="flow-arrow" aria-hidden="true">→</span>
      <div class="flow-step flow-step--climax">
        <span class="flow-k">${escapeHtml(t('gallery.step_midnight', {}, lang))}</span>
        <span class="flow-v">“${escapeHtml(heroLine)}”</span>
      </div>
    </a>
  ` : ''

  const genreChipsHtml = [
    `<button class="chip" type="button" data-genre="" aria-pressed="${!genre}">${escapeHtml(t('genre.all', {}, lang))}</button>`,
    ...GENRES.map(g => `<button class="chip" type="button" data-genre="${escapeHtml(g)}" aria-pressed="${g === genre}">${escapeHtml(t('genre.' + g, {}, lang))}</button>`)
  ].join('')

  const sortOptions = [
    { v: 'soonest', k: 'gallery.sort_soonest' },
    { v: 'latest', k: 'gallery.sort_latest' },
    { v: 'title', k: 'gallery.sort_title' },
    { v: 'year', k: 'gallery.sort_year' }
  ].map(o => `<option value="${o.v}"${o.v === sort ? ' selected' : ''}>${escapeHtml(t(o.k, {}, lang))}</option>`).join('')

  const { count, html: gridHtml } = renderGalleryCards(movies, state)
  const countLabel = count === movies.length
    ? t('gallery.count_all', { total: movies.length }, lang)
    : t('gallery.count', { shown: count, total: movies.length }, lang)

  return `
    <section class="gallery">
      <div class="gallery-hero">
        <div class="hero-copy">
          <div class="hero-eyebrow">${escapeHtml(t('gallery.eyebrow', {}, lang))}</div>
          <h1>${escapeHtml(t('gallery.headline', {}, lang))}</h1>
          <p class="subtitle">${escapeHtml(t('gallery.subtitle', {}, lang))}</p>
          <p class="example">${exampleHtml}</p>
        </div>
        ${heroFlowHtml}
      </div>

      <div class="toolbar">
        <div class="toolbar-top">
          <div class="search-box">
            <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>
            </svg>
            <input type="search" id="gallery-search" placeholder="${escapeHtml(t('gallery.search_placeholder', {}, lang))}" value="${escapeHtml(query || '')}" aria-label="${escapeHtml(t('gallery.search_placeholder', {}, lang))}">
            ${query ? `<button class="search-clear" type="button" id="search-clear" aria-label="${escapeHtml(t('gallery.clear_search', {}, lang))}">×</button>` : ''}
          </div>
          <div class="toolbar-meta">
            <span class="results-count" id="results-count">${escapeHtml(countLabel)}</span>
            <label class="sort-control">
              <span class="sr-only">${escapeHtml(t('gallery.sort_label', {}, lang))}</span>
              <select class="select-ui" id="gallery-sort" aria-label="${escapeHtml(t('gallery.sort_label', {}, lang))}">${sortOptions}</select>
            </label>
          </div>
        </div>
        <div class="filters" role="group" aria-label="Genres">${genreChipsHtml}</div>
      </div>

      <div id="gallery-grid-host">${gridHtml}</div>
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
  const sortSel = root.querySelector('#gallery-sort')
  if (sortSel) {
    sortSel.addEventListener('change', e => onChange({ sort: e.target.value }))
  }
  const input = root.querySelector('#gallery-search')
  if (input) {
    let timer
    input.addEventListener('input', () => {
      clearTimeout(timer)
      timer = setTimeout(() => onChange({ query: input.value }), 100)
    })
  }
  const clearBtn = root.querySelector('#search-clear')
  if (clearBtn) {
    clearBtn.addEventListener('click', () => onChange({ query: '' }))
  }
  const resetBtn = root.querySelector('#reset-filters')
  if (resetBtn) {
    resetBtn.addEventListener('click', () => onChange({ genre: null, query: '' }))
  }
}
