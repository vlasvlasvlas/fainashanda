import { t } from './i18n/index.js'
import {
  DAY_CUTOFF_SEC,
  parseHMS, nextNYEMidnight, computePressPlayAt,
  formatLocalTime, formatLocalDate, formatLocalDateTime, isSameLocalDate,
  formatHMS, formatDayHMS
} from './timezone.js'
import { safeHref, resolveWatchLinks } from './sources.js'

const REPO_URL = 'https://github.com/vlasvlasvlas/fainashanda'
const ADD_MOVIE_ISSUE_URL = `${REPO_URL}/issues/new?template=add-movie.md&labels=add-movie&title=%5BAdd%20Movie%5D%20`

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

function firstTorrent(torrent) {
  if (!torrent) return null
  const list = Array.isArray(torrent) ? torrent : [torrent]
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const href = safeHref(item.magnet || item.url)
    if (href) {
      return {
        href,
        isMagnet: /^magnet:/i.test(href),
        label: item.label || item.source || ''
      }
    }
  }
  return null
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
  const pressOf = m => (nye ? computePressPlayAt(nye, parseHMS(m.cue_timestamp), offsetSec).getTime() : 0)
  if (sort === 'imdb') {
    return copy.sort((a, b) =>
      (Number(b.imdb_rating) || 0) - (Number(a.imdb_rating) || 0) ||
      pressOf(a) - pressOf(b) ||
      a.title.localeCompare(b.title)
    )
  }
  const isTooLate = m => {
    if (!now || !nye) return false
    return now.getTime() >= pressOf(m) + parseHMS(m.runtime) * 1000
  }
  if (sort === 'latest') {
    return copy.sort((a, b) => Number(isTooLate(a)) - Number(isTooLate(b)) || pressOf(b) - pressOf(a))
  }
  // Default: 'soonest' (viable films ordered chronologically by T-0 press-play time, too-late at end)
  return copy.sort((a, b) => Number(isTooLate(a)) - Number(isTooLate(b)) || pressOf(a) - pressOf(b))
}

export function cardCountdownState(now, pressPlayAt, runtimeSec, lang, cueSec = null) {
  const diffMs = pressPlayAt.getTime() - now.getTime()
  if (diffMs <= 0) {
    const elapsedMs = -diffMs
    if (elapsedMs >= runtimeSec * 1000) {
      return {
        status: 'too_late',
        text: t('card.too_late', {}, lang),
        label: t('card.ended', {}, lang),
        progress: 0,
        live: false
      }
    }
    const elapsedSec = Math.floor(elapsedMs / 1000)
    const progress = Math.min(100, Math.round((elapsedSec / Math.max(1, runtimeSec)) * 100))
    if (elapsedSec === 0) {
      return {
        status: 'now',
        text: t('card.now', {}, lang),
        label: t('card.now_zero', {}, lang),
        progress: 2,
        live: true
      }
    }
    const pastMidnight = cueSec !== null && elapsedSec > cueSec
    return {
      status: 'now',
      text: formatHMS(elapsedSec),
      label: pastMidnight ? t('card.past_midnight', {}, lang) : t('card.seek_to', {}, lang),
      progress: Math.max(2, progress),
      live: true
    }
  }
  const rem = Math.ceil(diffMs / 1000)
  const isImminent = rem <= 600 // <= 10 minutes
  const status = isImminent ? 'imminent' : (rem < DAY_CUTOFF_SEC ? 'today' : 'upcoming')
  const label = isImminent ? t('card.get_ready', {}, lang) : t('card.starts_in', {}, lang)
  const text = rem >= DAY_CUTOFF_SEC
    ? t('countdown.days', formatDayHMS(rem), lang)
    : formatHMS(rem)
  const progress = rem < DAY_CUTOFF_SEC
    ? Math.max(4, Math.min(100, Math.round(((DAY_CUTOFF_SEC - rem) / DAY_CUTOFF_SEC) * 100)))
    : 0
  return { status, text, label, progress, live: isImminent }
}

