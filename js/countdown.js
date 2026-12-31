import { t } from './i18n/index.js'
import {
  DAY_CUTOFF_SEC,
  formatHMS, formatDayHMS, formatLocalTime, formatLocalDateTime, isSameLocalDate, parseHMS
} from './timezone.js'
import { findActive } from './srt.js'
import { resolveWatchLinks } from './sources.js'

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const OFFSETS = [-2, -1, 0, 1, 2]

function remainingSeconds(now, press) {
  return Math.max(0, Math.ceil((press.getTime() - now.getTime()) / 1000))
}

function phaseOf(now, press) {
  const rem = press.getTime() - now.getTime()
  if (rem <= 0) return 'go'
  if (rem <= 10000) return 'imminent'
  return 'wait'
}

function formatRemaining(rem, lang) {
  return rem >= DAY_CUTOFF_SEC
    ? t('countdown.days', formatDayHMS(rem), lang)
    : formatHMS(rem)
}

function formatPressDisplay(now, pressPlayAt, tz, lang) {
  return isSameLocalDate(now, pressPlayAt, tz)
    ? formatLocalTime(pressPlayAt, tz, lang)
    : formatLocalDateTime(pressPlayAt, tz, lang)
}

export function renderCountdown(movie, state) {
  const { now, pressPlayAt, lang, tz, offsetSec = 0, audioCue = false } = state
  const rem = remainingSeconds(now, pressPlayAt)
  const inLabel = formatRemaining(rem, lang)
  const phase = phaseOf(now, pressPlayAt)
  const pressDisplay = phase === 'go'
    ? t('countdown.press_play_now', {}, lang)
    : formatPressDisplay(now, pressPlayAt, tz, lang)

  const offsetOptions = OFFSETS.map(o => {
    const label = o > 0 ? `+${o}s` : `${o}s`
    return `<option value="${o}"${o === offsetSec ? ' selected' : ''}>${label}</option>`
  }).join('')

  return `
    <section class="countdown" data-phase="${phase}">
      <div class="stage-nav">
        <a class="back" href="#/film/${escapeHtml(movie.imdb_id)}">${escapeHtml(t('common.back_film', {}, lang))}</a>
      </div>

      <div class="countdown-stage">
        <div class="label">${escapeHtml(t('countdown.t_minus', {}, lang))}</div>
        <div class="in" data-cd-slot="remaining">${escapeHtml(t('countdown.in', { time: inLabel }, lang))}</div>

        <div class="press-line">
          <span class="press-line-label">${escapeHtml(t('countdown.press_play_at', {}, lang))}</span>
          <span class="press-time" data-cd-slot="press">${escapeHtml(pressDisplay)}</span>
        </div>

        <div class="film">
          <h1>${escapeHtml(movie.title)}</h1>
          <p class="film-sub">
            <span>${escapeHtml(t('countdown.scene_lands', {}, lang))}</span>
            <span class="film-climax">“${escapeHtml(movie.climax_line)}”</span>
          </p>
        </div>

        <div class="stage-controls">
          <label class="inline-control">
            <span>${escapeHtml(t('common.offset', {}, lang))}</span>
            <select class="select-ui select-ui--compact" id="cd-offset-select">${offsetOptions}</select>
          </label>
          <label class="inline-control inline-control--toggle">
            <input type="checkbox" id="cd-audio-cue"${audioCue ? ' checked' : ''}>
            <span>${escapeHtml(t('countdown.audio_cue', {}, lang))}</span>
          </label>
          <button class="btn-secondary btn-secondary--sm${audioCue ? '' : ' is-hidden'}" type="button" id="cd-test-audio">${escapeHtml(t('countdown.test_audio', {}, lang))}</button>
        </div>
      </div>
    </section>
  `
}

