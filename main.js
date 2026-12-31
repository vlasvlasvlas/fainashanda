import { loadMovies, loadSources } from './js/data.js'
import { detectLanguage, getLanguage, setLanguage, t } from './js/i18n/index.js'
import {
  getTimezone, setTimezone, listTimezones,
  parseHMS, nextNYEMidnight, computePressPlayAt, filmStatus, formatLocalDateTime
} from './js/timezone.js'
import { createRouter } from './js/router.js'
import { parseSRT } from './js/srt.js'
import { createLifecycle } from './js/lifecycle.js'
import {
  renderGallery, renderGalleryCards, attachGalleryEvents, startGalleryCountdownLoop
} from './js/gallery.js'
import {
  renderDetail, attachDetailEvents, startDetailCountdownLoop
} from './js/detail.js'
import {
  renderCountdown, attachCountdownEvents, startCountdownLoop,
  renderNowPlaying, attachNowPlayingEvents, startNowPlayingLoop
} from './js/countdown.js'
import { isFestiveWindow, applyTheme, startConfetti, startFestiveWatcher } from './js/theme.js'

const REPO_URL = 'https://github.com/vlasvlasvlas/fainashanda'
const REF_VIDEO_URL = 'https://www.youtube.com/watch?v=nElXffYrpLY'

const app = document.getElementById('app')
const confettiCanvas = document.getElementById('confetti')

const state = {
  movies: [],
  sources: [],
  lang: 'en',
  tz: 'UTC',
  genre: null,
  query: '',
  sort: 'soonest',
  offsetSec: 0,
  audioCue: false
}

const lifecycle = createLifecycle()
const srtCache = new Map()
let mountSeq = 0
let stopConfetti = null
let stopFestiveWatcher = null
let sharedAudio = null
let audioUnlocked = false
let skipNextScrollReset = false

function forceFestiveParam() {
  try {
    return new URLSearchParams(window.location.search).get('festive') === '1'
  } catch {
    return false
  }
}

function isFestiveNow(now = new Date()) {
  return forceFestiveParam() || isFestiveWindow(now, state.tz)
}

function setFestive(festive) {
  applyTheme(festive)
  if (festive && !stopConfetti) {
    stopConfetti = startConfetti(confettiCanvas)
  } else if (!festive && stopConfetti) {
    stopConfetti()
    stopConfetti = null
  }
}

function getAudioElement() {
  if (!sharedAudio && typeof Audio !== 'undefined') {
    sharedAudio = new Audio('assets/cue.wav')
  }
  return sharedAudio
}

function unlockAudio() {
  if (audioUnlocked) return
  const el = getAudioElement()
  if (!el || typeof el.play !== 'function') return
  const prevMuted = el.muted
  el.muted = true
  const p = el.play()
  if (p && typeof p.then === 'function') {
    p.then(() => {
      el.pause()
      try { el.currentTime = 0 } catch { /* noop */ }
      el.muted = prevMuted
      audioUnlocked = true
    }).catch(() => {
      el.muted = prevMuted
    })
  } else {
    el.muted = prevMuted
  }
}

function readStorage(key) {
  try { return window.localStorage.getItem(key) } catch { return null }
}

function writeStorage(key, value) {
  try { window.localStorage.setItem(key, value) } catch { /* noop */ }
}

function readAudioCuePref() {
  return readStorage('audioCue') === 'true'
}

function saveAudioCuePref(enabled) {
  state.audioCue = Boolean(enabled)
  writeStorage('audioCue', state.audioCue ? 'true' : 'false')
}

function readSessionDrift(imdb_id) {
  try {
    const raw = window.sessionStorage.getItem(`drift:${imdb_id}`)
    const val = Number(raw)
    return Number.isFinite(val) ? val : 0
  } catch {
    return 0
  }
}

