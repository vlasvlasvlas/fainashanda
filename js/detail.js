import { t } from './i18n/index.js'
import {
  DAY_CUTOFF_SEC,
  parseHMS, nextNYEMidnight, computePressPlayAt,
  filmStatus, formatLocalTime, formatLocalDate, formatHMS, formatDayHMS
} from './timezone.js'
import { safeHref, resolveWatchLinks } from './sources.js'

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const OFFSETS = [-2, -1, 0, 1, 2]

function normalizeTorrents(torrent) {
  if (!torrent) return []
  const list = Array.isArray(torrent) ? torrent : [torrent]
  const out = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const href = safeHref(item.magnet || item.url)
    if (!href) continue
    out.push({
      href,
      isMagnet: /^magnet:/i.test(href),
      label: item.label || item.source || ''
    })
  }
  return out
}

function ctaForStatus(status, lang) {
  const ctaLabel = {
    future: t('detail.start_countdown', {}, lang),
    in_progress: t('detail.join_in_progress', {}, lang),
    too_late: t('detail.too_late_tonight', {}, lang)
  }[status]
  const ctaState = { future: 'start', in_progress: 'join', too_late: 'disabled' }[status]
  return { ctaLabel, ctaState }
}

export function detailCountdownState(now, pressPlayAt, runtimeSec, lang, cueSec = null) {
  const diffMs = pressPlayAt.getTime() - now.getTime()
  if (diffMs <= 0) {
    const elapsedMs = -diffMs
    if (elapsedMs >= runtimeSec * 1000) {
      return {
        status: 'too_late',
        label: t('card.ended', {}, lang),
        text: t('card.too_late', {}, lang),
        sub: t('detail.too_late_tonight', {}, lang)
      }
    }
    const elapsed = Math.floor(elapsedMs / 1000)
    const pastMidnight = cueSec !== null && elapsed > cueSec
    return {
      status: 'in_progress',
      label: pastMidnight ? t('detail.past_midnight_label', {}, lang) : t('detail.seek_to', {}, lang),
      text: formatHMS(elapsed),
      sub: pastMidnight ? t('detail.past_midnight_hint', {}, lang) : t('detail.started_hint', {}, lang)
    }
  }
  const rem = Math.ceil(diffMs / 1000)
  return {
    status: 'future',
    label: t('detail.starts_in', {}, lang),
    text: rem >= DAY_CUTOFF_SEC ? t('countdown.days', formatDayHMS(rem), lang) : formatHMS(rem),
    sub: ''
  }
}

export function detailCountdownText(now, pressPlayAt, runtimeSec, lang) {
  return detailCountdownState(now, pressPlayAt, runtimeSec, lang).text
}