export function attachCountdownEvents(root, { onOffsetChange, onAudioCueChange, onTestAudio }) {
  const offsetSel = root.querySelector('#cd-offset-select')
  if (offsetSel && typeof onOffsetChange === 'function') {
    offsetSel.addEventListener('change', e => onOffsetChange(Number(e.target.value)))
  }
  const audioToggle = root.querySelector('#cd-audio-cue')
  const testBtn = root.querySelector('#cd-test-audio')
  if (audioToggle && typeof onAudioCueChange === 'function') {
    audioToggle.addEventListener('change', e => {
      const checked = Boolean(e.target.checked)
      if (testBtn) testBtn.classList.toggle('is-hidden', !checked)
      onAudioCueChange(checked)
    })
  }
  if (testBtn && typeof onTestAudio === 'function') {
    testBtn.addEventListener('click', () => onTestAudio())
  }
}

export function startCountdownLoop(root, getState, onReachPressPlay, { scheduler, audioElement, getAudioElement, onTick } = {}) {
  const customScheduler = typeof scheduler === 'function'
  let stopped = false
  let audioPlayed = false
  let lastKey = ''
  let tickTimer = null
  let goTimer = null

  function clearTimers() {
    if (tickTimer != null) { clearTimeout(tickTimer); tickTimer = null }
    if (goTimer != null) { clearTimeout(goTimer); goTimer = null }
  }

  function fireGo() {
    if (stopped || audioPlayed) return
    audioPlayed = true
    const el = typeof getAudioElement === 'function' ? getAudioElement() : audioElement
    if (el && typeof el.play === 'function') {
      try { el.currentTime = 0 } catch { /* noop */ }
      el.play().catch(() => {})
    }
    try { onReachPressPlay() } catch {}
  }

  function tick() {
    if (stopped) return
    const s = getState()
    const phase = phaseOf(s.now, s.pressPlayAt)
    const rem = remainingSeconds(s.now, s.pressPlayAt)
    const key = `${phase}|${rem}|${s.pressPlayAt.getTime()}|${s.lang}|${s.tz}`

    if (key !== lastKey) {
      lastKey = key
      if (root && root.setAttribute) root.setAttribute('data-phase', phase)
      const remSlot = root && typeof root.querySelector === 'function' ? root.querySelector('[data-cd-slot="remaining"]') : null
      const pressSlot = root && typeof root.querySelector === 'function' ? root.querySelector('[data-cd-slot="press"]') : null
      if (remSlot && pressSlot) {
        const inLabel = formatRemaining(rem, s.lang)
        remSlot.textContent = t('countdown.in', { time: inLabel }, s.lang)
        pressSlot.textContent = phase === 'go'
          ? t('countdown.press_play_now', {}, s.lang)
          : formatPressDisplay(s.now, s.pressPlayAt, s.tz, s.lang)
      } else if (root && 'innerHTML' in root) {
        const html = renderCountdown(s.movie, s).match(/<section[^>]*>([\s\S]*)<\/section>/)
        if (html) root.innerHTML = html[1]
      }
      if (typeof onTick === 'function') onTick(s.now)
    }

    if (phase === 'go') {
      fireGo()
      if (customScheduler) scheduler(tick)
      return
    }

    if (customScheduler) {
      scheduler(tick)
      return
    }

    // Background-tab safe: schedule next wall-clock second AND exact T-0 trigger (up to 1h out)
    const diffMs = s.pressPlayAt.getTime() - s.now.getTime()
    const nextSecMs = Math.max(50, Math.min(diffMs, 1000 - (s.now.getTime() % 1000) + 15))
    tickTimer = setTimeout(tick, nextSecMs)
    if (goTimer == null && diffMs > 0 && diffMs <= 3600 * 1000) {
      goTimer = setTimeout(() => { goTimer = null; tick() }, diffMs + 10)
    }
  }

  function handleVisibility() {
    if (typeof document !== 'undefined' && !document.hidden && !stopped) {
      clearTimers()
      tick()
    }
  }

  if (!customScheduler && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibility)
  }

  if (customScheduler) {
    scheduler(tick)
  } else {
    tick()
  }

  return () => {
    stopped = true
    clearTimers()
    if (!customScheduler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }
}