function saveSessionDrift(imdb_id, ms) {
  try { window.sessionStorage.setItem(`drift:${imdb_id}`, String(ms)) } catch { /* noop */ }
}

function updateHeaderClock(now = new Date()) {
  const el = document.getElementById('header-clock-time')
  if (el) el.textContent = formatLocalDateTime(now, state.tz, state.lang)
}

function startHeaderClockOnly({ onTargetChange } = {}) {
  let stopped = false
  let timer = null
  let lastNyeMs = nextNYEMidnight(new Date(), state.tz).getTime()
  function tick() {
    if (stopped) return
    const now = new Date()
    const nyeMs = nextNYEMidnight(now, state.tz).getTime()
    if (nyeMs !== lastNyeMs) {
      lastNyeMs = nyeMs
      if (typeof onTargetChange === 'function') onTargetChange(nyeMs)
      if (stopped) return
    }
    updateHeaderClock(now)
    timer = setTimeout(tick, Math.max(50, 1000 - (now.getTime() % 1000) + 15))
  }
  tick()
  return () => {
    stopped = true
    if (timer != null) clearTimeout(timer)
  }
}

function captureControlFocus() {
  const active = document.activeElement
  if (!active) return null
  if (active.id) return { id: active.id }
  const lang = active.getAttribute && active.getAttribute('data-lang')
  if (lang) return { lang }
  return null
}

function restoreControlFocus(snap) {
  if (!snap) return
  if (snap.id) {
    const el = document.getElementById(snap.id)
    if (el) el.focus()
  } else if (snap.lang) {
    const el = app.querySelector(`.lang-toggle button[data-lang="${snap.lang}"]`)
    if (el) el.focus()
  }
}

function scrollToTopIfNavigating() {
  if (skipNextScrollReset) {
    skipNextScrollReset = false
    return
  }
  if (typeof window.scrollTo === 'function') window.scrollTo(0, 0)
}

function renderHeader(now = new Date()) {
  const festive = isFestiveNow(now)
  const badge = festive ? `<span class="badge">${t('festive.badge', {}, state.lang)}</span>` : ''
  const tzs = listTimezones(state.tz)
  const tzOptions = tzs.map(z =>
    `<option value="${z.value}"${z.value === state.tz ? ' selected' : ''}>${z.label}</option>`
  ).join('')
  const clockStr = formatLocalDateTime(now, state.tz, state.lang)
  return `
    <header class="site-header">
      <div class="site-header-inner">
        <a class="brand" href="#/">
          <span class="brand-mark" aria-hidden="true">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 7v5l3.5 2"/>
            </svg>
          </span>
          <span class="brand-name">${t('brand.name', {}, state.lang)}</span>
        </a>
        <div class="controls">
          ${badge}
          <span class="header-clock" id="header-clock-time" title="${t('common.local_time', {}, state.lang)}">${clockStr}</span>
          <select class="tz-select" id="tz-select" aria-label="${t('common.timezone', {}, state.lang)}">${tzOptions}</select>
          <div class="lang-toggle" role="group" aria-label="${t('common.language', {}, state.lang)}">
            <button type="button" data-lang="en" aria-pressed="${state.lang === 'en'}">EN</button>
            <button type="button" data-lang="es" aria-pressed="${state.lang === 'es'}">ES</button>
          </div>
        </div>
      </div>
    </header>
  `
}

function renderFooter() {
  return `
    <footer class="site-footer">
      <div class="site-footer-inner">
        <div class="footer-brand">
          <strong>${t('brand.name', {}, state.lang)}</strong>
          <span aria-hidden="true">·</span>
          <a href="${REF_VIDEO_URL}" target="_blank" rel="noopener">${t('footer.ref', {}, state.lang)} ↗</a>
        </div>
        <div class="footer-links">
          <a href="${REPO_URL}" target="_blank" rel="noopener">GitHub ↗</a>
        </div>
      </div>
    </footer>
  `
}