export function renderDetail(movie, state) {
  const { now, tz, lang, offsetSec = 0, audioCue = false, movies = [], sources = [] } = state
  const nye = nextNYEMidnight(now, tz)
  const cueSec = parseHMS(movie.cue_timestamp)
  const runtimeSec = parseHMS(movie.runtime)
  const pressPlayAt = computePressPlayAt(nye, cueSec, offsetSec)
  const status = filmStatus(now, pressPlayAt, runtimeSec)

  const { ctaLabel, ctaState } = ctaForStatus(status, lang)

  const offsetOptions = OFFSETS.map(o => {
    const label = o > 0 ? `+${o}s` : `${o}s`
    return `<option value="${o}"${o === offsetSec ? ' selected' : ''}>${label}</option>`
  }).join('')

  const cuePct = Math.max(2, Math.min(98, Math.round((cueSec / Math.max(1, runtimeSec)) * 100)))
  const cd = detailCountdownState(now, pressPlayAt, runtimeSec, lang, cueSec)

  let viableHtml = ''
  if (status === 'too_late' && Array.isArray(movies) && movies.length > 0) {
    const viable = movies
      .filter(m => m.imdb_id !== movie.imdb_id)
      .map(m => {
        const p = computePressPlayAt(nye, parseHMS(m.cue_timestamp), offsetSec)
        return { m, p, st: filmStatus(now, p, parseHMS(m.runtime)) }
      })
      .filter(x => x.st === 'future')
      .sort((a, b) => (nye.getTime() - a.p.getTime()) - (nye.getTime() - b.p.getTime()))
      .slice(0, 6)

    if (viable.length > 0) {
      const chips = viable.map(({ m, p }) => `
        <a class="viable-chip" href="#/film/${escapeHtml(m.imdb_id)}">
          <span>${escapeHtml(m.title)}</span>
          <span class="viable-time">${escapeHtml(formatLocalTime(p, tz, lang))}</span>
        </a>
      `).join('')
      viableHtml = `
        <div class="viable-block">
          <h3>${escapeHtml(t('detail.viable_heading', {}, lang))}</h3>
          <div class="viable-list">${chips}</div>
        </div>
      `
    }
  }

  const watchLinks = resolveWatchLinks(movie, sources, lang)
  const primaryWatch = watchLinks[0] || null
  const altWatches = watchLinks.slice(1)
  const primaryWatchHtml = primaryWatch
    ? `<a class="outlink outlink--full outlink--watch" href="${escapeHtml(primaryWatch.href)}"${primaryWatch.isMagnet ? '' : ' target="_blank" rel="noopener"'}>▶ ${escapeHtml(primaryWatch.label)}${primaryWatch.isMagnet ? '' : ' ↗'}</a>`
    : ''
  const altWatchesHtml = altWatches.length > 0
    ? `<div class="watch-alts${altWatches.length === 1 ? ' watch-alts--single' : ''}">${altWatches.map(w => `<a class="outlink" href="${escapeHtml(w.href)}"${w.isMagnet ? '' : ' target="_blank" rel="noopener"'}>${escapeHtml(w.label)}${w.isMagnet ? '' : ' ↗'}</a>`).join('')}</div>`
    : ''
  const watchBlockHtml = (primaryWatchHtml || altWatchesHtml)
    ? `<div class="watch-links">${primaryWatchHtml}${altWatchesHtml}</div>`
    : ''
  const imdbHref = safeHref(movie.imdb_url)
  const letterboxdHref = safeHref(movie.letterboxd_url)
  const ratingBadge = typeof movie.imdb_rating === 'number' ? ` · IMDb ${movie.imdb_rating.toFixed(1)}` : ''
  const showCut = movie.cut && movie.cut !== 'Standard'

  const torrents = normalizeTorrents(movie.torrent)
  const torrentLinksHtml = torrents.map(tor => {
    const base = tor.isMagnet ? t('detail.magnet', {}, lang) : t('detail.torrent', {}, lang)
    const text = tor.label ? `${base} · ${tor.label}` : base
    const extAttrs = tor.isMagnet ? '' : ' target="_blank" rel="noopener"'
    return `<a class="outlink outlink--full" href="${escapeHtml(tor.href)}"${extAttrs}>${escapeHtml(text)}${tor.isMagnet ? '' : ' ↗'}</a>`
  }).join('')

  return `
    <div class="detail-nav">
      <a class="back" href="#/">${escapeHtml(t('common.back_catalog', {}, lang))}</a>
    </div>
    <section class="detail">
      <div class="detail-media">
        <div class="poster" style="background-image:url('${escapeHtml(movie.poster)}')" role="img" aria-label="${escapeHtml(t('common.poster', { title: movie.title }, lang))}"></div>
        ${watchBlockHtml}
        <div class="outlinks">
          ${imdbHref ? `<a class="outlink" href="${escapeHtml(imdbHref)}" target="_blank" rel="noopener">${escapeHtml(t('detail.imdb', {}, lang))} ↗</a>` : ''}
          ${letterboxdHref ? `<a class="outlink" href="${escapeHtml(letterboxdHref)}" target="_blank" rel="noopener">${escapeHtml(t('detail.letterboxd', {}, lang))} ↗</a>` : ''}
          ${torrentLinksHtml}
        </div>
      </div>

      <div class="detail-body">
        <div class="detail-header">
          <div class="detail-kicker">${escapeHtml(t('genre.' + movie.genre, {}, lang))} · ${escapeHtml(movie.year)}${escapeHtml(ratingBadge)}</div>
          <h1>${escapeHtml(movie.title)}</h1>
          ${showCut ? `<div class="meta">${escapeHtml(movie.cut)}</div>` : ''}
        </div>

        <div class="sync-panel" data-status="${status}">
          <div class="sync-grid">
            <div class="sync-cell">
              <div class="sync-label">${escapeHtml(t('detail.press_play_at', {}, lang))}</div>
              <div class="sync-time">${escapeHtml(formatLocalTime(pressPlayAt, tz, lang))}</div>
              <div class="sync-sub">${escapeHtml(t('detail.target_midnight', { playDate: formatLocalDate(pressPlayAt, tz, lang), nyeDate: formatLocalDate(nye, tz, lang) }, lang))}</div>
            </div>
            <div class="sync-cell sync-cell--countdown">
              <div class="sync-label">
                <span class="live-dot${status === 'in_progress' ? ' live-dot--on' : ''}" aria-hidden="true"></span>
                <span id="detail-live-label">${escapeHtml(cd.label)}</span>
              </div>
              <div class="sync-countdown" id="detail-live-countdown" data-press-at="${pressPlayAt.toISOString()}" data-runtime="${escapeHtml(movie.runtime)}" data-cue="${escapeHtml(movie.cue_timestamp)}">${escapeHtml(cd.text)}</div>
              ${cd.sub ? `<div class="sync-sub" id="detail-live-sub">${escapeHtml(cd.sub)}</div>` : '<div class="sync-sub" id="detail-live-sub"></div>'}
            </div>
          </div>

          <div class="timeline" role="group" aria-label="${escapeHtml(t('detail.timeline_cue', {}, lang))}">
            <div class="timeline-track">
              <div class="timeline-fill" style="width:${cuePct}%"></div>
              <div class="timeline-pin" style="left:${cuePct}%"></div>
            </div>
            <div class="timeline-labels">
              <span>${escapeHtml(t('detail.timeline_start', {}, lang))}</span>
              <span class="timeline-cue-tag">${escapeHtml(t('detail.timeline_cue', {}, lang))} · ${escapeHtml(movie.cue_timestamp)}</span>
              <span>${escapeHtml(movie.runtime)}</span>
            </div>
          </div>

          <div class="detail-cta-row">
            <button class="cta" type="button" data-cta="${ctaState}" ${ctaState === 'disabled' ? 'disabled' : ''}>${escapeHtml(ctaLabel)}</button>
          </div>

          <div class="detail-controls">
            <label class="inline-control">
              <span>${escapeHtml(t('common.offset', {}, lang))}</span>
              <select class="select-ui select-ui--compact" id="offset-select">${offsetOptions}</select>
            </label>
            <label class="inline-control inline-control--toggle">
              <input type="checkbox" id="detail-audio-cue"${audioCue ? ' checked' : ''}>
              <span>${escapeHtml(t('detail.audio_cue', {}, lang))}</span>
            </label>
          </div>
          <p class="ad-free-note">${escapeHtml(t('detail.ad_free_note', {}, lang))}</p>
        </div>

        <div class="scene-block">
          <h3>${escapeHtml(t('detail.scene_header', {}, lang))}</h3>
          <blockquote class="climax-quote">“${escapeHtml(movie.climax_line)}”</blockquote>
          <p class="scene-desc">${escapeHtml(movie.scene_long?.[lang] || movie.scene_long?.en || '')}</p>
        </div>

        ${viableHtml}
      </div>
    </section>
  `
}