function renderStageContent(movie, cues, filmMs, cueSec, lang) {
  const atOrPastClimax = filmMs >= cueSec * 1000
  if (atOrPastClimax) {
    return `
      <div class="climax-wrap" aria-live="assertive">
        <div class="climax-kicker">${escapeHtml(t('nowplaying.climax_reached', {}, lang))}</div>
        <div class="climax climax--visible">${escapeHtml(movie.climax_line)}</div>
      </div>
    `
  }
  if (!cues || cues.length === 0) {
    return `<div class="karaoke"><div class="cue cue--empty">${escapeHtml(t('nowplaying.no_subs', {}, lang))}</div></div>`
  }
  const { prev, current, next } = findActive(cues, filmMs)
  const prevHtml = prev ? `<div class="cue cue--prev">${escapeHtml(prev.text)}</div>` : '<div class="cue cue--prev">&nbsp;</div>'
  const currHtml = current ? `<div class="cue cue--current">${escapeHtml(current.text)}</div>` : '<div class="cue cue--current">&nbsp;</div>'
  const nextHtml = next ? `<div class="cue cue--next">${escapeHtml(next.text)}</div>` : '<div class="cue cue--next">&nbsp;</div>'
  return `<div class="karaoke">${prevHtml}${currHtml}${nextHtml}</div>`
}

export function renderNowPlaying(movie, state) {
  const { now, pressPlayAt, cues, drift_ms = 0, lang, runtimeSec, syncOpen = false, sources = [] } = state
  const rawElapsedMs = now.getTime() - pressPlayAt.getTime()
  const maxMs = typeof runtimeSec === 'number' && runtimeSec > 0 ? runtimeSec * 1000 : Infinity
  const filmMs = Math.min(maxMs, Math.max(0, rawElapsedMs + drift_ms))
  const cueSec = parseHMS(movie.cue_timestamp)
  const sceneInSec = Math.max(0, cueSec - Math.floor(filmMs / 1000))
  const elapsedHMS = formatHMS(Math.floor(filmMs / 1000))
  const progressPct = Math.max(0, Math.min(100, (filmMs / Math.max(1, cueSec * 1000)) * 100))
  const driftSec = Math.round(drift_ms / 1000)
  const driftSign = driftSec > 0 ? `+${driftSec}` : String(driftSec)
  const showGoBanner = rawElapsedMs >= 0 && rawElapsedMs < 4000
  const watchLinks = resolveWatchLinks(movie, sources, lang)
  let watchHtml = ''
  if (watchLinks.length === 1) {
    const w = watchLinks[0]
    watchHtml = `<a class="watch-pill" href="${escapeHtml(w.href)}"${w.isMagnet ? '' : ' target="_blank" rel="noopener"'}>▶ ${escapeHtml(w.label)}${w.isMagnet ? '' : ' ↗'}</a>`
  } else if (watchLinks.length > 1) {
    const items = watchLinks.map(w =>
      `<a class="watch-menu-item" href="${escapeHtml(w.href)}"${w.isMagnet ? '' : ' target="_blank" rel="noopener"'}>${escapeHtml(w.label)}${w.isMagnet ? '' : ' ↗'}</a>`
    ).join('')
    watchHtml = `
      <details class="watch-menu">
        <summary class="watch-pill">▶ ${escapeHtml(t('detail.watch_film', {}, lang))} ▾</summary>
        <div class="watch-menu-list">${items}</div>
      </details>
    `
  }

  return `
    <section class="nowplaying">
      <div class="stage-nav">
        <a class="back" href="#/film/${escapeHtml(movie.imdb_id)}">${escapeHtml(t('common.back_film', {}, lang))}</a>
        <div class="stage-nav-right">
          ${watchHtml}
          <span class="np-live-badge"><span class="live-dot live-dot--on" aria-hidden="true"></span> ${escapeHtml(t('nowplaying.label', {}, lang))}</span>
        </div>
      </div>

      <div class="go-banner${showGoBanner ? ' go-banner--visible' : ''}" data-np-slot="go-banner" aria-live="assertive">
        ${escapeHtml(t('countdown.press_play_now', {}, lang))}
      </div>

      <div class="np-clock-bar">
        <div class="np-clock-main">
          <div class="np-clock-label">${escapeHtml(t('nowplaying.film_time', {}, lang))}</div>
          <div class="np-clock-row">
            <span class="np-clock-value" data-np-slot="elapsed">${escapeHtml(elapsedHMS)}</span>
            <span class="np-clock-cue">/ ${escapeHtml(movie.cue_timestamp)}</span>
            <button class="btn-secondary btn-secondary--sm" type="button" id="np-copy-time" data-copied-label="${escapeHtml(t('nowplaying.copied', {}, lang))}" data-copy-label="${escapeHtml(t('nowplaying.copy_time', {}, lang))}">${escapeHtml(t('nowplaying.copy_time', {}, lang))}</button>
          </div>
        </div>
        <div class="np-clock-meta">
          <h1 class="np-film">${escapeHtml(movie.title)}</h1>
          <div class="np-scene-counter" data-np-slot="scene-in">${escapeHtml(t('nowplaying.scene_in', { time: formatHMS(sceneInSec) }, lang))}</div>
        </div>
      </div>

      <div class="np-progress" aria-hidden="true">
        <div class="np-progress-fill" data-np-slot="progress" style="width:${progressPct.toFixed(2)}%"></div>
      </div>

      <div class="np-stage" data-np-slot="stage">
        ${renderStageContent(movie, cues, filmMs, cueSec, lang)}
      </div>

      <div class="np-footer">
        <button class="btn-secondary" type="button" id="out-of-sync" aria-expanded="${syncOpen ? 'true' : 'false'}" aria-controls="sync-drawer">${escapeHtml(t('nowplaying.out_of_sync', {}, lang))}</button>
        <div class="sync-drawer${syncOpen ? ' sync-drawer--open' : ''}" id="sync-drawer">
          <p class="sync-help">${escapeHtml(t('nowplaying.sync_help', {}, lang))}</p>
          <div class="sync-actions">
            <button class="btn-secondary btn-secondary--sm" type="button" data-drift="-5">-5s</button>
            <button class="btn-secondary btn-secondary--sm" type="button" data-drift="-1">-1s</button>
            <span class="sync-readout" data-np-slot="drift">${escapeHtml(t('nowplaying.sync_offset', { sec: driftSign }, lang))}</span>
            <button class="btn-secondary btn-secondary--sm" type="button" data-drift="1">+1s</button>
            <button class="btn-secondary btn-secondary--sm" type="button" data-drift="5">+5s</button>
            <button class="btn-secondary btn-secondary--sm" type="button" data-drift="reset">${escapeHtml(t('nowplaying.sync_reset', {}, lang))}</button>
          </div>
        </div>
      </div>
    </section>
  `
}