function renderCard(movie, { tz, lang, pressPlayAt, now, sources = [] }) {
  const poster = escapeHtml(movie.poster)
  const pressIso = pressPlayAt.toISOString()
  const runtimeSec = parseHMS(movie.runtime)
  const cueSec = parseHMS(movie.cue_timestamp)
  const cd = cardCountdownState(now, pressPlayAt, runtimeSec, lang, cueSec)
  const sameDay = isSameLocalDate(now, pressPlayAt, tz)
  const localPlayTime = sameDay
    ? formatLocalTime(pressPlayAt, tz, lang)
    : formatLocalDateTime(pressPlayAt, tz, lang)
  const playTitle = `${t('card.play_at', {}, lang)} ${formatLocalDateTime(pressPlayAt, tz, lang)}`
  const sceneShort = movie.scene_short?.[lang] || movie.scene_short?.en || ''
  const imdbHref = safeHref(movie.imdb_url)
  const watchLinks = resolveWatchLinks(movie, sources, lang)
  const tor = firstTorrent(movie.torrent)
  const ratingText = typeof movie.imdb_rating === 'number' ? ` ${movie.imdb_rating.toFixed(1)}` : ''

  let watchButtonsHtml = ''
  if (watchLinks.length === 1) {
    const w = watchLinks[0]
    watchButtonsHtml = `<a class="card-watch-btn" href="${escapeHtml(w.href)}"${w.isMagnet ? '' : ' target="_blank" rel="noopener"'} title="${escapeHtml(w.label)}"><span class="watch-tri" aria-hidden="true">▶</span> ${escapeHtml(t('detail.watch', {}, lang))}</a>`
  } else if (watchLinks.length > 1) {
    watchButtonsHtml = `<div class="card-watch-group">${watchLinks.map((w, i) =>
      `<a class="card-watch-btn${i === 0 ? '' : ' card-watch-btn--alt'}" href="${escapeHtml(w.href)}"${w.isMagnet ? '' : ' target="_blank" rel="noopener"'} title="${escapeHtml(w.label)}" aria-label="${escapeHtml(w.label)}"><span class="watch-tri" aria-hidden="true">▶</span> ${i + 1}</a>`
    ).join('')}</div>`
  }

  const torrentLinkHtml = tor
    ? `<span class="card-sep" aria-hidden="true">·</span><a class="card-link" href="${escapeHtml(tor.href)}"${tor.isMagnet ? '' : ' target="_blank" rel="noopener"'} title="${escapeHtml(tor.label || t('detail.torrent', {}, lang))}">${escapeHtml(tor.isMagnet ? t('detail.magnet', {}, lang) : t('detail.torrent', {}, lang))}</a>`
    : ''

  return `
    <article class="card" data-status="${cd.status}">
      <a class="card-main" href="#/film/${escapeHtml(movie.imdb_id)}">
        <div class="poster-wrap">
          <span class="poster" style="background-image:url('${poster}')" role="img" aria-label="${escapeHtml(t('common.poster', { title: movie.title }, lang))}"></span>
          <div class="card-top">
            <span class="card-play-at" title="${escapeHtml(playTitle)}">${escapeHtml(localPlayTime)}</span>
          </div>
          <div class="card-hud">
            <div class="card-hud-row">
              <span class="live-dot${cd.live ? ' live-dot--on' : ''}" aria-hidden="true"></span>
              <span class="card-status-label">${escapeHtml(cd.label)}</span>
            </div>
            <span class="card-countdown" data-press-at="${pressIso}" data-runtime="${escapeHtml(movie.runtime)}" data-cue="${escapeHtml(movie.cue_timestamp)}">${escapeHtml(cd.text)}</span>
            <div class="card-progress${cd.progress > 0 ? ' card-progress--active' : ''}" aria-hidden="true">
              <div class="card-progress-fill" style="width:${cd.progress}%"></div>
            </div>
          </div>
        </div>
        <div class="info">
          <div class="title">${escapeHtml(movie.title)} <span class="title-year">${escapeHtml(movie.year)}</span></div>
          <div class="scene-hook">${escapeHtml(sceneShort)}</div>
        </div>
      </a>
      <div class="card-foot">
        ${watchButtonsHtml}
        <div class="card-meta-links">
          ${imdbHref ? `<a class="card-link" href="${escapeHtml(imdbHref)}" target="_blank" rel="noopener">IMDb${escapeHtml(ratingText)} ↗</a>` : ''}
          ${torrentLinkHtml}
        </div>
      </div>
    </article>
  `
}