function renderPage(bodyHtml, now = new Date()) {
  return `${renderHeader(now)}<main class="page-shell">${bodyHtml}</main>${renderFooter()}`
}

function syncDocumentMeta() {
  document.documentElement.lang = state.lang
  document.title = `${t('brand.name', {}, state.lang)} — ${t('brand.sub', {}, state.lang)}`
}

function rerenderInPlace() {
  const focusSnap = captureControlFocus()
  skipNextScrollReset = true
  router.navigate(window.location.hash || '#/')
  restoreControlFocus(focusSnap)
}

function attachHeaderEvents() {
  app.querySelectorAll('.lang-toggle button').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.getAttribute('data-lang')
      if (lang === state.lang) return
      state.lang = lang
      setLanguage(lang, window.localStorage)
      syncDocumentMeta()
      rerenderInPlace()
    })
  })
  const tzSel = app.querySelector('#tz-select')
  if (tzSel) {
    tzSel.addEventListener('change', e => {
      state.tz = e.target.value
      setTimezone(state.tz, window.localStorage)
      restartFestiveWatcher()
      rerenderInPlace()
    })
  }
}

function restartFestiveWatcher() {
  if (stopFestiveWatcher) {
    stopFestiveWatcher()
    stopFestiveWatcher = null
  }
  stopFestiveWatcher = startFestiveWatcher({ tz: state.tz }, festive => {
    setFestive(forceFestiveParam() || festive)
  })
}

function updateGalleryGridInPlace() {
  const host = document.getElementById('gallery-grid-host')
  // Bail cleanly if we already navigated away from the gallery
  if (!host) return

  const now = new Date()
  const { count, html } = renderGalleryCards(state.movies, {
    tz: state.tz, lang: state.lang, now,
    genre: state.genre, query: state.query, sort: state.sort, offsetSec: state.offsetSec,
    sources: state.sources
  })
  host.innerHTML = html

  const countEl = document.getElementById('results-count')
  if (countEl) {
    const isFiltered = Boolean(state.genre || (state.query && state.query.trim()))
    countEl.textContent = isFiltered
      ? t('gallery.count', { shown: count, total: state.movies.length }, state.lang)
      : ''
  }

  const searchBox = app.querySelector('.search-box')
  const existingClear = document.getElementById('search-clear')
  if (state.query && !existingClear && searchBox) {
    const btn = document.createElement('button')
    btn.className = 'search-clear'
    btn.type = 'button'
    btn.id = 'search-clear'
    btn.setAttribute('aria-label', t('gallery.clear_search', {}, state.lang))
    btn.textContent = '×'
    searchBox.appendChild(btn)
  } else if (!state.query && existingClear) {
    existingClear.remove()
  }
}

function mountGallery() {
  mountSeq++
  lifecycle.stop()
  scrollToTopIfNavigating()
  const now = new Date()
  app.innerHTML = renderPage(renderGallery(state.movies, {
    tz: state.tz, lang: state.lang, now,
    genre: state.genre, query: state.query, sort: state.sort, offsetSec: state.offsetSec,
    sources: state.sources
  }), now)
  attachHeaderEvents()
  const detachEvents = attachGalleryEvents(app, patch => {
    Object.assign(state, patch)
    updateGalleryGridInPlace()
  })
  const stopLoop = startGalleryCountdownLoop(app, {
    getNow: () => new Date(),
    getLang: () => state.lang,
    getTz: () => state.tz,
    onTick: updateHeaderClock,
    onTargetChange: () => {
      skipNextScrollReset = true
      mountGallery()
    }
  })
  lifecycle.setStopper(() => {
    detachEvents()
    stopLoop()
  })
}