export function attachNowPlayingEvents(root, { onDriftDelta, onDriftReset }) {
  const copyBtn = root.querySelector('#np-copy-time')
  if (copyBtn) {
    let copyTimer = null
    copyBtn.addEventListener('click', () => {
      const slot = root.querySelector('[data-np-slot="elapsed"]')
      const val = slot ? slot.textContent.trim() : ''
      if (val && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(val).catch(() => {})
      }
      copyBtn.textContent = copyBtn.getAttribute('data-copied-label') || 'Copied'
      clearTimeout(copyTimer)
      copyTimer = setTimeout(() => {
        copyBtn.textContent = copyBtn.getAttribute('data-copy-label') || 'Copy'
      }, 1500)
    })
  }
  const toggle = root.querySelector('#out-of-sync')
  const drawer = root.querySelector('#sync-drawer')
  if (toggle && drawer) {
    toggle.addEventListener('click', () => {
      const open = drawer.classList.toggle('sync-drawer--open')
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false')
    })
  }
  root.querySelectorAll('[data-drift]').forEach(btn => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-drift')
      if (val === 'reset') {
        if (typeof onDriftReset === 'function') onDriftReset()
      } else if (typeof onDriftDelta === 'function') {
        onDriftDelta(Number(val) * 1000)
      }
    })
  })
}

