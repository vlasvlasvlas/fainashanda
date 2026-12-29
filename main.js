import { loadMovies } from './js/data.js'
import { detectLanguage, getLanguage, setLanguage, t } from './js/i18n/index.js'
import {
  getTimezone, setTimezone, listTimezones, detectTimezone,
  parseHMS, nextNYEMidnight, computePressPlayAt, filmStatus, formatLocalTime, formatHMS
} from './js/timezone.js'
import { createRouter } from './js/router.js'
import { parseSRT, findActive } from './js/srt.js'
import { renderGallery, attachGalleryEvents, filterMovies } from './js/gallery.js'
import { renderDetail, attachDetailEvents } from './js/detail.js'
import {
  renderCountdown, startCountdownLoop,
  renderNowPlaying, startNowPlayingLoop
} from './js/countdown.js'
import { isFestiveWindow, applyTheme, startConfetti } from './js/theme.js'

const app = document.getElementById('app')
const confettiCanvas = document.getElementById('confetti')

const state = {
  movies: [],
  lang: 'en',
  tz: 'UTC',
  genre: null,
  query: '',
  offsetSec: 0,
  audioCue: false
}

let stopLoop = null

function renderHeader() {
  const festive = isFestiveWindow(new Date(), state.tz)
  const badge = festive ? `<span class="badge">${t('festive.badge')}</span>` : ''
  const tzs = listTimezones(state.tz)
  const tzOptions = tzs.map(z => `<option value="${z.value}"${z.value === state.tz ? ' selected' : ''}>${z.label}</option>`).join('')
  return `
    <header class="site-header">
      <div class="brand">Defainacaunda Films</div>
      <div class="controls">
        ${badge}
        <select class="tz-select" id="tz-select" aria-label="${t('common.timezone')}">${tzOptions}</select>
        <div class="lang-toggle" role="group" aria-label="Language">
          <button data-lang="en" aria-pressed="${state.lang === 'en'}">EN</button>
          <button data-lang="es" aria-pressed="${state.lang === 'es'}">ES</button>
        </div>
      </div>
    </header>
  `
}

function attachHeaderEvents() {
  app.querySelectorAll('.lang-toggle button').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.getAttribute('data-lang')
      state.lang = lang
      setLanguage(lang, window.localStorage)
      rerender()
    })
  })
  const tzSel = app.querySelector('#tz-select')
  if (tzSel) {
    tzSel.addEventListener('change', e => {
      state.tz = e.target.value
      setTimezone(state.tz, window.localStorage)
      applyTheme(isFestiveWindow(new Date(), state.tz))
      rerender()
    })
  }
}

function stopCurrentLoop() {
  if (stopLoop) { stopLoop(); stopLoop = null }
}

function rerender() {
  stopCurrentLoop()
  router.navigate(window.location.hash || '#/')
}

function mountGallery() {
  const html = renderHeader() + renderGallery(state.movies, {
    tz: state.tz, lang: state.lang, now: new Date(),
    genre: state.genre, query: state.query, offsetSec: state.offsetSec
  })
  app.innerHTML = html
  attachHeaderEvents()
  attachGalleryEvents(app, newState => {
    Object.assign(state, newState)
    mountGallery()
  })
}

function mountDetail(imdb_id) {
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) { app.innerHTML = renderHeader() + '<p class="no-results">Not found.</p>'; attachHeaderEvents(); return }
  const html = renderHeader() + renderDetail(movie, {
    now: new Date(), tz: state.tz, lang: state.lang, offsetSec: state.offsetSec
  })
  app.innerHTML = html
  attachHeaderEvents()
  attachDetailEvents(app, {
    onOffsetChange: v => { state.offsetSec = v; mountDetail(imdb_id) },
    onStart: () => router.navigate(`#/film/${imdb_id}/countdown`)
  })
}

async function mountCountdown(imdb_id) {
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) { app.innerHTML = renderHeader() + '<p class="no-results">Not found.</p>'; attachHeaderEvents(); return }
  const nye = nextNYEMidnight(new Date(), state.tz)
  const cueSec = parseHMS(movie.cue_timestamp)
  const pressPlayAt = computePressPlayAt(nye, cueSec, state.offsetSec)
  const runtimeSec = parseHMS(movie.runtime)

  const status = filmStatus(new Date(), pressPlayAt, runtimeSec)

  // Fetch SRT once; swallow failures (file missing = graceful empty karaoke).
  let cues = []
  try {
    const res = await fetch(movie.srt)
    if (res.ok) cues = parseSRT(await res.text())
  } catch { /* noop */ }

  if (status === 'too_late') {
    app.innerHTML = renderHeader() + `
      <div class="countdown">
        <div class="label">${movie.title}</div>
        <div class="in">${t('detail.too_late_tonight')}</div>
      </div>
    `
    attachHeaderEvents()
    return
  }

  if (status === 'in_progress') {
    mountNowPlaying(movie, pressPlayAt, cues, runtimeSec)
    return
  }

  // Phase 1 countdown
  app.innerHTML = renderHeader() + renderCountdown(movie, {
    now: new Date(), pressPlayAt, lang: state.lang, tz: state.tz
  })
  attachHeaderEvents()

  const audioCueEl = state.audioCue ? new Audio('assets/cue.wav') : null
  stopLoop = startCountdownLoop(
    app.querySelector('.countdown'),
    () => ({ now: new Date(), pressPlayAt, movie, lang: state.lang, tz: state.tz }),
    () => { stopCurrentLoop(); mountNowPlaying(movie, pressPlayAt, cues, runtimeSec) },
    { audioElement: audioCueEl }
  )
}

function mountNowPlaying(movie, pressPlayAt, cues, runtimeSec) {
  app.innerHTML = renderHeader() + renderNowPlaying(movie, {
    now: new Date(), pressPlayAt, cues, drift_ms: 0, lang: state.lang, runtimeSec
  })
  attachHeaderEvents()
  stopLoop = startNowPlayingLoop(
    app.querySelector('.nowplaying'),
    () => ({ now: new Date(), pressPlayAt, cues, drift_ms: 0, movie, lang: state.lang, runtimeSec }),
    () => { /* climax reached */ }
  )
}

const router = createRouter([
  { pattern: /^#?\/?$/, handler: () => mountGallery() },
  { pattern: /^#\/film\/([^/]+)\/countdown$/, handler: ([id]) => mountCountdown(id) },
  { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => mountDetail(id) }
], {
  win: window,
  onNotFound: () => mountGallery()
})

async function boot() {
  // Language detection + storage
  const stored = window.localStorage.getItem('lang')
  const initialLang = stored || detectLanguage(navigator.language)
  setLanguage(initialLang, window.localStorage)
  state.lang = getLanguage(window.localStorage)

  state.tz = getTimezone(window.localStorage)

  applyTheme(isFestiveWindow(new Date(), state.tz))
  startConfetti(confettiCanvas)

  try {
    state.movies = await loadMovies()
  } catch (e) {
    app.innerHTML = `<p class="no-results">Failed to load catalog: ${e.message}</p>`
    return
  }

  router.start()
}

boot()