function mountDetail(imdb_id) {
  mountSeq++
  lifecycle.stop()
  scrollToTopIfNavigating()
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) {
    app.innerHTML = renderPage(`<p class="no-results">${t('common.not_found', {}, state.lang)}</p>`)
    attachHeaderEvents()
    lifecycle.setStopper(startHeaderClockOnly({
      onTargetChange: () => {
        skipNextScrollReset = true
        mountCountdown(imdb_id)
      }
    }))
    return
  }
  const now = new Date()
  app.innerHTML = renderPage(renderDetail(movie, {
    now, tz: state.tz, lang: state.lang,
    offsetSec: state.offsetSec, audioCue: state.audioCue, movies: state.movies, sources: state.sources
  }), now)
  attachHeaderEvents()
  attachDetailEvents(app, {
    onOffsetChange: v => {
      state.offsetSec = v
      const snap = captureControlFocus()
      skipNextScrollReset = true
      mountDetail(imdb_id)
      restoreControlFocus(snap)
    },
    onAudioCueChange: enabled => {
      saveAudioCuePref(enabled)
      if (enabled) unlockAudio()
    },
    onStart: () => {
      if (state.audioCue) unlockAudio()
      router.navigate(`#/film/${imdb_id}/countdown`)
    }
  })
  const stopper = startDetailCountdownLoop(app, {
    getNow: () => new Date(),
    getLang: () => state.lang,
    getTz: () => state.tz,
    onTick: updateHeaderClock,
    onStatusChange: newStatus => {
      if (newStatus === 'too_late') {
        skipNextScrollReset = true
        mountDetail(imdb_id)
      }
    },
    onTargetChange: () => {
      skipNextScrollReset = true
      mountDetail(imdb_id)
    }
  })
  lifecycle.setStopper(stopper)
}

async function fetchCuesCached(movie) {
  if (srtCache.has(movie.imdb_id)) return srtCache.get(movie.imdb_id)
  let cues = []
  try {
    const res = await fetch(movie.srt)
    if (res.ok) cues = parseSRT(await res.text())
  } catch { /* srt optional */ }
  srtCache.set(movie.imdb_id, cues)
  return cues
}

async function mountCountdown(imdb_id) {
  const seq = ++mountSeq
  lifecycle.stop()
  scrollToTopIfNavigating()
  const movie = state.movies.find(m => m.imdb_id === imdb_id)
  if (!movie) {
    app.innerHTML = renderPage(`<p class="no-results">${t('common.not_found', {}, state.lang)}</p>`)
    attachHeaderEvents()
    lifecycle.setStopper(startHeaderClockOnly({
      onTargetChange: () => {
        skipNextScrollReset = true
        mountCountdown(imdb_id)
      }
    }))
    return
  }

  const cues = await fetchCuesCached(movie)
  // Bail if the user navigated away or triggered a newer mount while fetching SRT
  if (seq !== mountSeq) return

  const now = new Date()
  const nye = nextNYEMidnight(now, state.tz)
  const cueSec = parseHMS(movie.cue_timestamp)
  const pressPlayAt = computePressPlayAt(nye, cueSec, state.offsetSec)
  const runtimeSec = parseHMS(movie.runtime)
  const status = filmStatus(now, pressPlayAt, runtimeSec)

  if (status === 'too_late') {
    app.innerHTML = renderPage(`
      <div class="stage-nav">
        <a class="back" href="#/film/${movie.imdb_id}">${t('common.back_film', {}, state.lang)}</a>
      </div>
      <div class="countdown">
        <div class="countdown-stage">
          <div class="label">${movie.title}</div>
          <div class="in">${t('detail.too_late_tonight', {}, state.lang)}</div>
        </div>
      </div>
    `, now)
    attachHeaderEvents()
    lifecycle.setStopper(startHeaderClockOnly({
      onTargetChange: () => {
        skipNextScrollReset = true
        mountCountdown(imdb_id)
      }
    }))
    return
  }

  if (status === 'in_progress') {
    mountNowPlaying(movie, pressPlayAt, cues, runtimeSec)
    return
  }

  app.innerHTML = renderPage(renderCountdown(movie, {
    now, pressPlayAt, lang: state.lang, tz: state.tz,
    offsetSec: state.offsetSec, audioCue: state.audioCue
  }), now)
  attachHeaderEvents()
  attachCountdownEvents(app, {
    onOffsetChange: v => {
      state.offsetSec = v
      const snap = captureControlFocus()
      skipNextScrollReset = true
      mountCountdown(imdb_id).then(() => restoreControlFocus(snap))
    },
    onAudioCueChange: enabled => {
      saveAudioCuePref(enabled)
      if (enabled) unlockAudio()
    },
    onTestAudio: () => {
      const el = getAudioElement()
      if (el) {
        el.muted = false
        try { el.currentTime = 0 } catch { /* noop */ }
        el.play().catch(() => {})
      }
    }
  })

  const stopper = startCountdownLoop(
    app.querySelector('.countdown'),
    () => ({
      now: new Date(), pressPlayAt, movie,
      lang: state.lang, tz: state.tz, offsetSec: state.offsetSec, audioCue: state.audioCue
    }),
    () => {
      lifecycle.stop()
      skipNextScrollReset = true
      mountNowPlaying(movie, pressPlayAt, cues, runtimeSec)
    },
    {
      getAudioElement: () => (state.audioCue ? getAudioElement() : null),
      onTick: updateHeaderClock
    }
  )
  lifecycle.setStopper(stopper)
}