export function startNowPlayingLoop(root, getState, onClimax, { scheduler, onTick } = {}) {
  const customScheduler = typeof scheduler === 'function'
  let stopped = false
  let climaxFired = false
  let lastSecKey = ''
  let lastStageKey = ''
  let lastClockSec = -1
  let timer = null

  function tick() {
    if (stopped) return
    const s = getState()
    const rawElapsedMs = s.now.getTime() - s.pressPlayAt.getTime()
    const maxMs = typeof s.runtimeSec === 'number' && s.runtimeSec > 0 ? s.runtimeSec * 1000 : Infinity
    const filmMs = Math.min(maxMs, Math.max(0, rawElapsedMs + (s.drift_ms || 0)))
    const cueSec = parseHMS(s.movie.cue_timestamp)
    const elapsedSec = Math.floor(filmMs / 1000)
    const sceneInSec = Math.max(0, cueSec - elapsedSec)
    const atOrPastClimax = filmMs >= cueSec * 1000
    const wallSec = Math.floor(s.now.getTime() / 1000)

    if (wallSec !== lastClockSec) {
      lastClockSec = wallSec
      if (typeof onTick === 'function') onTick(s.now)
      if (stopped) return
    }

    const elapsedSlot = root && typeof root.querySelector === 'function' ? root.querySelector('[data-np-slot="elapsed"]') : null
    if (elapsedSlot) {
      const showGo = rawElapsedMs >= 0 && rawElapsedMs < 4000
      const secKey = `${elapsedSec}|${s.drift_ms || 0}|${s.lang}|${showGo}`
      if (secKey !== lastSecKey) {
        lastSecKey = secKey
        elapsedSlot.textContent = formatHMS(elapsedSec)
        const sceneSlot = root.querySelector('[data-np-slot="scene-in"]')
        if (sceneSlot) sceneSlot.textContent = t('nowplaying.scene_in', { time: formatHMS(sceneInSec) }, s.lang)
        const progSlot = root.querySelector('[data-np-slot="progress"]')
        if (progSlot) {
          const pct = Math.max(0, Math.min(100, (filmMs / Math.max(1, cueSec * 1000)) * 100))
          progSlot.style.width = `${pct.toFixed(2)}%`
        }
        const driftSlot = root.querySelector('[data-np-slot="drift"]')
        if (driftSlot) {
          const dSec = Math.round((s.drift_ms || 0) / 1000)
          driftSlot.textContent = t('nowplaying.sync_offset', { sec: dSec > 0 ? `+${dSec}` : String(dSec) }, s.lang)
        }
        const goBanner = root.querySelector('[data-np-slot="go-banner"]')
        if (goBanner) goBanner.classList.toggle('go-banner--visible', showGo)
      }

      const active = findActive(s.cues || [], filmMs)
      const stageKey = atOrPastClimax
        ? `climax|${s.lang}`
        : `k|${active.prev?.start_ms ?? ''}|${active.current?.start_ms ?? ''}|${active.next?.start_ms ?? ''}|${(s.cues || []).length}`
      if (stageKey !== lastStageKey) {
        lastStageKey = stageKey
        const stageSlot = root.querySelector('[data-np-slot="stage"]')
        if (stageSlot) stageSlot.innerHTML = renderStageContent(s.movie, s.cues, filmMs, cueSec, s.lang)
      }
    } else if (root && 'innerHTML' in root) {
      const html = renderNowPlaying(s.movie, s).match(/<section[^>]*>([\s\S]*)<\/section>/)
      if (html) root.innerHTML = html[1]
    }

    if (!climaxFired && atOrPastClimax) {
      climaxFired = true
      try { onClimax() } catch {}
    }

    if (customScheduler) {
      scheduler(tick)
    } else {
      timer = setTimeout(tick, 120)
    }
  }

  function handleVisibility() {
    if (typeof document !== 'undefined' && !document.hidden && !stopped) {
      if (timer != null) clearTimeout(timer)
      tick()
    }
  }

  if (!customScheduler && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('visibilitychange', handleVisibility)
  }

  if (customScheduler) {
    scheduler(tick)
  } else {
    tick()
  }

  return () => {
    stopped = true
    if (timer != null) clearTimeout(timer)
    if (!customScheduler && typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }
}