export function tickGalleryCountdowns(nodes, now, lang) {
  for (const node of nodes) {
    const pressIso = node.getAttribute('data-press-at')
    const runtime = node.getAttribute('data-runtime')
    const cue = node.getAttribute('data-cue')
    if (!pressIso || !runtime) continue
    const pressAt = new Date(pressIso)
    const runtimeSec = parseHMS(runtime)
    const cueSec = cue ? parseHMS(cue) : null
    const cd = cardCountdownState(now, pressAt, runtimeSec, lang, cueSec)
    node.textContent = cd.text

    if (typeof node.closest === 'function') {
      const card = node.closest('.card')
      if (card) {
        card.setAttribute('data-status', cd.status)
        const labelEl = card.querySelector('.card-status-label')
        if (labelEl) labelEl.textContent = cd.label
        const dotEl = card.querySelector('.live-dot')
        if (dotEl) dotEl.classList.toggle('live-dot--on', cd.live)
        const progEl = card.querySelector('.card-progress')
        if (progEl) progEl.classList.toggle('card-progress--active', cd.progress > 0)
        const fillEl = card.querySelector('.card-progress-fill')
        if (fillEl) fillEl.style.width = `${cd.progress}%`
      }
    }
  }
}

export function startGalleryCountdownLoop(root, { getNow = () => new Date(), getLang = () => 'en', getTz, onTick, onTargetChange, schedule, clear } = {}) {
  const customSchedule = typeof schedule === 'function'
  const sched = schedule || ((cb, ms) => setTimeout(cb, ms))
  const clr = clear || clearTimeout
  let stopped = false
  let timer = null
  let lastNyeMs = null

  function tick() {
    if (stopped || !root) return
    const now = getNow()
    if (typeof getTz === 'function') {
      const nyeMs = nextNYEMidnight(now, getTz()).getTime()
      if (lastNyeMs !== null && nyeMs !== lastNyeMs) {
        lastNyeMs = nyeMs
        if (typeof onTargetChange === 'function') onTargetChange(nyeMs)
        if (stopped) return
      } else {
        lastNyeMs = nyeMs
      }
    }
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
  const { tz, lang, now, genre, query, sort = 'soonest', offsetSec = 0, sources = [] } = state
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
    return renderCard(m, { tz, lang, pressPlayAt: pressAt, now, sources })
  }).join('')

  return {
    count: ordered.length,
    html: `<div class="grid">${cards}</div>`
  }
}