export function startDetailCountdownLoop(root, { getNow = () => new Date(), getLang = () => 'en', getTz, onTick, onStatusChange, onTargetChange, schedule, clear } = {}) {
  const customSchedule = typeof schedule === 'function'
  const sched = schedule || ((cb, ms) => setTimeout(cb, ms))
  const clr = clear || clearTimeout
  let stopped = false
  let timer = null
  let lastStatus = null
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
    const el = root.querySelector ? root.querySelector('#detail-live-countdown') : null
    if (el) {
      const pressIso = el.getAttribute('data-press-at')
      const runtime = el.getAttribute('data-runtime')
      const cue = el.getAttribute('data-cue')
      if (pressIso && runtime) {
        const cueSec = cue ? parseHMS(cue) : null
        const st = detailCountdownState(now, new Date(pressIso), parseHMS(runtime), lang, cueSec)
        el.textContent = st.text
        const labelEl = root.querySelector('#detail-live-label')
        if (labelEl) labelEl.textContent = st.label
        const subEl = root.querySelector('#detail-live-sub')
        if (subEl) subEl.textContent = st.sub
        const panelEl = root.querySelector('.sync-panel')
        if (panelEl) {
          panelEl.setAttribute('data-status', st.status)
          const dotEl = panelEl.querySelector('.live-dot')
          if (dotEl) dotEl.classList.toggle('live-dot--on', st.status === 'in_progress')
        }
        const cta = root.querySelector('.cta')
        if (cta) {
          const { ctaLabel, ctaState } = ctaForStatus(st.status, lang)
          cta.dataset.cta = ctaState
          cta.textContent = ctaLabel
          cta.disabled = ctaState === 'disabled'
        }
        if (lastStatus !== null && lastStatus !== st.status && typeof onStatusChange === 'function') {
          onStatusChange(st.status)
          if (stopped) return
        }
        lastStatus = st.status
      }
    }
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

export function attachDetailEvents(root, { onOffsetChange, onAudioCueChange, onStart }) {
  const sel = root.querySelector('#offset-select')
  if (sel) sel.addEventListener('change', e => onOffsetChange(Number(e.target.value)))
  const audioToggle = root.querySelector('#detail-audio-cue')
  if (audioToggle && typeof onAudioCueChange === 'function') {
    audioToggle.addEventListener('change', e => onAudioCueChange(Boolean(e.target.checked)))
  }
  const cta = root.querySelector('.cta')
  if (cta) {
    cta.addEventListener('click', () => {
      if (cta.dataset.cta !== 'disabled' && !cta.disabled) onStart()
    })
  }
}
