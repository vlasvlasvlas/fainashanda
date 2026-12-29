import { loadMovies } from './js/data.js'
import { detectLanguage, getLanguage, setLanguage, t } from './js/i18n/index.js'
import {
  getTimezone, setTimezone, listTimezones,
  parseHMS, nextNYEMidnight, computePressPlayAt, filmStatus
} from './js/timezone.js'
import { createRouter } from './js/router.js'
import { parseSRT } from './js/srt.js'
import { createLifecycle } from './js/lifecycle.js'
import { renderGallery, attachGalleryEvents, startGalleryCountdownLoop } from './js/gallery.js'
import { renderDetail, attachDetailEvents } from './js/detail.js'
import {
  renderCountdown, startCountdownLoop,
  renderNowPlaying, startNowPlayingLoop
} from './js/countdown.js'
import { isFestiveWindow, applyTheme, startConfetti, startFestiveWatcher } from './js/theme.js'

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

const lifecycle = createLifecycle()
let stopConfetti = null

function setFestive(festive) {
  applyTheme(festive)
  if (festive && !stopConfetti) {
    stopConfetti = startConfetti(confettiCanvas)
  } else if (!festive && stopConfetti) {
    stopConfetti()
    stopConfetti = null
  }
}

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
      setFestive(isFestiveWindow(new Date(), state.tz))
      rerender()
    })
  }
}

function rerender() {
  router.navigate(window.location.hash || '#/')
}

// Preserve focus + caret on the gallery search input across rerenders.
function captureFocus() {
  const active = document.activeElement
  if (!active || !active.id) return null
  const sel = typeof active.selectionStart === 'number'
    ? { start: active.selectionStart, end: active.selectionEnd }
    : null
  return { id: active.id, sel }
}

function restoreFocus(snapshot) {
  if (!snapshot) return
  const el = document.getElementById(snapshot.id)
  if (!el) return
  el.focus()
  if (snapshot.sel && typeof el.setSelectionRange === 'function') {
    try { el.setSelectionRange(snapshot.sel.start, snapshot.sel.end) } catch { /* noop */ }
  }
}

function mountGallery() {
  lifecycle.stop()
  const snapshot = captureFocus()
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
  restoreFocus(snapshot)
  const stopper = startGalleryCountdownLoop(app, {
    getNow: () => new Date(),
    getLang: () => state.lang
  })
  lifecycle.setStopper(stopper)
}

function mountDetail(imdb_id) {
  lifecycle.stop()
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) {
    app.innerHTML = renderHeader() + '<p class="no-results">Not found.</p>'
    attachHeaderEvents()
    return
  }
  app.innerHTML = renderHeader() + renderDetail(movie, {
    now: new Date(), tz: state.tz, lang: state.lang, offsetSec: state.offsetSec
  })
  attachHeaderEvents()
  attachDetailEvents(app, {
    onOffsetChange: v => { state.offsetSec = v; mountDetail(imdb_id) },
    onStart: () => router.navigate(`#/film/${imdb_id}/countdown`)
  })
}

async function mountCountdown(imdb_id) {
  lifecycle.stop()
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) {
    app.innerHTML = renderHeader() + '<p class="no-results">Not found.</p>'
    attachHeaderEvents()
    return
  }
  const nye = nextNYEMidnight(new Date(), state.tz)
  const cueSec = parseHMS(movie.cue_timestamp)
  const pressPlayAt = computePressPlayAt(nye, cueSec, state.offsetSec)
  const runtimeSec = parseHMS(movie.runtime)

  const status = filmStatus(new Date(), pressPlayAt, runtimeSec)

  let cues = []
  try {
    const res = await fetch(movie.srt)
    if (res.ok) cues = parseSRT(await res.text())
  } catch { /* srt optional */ }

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

  app.innerHTML = renderHeader() + renderCountdown(movie, {
    now: new Date(), pressPlayAt, lang: state.lang, tz: state.tz
  })
  attachHeaderEvents()

  const audioCueEl = state.audioCue ? new Audio('assets/cue.wav') : null
  const stopper = startCountdownLoop(
    app.querySelector('.countdown'),
    () => ({ now: new Date(), pressPlayAt, movie, lang: state.lang, tz: state.tz }),
    () => {
      lifecycle.stop()
      mountNowPlaying(movie, pressPlayAt, cues, runtimeSec)
    },
    { audioElement: audioCueEl }
  )
  lifecycle.setStopper(stopper)
}

function mountNowPlaying(movie, pressPlayAt, cues, runtimeSec) {
  lifecycle.stop()
  app.innerHTML = renderHeader() + renderNowPlaying(movie, {
    now: new Date(), pressPlayAt, cues, drift_ms: 0, lang: state.lang, runtimeSec
  })
  attachHeaderEvents()
  const stopper = startNowPlayingLoop(
    app.querySelector('.nowplaying'),
    () => ({ now: new Date(), pressPlayAt, cues, drift_ms: 0, movie, lang: state.lang, runtimeSec }),
    () => { /* climax reached */ }
  )
  lifecycle.setStopper(stopper)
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
  const stored = window.localStorage.getItem('lang')
  const initialLang = stored || detectLanguage(navigator.language)
  setLanguage(initialLang, window.localStorage)
  state.lang = getLanguage(window.localStorage)
  state.tz = getTimezone(window.localStorage)

  // Festive watcher: initial call + auto-toggle every minute.
  startFestiveWatcher({ tz: state.tz }, setFestive)

  try {
    state.movies = await loadMovies()
  } catch (e) {
    app.innerHTML = renderHeader() + `<p class="no-results">Failed to load catalog: ${e.message}</p>`
    attachHeaderEvents()
    return
  }

  router.start()
}

boot()