function mountNowPlaying(movie, pressPlayAt, cues, runtimeSec) {
  mountSeq++
  lifecycle.stop()
  scrollToTopIfNavigating()
  let driftMs = readSessionDrift(movie.imdb_id)
  const now = new Date()
  app.innerHTML = renderPage(renderNowPlaying(movie, {
    now, pressPlayAt, cues, drift_ms: driftMs, lang: state.lang, runtimeSec, sources: state.sources
  }), now)
  attachHeaderEvents()
  attachNowPlayingEvents(app, {
    onDriftDelta: deltaMs => {
      driftMs += deltaMs
      saveSessionDrift(movie.imdb_id, driftMs)
    },
    onDriftReset: () => {
      driftMs = 0
      saveSessionDrift(movie.imdb_id, 0)
    }
  })
  const initialNyeMs = nextNYEMidnight(now, state.tz).getTime()
  const stopper = startNowPlayingLoop(
    app.querySelector('.nowplaying'),
    () => ({
      now: new Date(), pressPlayAt, cues, drift_ms: driftMs,
      movie, lang: state.lang, runtimeSec
    }),
    () => { /* climax reached */ },
    {
      onTick: tickNow => {
        updateHeaderClock(tickNow)
        if (nextNYEMidnight(tickNow, state.tz).getTime() !== initialNyeMs) {
          skipNextScrollReset = true
          mountCountdown(movie.imdb_id)
        }
      }
    }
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
  state.tz = getTimezone(window.localStorage)
  const stored = readStorage('lang')
  const initialLang = stored || detectLanguage(navigator.language, state.tz)
  // Only persist when the user explicitly toggles language; keep auto-detection fresh otherwise
  setLanguage(initialLang, stored ? window.localStorage : null)
  state.lang = getLanguage(stored ? window.localStorage : null)
  syncDocumentMeta()
  state.audioCue = readAudioCuePref()

  restartFestiveWatcher()

  try {
    const [movies, sources] = await Promise.all([loadMovies(), loadSources()])
    state.movies = movies
    state.sources = sources
  } catch (e) {
    app.innerHTML = renderPage(`<p class="no-results">${t('common.load_error', { msg: e.message }, state.lang)}</p>`)
    attachHeaderEvents()
    lifecycle.setStopper(startHeaderClockOnly({
      onTargetChange: () => {
        skipNextScrollReset = true
        mountCountdown(imdb_id)
      }
    }))
    return
  }

  router.start()
}

boot()
