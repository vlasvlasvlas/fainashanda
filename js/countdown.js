import { t } from './i18n/index.js'
import { formatHMS, formatLocalTime, parseHMS } from './timezone.js'
import { findActive } from './srt.js'

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function remainingSeconds(now, press) {
  return Math.max(0, Math.floor((press.getTime() - now.getTime()) / 1000))
}

function phaseOf(now, press) {
  const rem = press.getTime() - now.getTime()
  if (rem <= 0) return 'go'
  if (rem <= 10000) return 'imminent'
  return 'wait'
}

export function renderCountdown(movie, state) {
  const { now, pressPlayAt, lang, tz } = state
  const rem = remainingSeconds(now, pressPlayAt)
  const dayCutoff = 2 * 24 * 3600
  const inLabel = rem >= dayCutoff
    ? t('countdown.days', { d: Math.floor(rem / 86400), h: Math.floor((rem % 86400) / 3600), m: Math.floor((rem % 3600) / 60) }, lang)
    : formatHMS(rem)
  const phase = phaseOf(now, pressPlayAt)
  const pressDisplay = phase === 'go' ? t('countdown.press_play_now', {}, lang) : formatLocalTime(pressPlayAt, tz, lang)

  return `
    <section class="countdown" data-phase="${phase}">
      <div class="label">${t('countdown.press_play_at', {}, lang)}</div>
      <div class="press-time">${escapeHtml(pressDisplay)}</div>
      <div class="tz">${escapeHtml(tz)}</div>
      <div class="in">${t('countdown.in', { time: inLabel }, lang)}</div>
      <div class="film">${escapeHtml(movie.title)} · ${t('countdown.scene_lands', {}, lang)}</div>
    </section>
  `
}

export function startCountdownLoop(root, getState, onReachPressPlay, { scheduler, audioElement } = {}) {
  const sched = scheduler || (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : cb => setTimeout(cb, 16))
  let stopped = false
  let audioPlayed = false

  function tick() {
    if (stopped) return
    const s = getState()
    const phase = phaseOf(s.now, s.pressPlayAt)
    if (root && root.setAttribute) root.setAttribute('data-phase', phase)
    const html = renderCountdown(s.movie, s).match(/<section[^>]*>([\s\S]*)<\/section>/)
    if (html && root && 'innerHTML' in root) root.innerHTML = html[1]
    if (phase === 'go' && !audioPlayed) {
      audioPlayed = true
      if (audioElement && typeof audioElement.play === 'function') audioElement.play().catch(() => {})
      try { onReachPressPlay() } catch {}
    }
    sched(tick)
  }

  sched(tick)
  return () => { stopped = true }
}

export function renderNowPlaying(movie, state) {
  const { now, pressPlayAt, cues, drift_ms = 0, lang, runtimeSec } = state
  const filmMs = Math.max(0, now.getTime() - pressPlayAt.getTime() - drift_ms)
  const cueSec = parseHMS(movie.cue_timestamp)
  const atOrPastClimax = filmMs >= cueSec * 1000

  const { prev, current, next } = findActive(cues || [], filmMs)
  const prevHtml = prev ? `<div class="cue cue--prev">${escapeHtml(prev.text)}</div>` : '<div class="cue cue--prev">&nbsp;</div>'
  const currHtml = current ? `<div class="cue cue--current">${escapeHtml(current.text)}</div>` : '<div class="cue cue--current">&nbsp;</div>'
  const nextHtml = next ? `<div class="cue cue--next">${escapeHtml(next.text)}</div>` : '<div class="cue cue--next">&nbsp;</div>'

  const sceneInSec = Math.max(0, cueSec - Math.floor(filmMs / 1000))
  const elapsedHMS = formatHMS(Math.floor(filmMs / 1000))

  const climaxClass = atOrPastClimax ? 'climax climax--visible' : 'climax'

  return `
    <section class="nowplaying">
      <div class="np-header">
        <span class="label">● ${t('nowplaying.label', {}, lang)}</span>
        <span class="np-film">${escapeHtml(movie.title)}</span>
        <span class="elapsed">${escapeHtml(elapsedHMS)} / ${escapeHtml(movie.runtime)}</span>
        <span>${t('nowplaying.scene_in', { time: formatHMS(sceneInSec) }, lang)}</span>
      </div>
      ${atOrPastClimax
        ? `<div class="${climaxClass}">${escapeHtml(movie.climax_line)}</div>`
        : `<div class="karaoke">${prevHtml}${currHtml}${nextHtml}</div>`}
      <div class="np-footer">
        <button class="outlink" id="out-of-sync">${t('nowplaying.out_of_sync', {}, lang)}</button>
      </div>
    </section>
  `
}

export function startNowPlayingLoop(root, getState, onClimax, { scheduler } = {}) {
  const sched = scheduler || (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : cb => setTimeout(cb, 100))
  let stopped = false
  let climaxFired = false

  function tick() {
    if (stopped) return
    const s = getState()
    if (root && 'innerHTML' in root) {
      const html = renderNowPlaying(s.movie, s).match(/<section[^>]*>([\s\S]*)<\/section>/)
      if (html) root.innerHTML = html[1]
    }
    const filmMs = s.now.getTime() - s.pressPlayAt.getTime() - (s.drift_ms || 0)
    const cueSec = parseHMS(s.movie.cue_timestamp)
    if (!climaxFired && filmMs >= cueSec * 1000) {
      climaxFired = true
      try { onClimax() } catch {}
    }
    sched(tick)
  }

  sched(tick)
  return () => { stopped = true }
}