export function renderGallery(movies, state) {
  const { tz, lang, now, genre, query = '', sort = 'soonest', offsetSec = 0 } = state
  const nye = nextNYEMidnight(now, tz)

  // Hero example: Forrest Gump (Lt. Dan NYE toast) if present, else the first film
  const hero = movies.find(m => m.imdb_id === 'tt0109830') || movies[0]
  const heroPressPlay = hero ? computePressPlayAt(nye, parseHMS(hero.cue_timestamp), offsetSec) : null
  const heroTime = hero ? formatLocalDateTime(heroPressPlay, tz, lang) : ''
  const heroNyeDate = formatLocalDate(nye, tz, lang)
  const heroLine = hero?.climax_line || ''

  const heroStripHtml = hero ? `
    <a class="hero-strip" href="#/film/${escapeHtml(hero.imdb_id)}">
      <span class="hero-strip-film">${escapeHtml(hero.title)}</span>
      <span class="hero-strip-sep" aria-hidden="true">·</span>
      <span class="hero-strip-time">${escapeHtml(t('gallery.step_play', {}, lang))} <strong>${escapeHtml(heroTime)}</strong></span>
      <span class="hero-strip-arrow" aria-hidden="true">→</span>
      <span class="hero-strip-climax">${escapeHtml(heroNyeDate)} 00:00:00 <em>“${escapeHtml(heroLine)}”</em></span>
    </a>
  ` : ''

  const genreOptions = [
    `<option value=""${!genre ? ' selected' : ''}>${escapeHtml(t('genre.all', {}, lang))}</option>`,
    ...GENRES.map(g => `<option value="${escapeHtml(g)}"${g === genre ? ' selected' : ''}>${escapeHtml(t('genre.' + g, {}, lang))}</option>`)
  ].join('')

  const sortOptions = [
    { v: 'soonest', k: 'gallery.sort_soonest' },
    { v: 'latest', k: 'gallery.sort_latest' },
    { v: 'imdb', k: 'gallery.sort_imdb' },
    { v: 'title', k: 'gallery.sort_title' },
    { v: 'year', k: 'gallery.sort_year' }
  ].map(o => `<option value="${o.v}"${o.v === sort ? ' selected' : ''}>${escapeHtml(t(o.k, {}, lang))}</option>`).join('')

  const { count, html: gridHtml } = renderGalleryCards(movies, state)
  const isFiltered = Boolean(genre || (query && query.trim()))
  const countLabel = isFiltered ? t('gallery.count', { shown: count, total: movies.length }, lang) : ''

  return `
    <section class="gallery">
      <div class="gallery-hero">
        <h1>${escapeHtml(t('gallery.headline', {}, lang))}</h1>
        ${heroStripHtml}
      </div>

      <div class="toolbar">
        <div class="search-box">
          <svg class="search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>
          </svg>
          <input type="search" id="gallery-search" placeholder="${escapeHtml(t('gallery.search_placeholder', {}, lang))}" value="${escapeHtml(query || '')}" aria-label="${escapeHtml(t('gallery.search_placeholder', {}, lang))}">
          ${query ? `<button class="search-clear" type="button" id="search-clear" aria-label="${escapeHtml(t('gallery.clear_search', {}, lang))}">×</button>` : ''}
        </div>
        <div class="toolbar-controls">
          <span class="results-count" id="results-count" aria-live="polite">${escapeHtml(countLabel)}</span>
          <label class="select-wrap">
            <span class="sr-only">${escapeHtml(t('gallery.genre_label', {}, lang))}</span>
            <select class="select-ui" id="gallery-genre" aria-label="${escapeHtml(t('gallery.genre_label', {}, lang))}">${genreOptions}</select>
          </label>
          <label class="select-wrap">
            <span class="sr-only">${escapeHtml(t('gallery.sort_label', {}, lang))}</span>
            <select class="select-ui" id="gallery-sort" aria-label="${escapeHtml(t('gallery.sort_label', {}, lang))}">${sortOptions}</select>
          </label>
        </div>
      </div>

      <div id="gallery-grid-host">${gridHtml}</div>

      <div class="contribute-strip">
        <span>${escapeHtml(t('contribute.title', {}, lang))}</span>
        <a class="contribute-link" href="${ADD_MOVIE_ISSUE_URL}" target="_blank" rel="noopener">${escapeHtml(t('contribute.cta', {}, lang))} ↗</a>
      </div>
    </section>
  `
}

export function attachGalleryEvents(root, onChange) {
  let searchTimer = null

  function cancelSearchTimer() {
    if (searchTimer != null) {
      clearTimeout(searchTimer)
      searchTimer = null
    }
  }

  const genreSel = root.querySelector('#gallery-genre')
  if (genreSel) {
    genreSel.addEventListener('change', e => onChange({ genre: e.target.value || null }))
  }
  const sortSel = root.querySelector('#gallery-sort')
  if (sortSel) {
    sortSel.addEventListener('change', e => onChange({ sort: e.target.value }))
  }
  const input = root.querySelector('#gallery-search')
  if (input) {
    input.addEventListener('input', () => {
      cancelSearchTimer()
      searchTimer = setTimeout(() => {
        searchTimer = null
        onChange({ query: input.value })
      }, 100)
    })
  }

  function handleClick(e) {
    const clearBtn = e.target.closest && e.target.closest('#search-clear')
    if (clearBtn) {
      cancelSearchTimer()
      if (input) { input.value = ''; input.focus() }
      onChange({ query: '' })
      return
    }
    const resetBtn = e.target.closest && e.target.closest('#reset-filters')
    if (resetBtn) {
      cancelSearchTimer()
      if (input) input.value = ''
      if (genreSel) genreSel.value = ''
      onChange({ genre: null, query: '' })
      if (input) input.focus()
    }
  }

  root.addEventListener('click', handleClick)
  return () => {
    cancelSearchTimer()
    root.removeEventListener('click', handleClick)
  }
}
