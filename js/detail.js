import { t } from './i18n/index.js'
import { parseHMS, nextNYEMidnight, computePressPlayAt, filmStatus, formatLocalTime } from './timezone.js'

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const OFFSETS = [-2, -1, 0, 1, 2]

export function renderDetail(movie, state) {
  const { now, tz, lang, offsetSec = 0 } = state
  const nye = nextNYEMidnight(now, tz)
  const cueSec = parseHMS(movie.cue_timestamp)
  const runtimeSec = parseHMS(movie.runtime)
  const pressPlayAt = computePressPlayAt(nye, cueSec, offsetSec)
  const status = filmStatus(now, pressPlayAt, runtimeSec)

  const ctaLabel = {
    future: t('detail.start_countdown', {}, lang),
    in_progress: t('detail.join_in_progress', {}, lang),
    too_late: t('detail.too_late_tonight', {}, lang)
  }[status]
  const ctaState = { future: 'start', in_progress: 'join', too_late: 'disabled' }[status]

  const offsetOptions = OFFSETS.map(o =>
    `<option value="${o}"${o === offsetSec ? ' selected' : ''}>${o >= 0 ? '+' : ''}${o}s</option>`
  ).join('')

  return `
    <section class="detail">
      <div class="poster" style="background-image:url('${escapeHtml(movie.poster)}')" aria-label="${escapeHtml(movie.title)} poster"></div>
      <div class="info">
        <a class="back" href="#/">${t('common.back', {}, lang)}</a>
        <h1>${escapeHtml(movie.title)}</h1>
        <div class="meta">${escapeHtml(movie.year)} · ${escapeHtml(t('genre.' + movie.genre, {}, lang))} · ${escapeHtml(movie.cut)}</div>
        <div class="scene-block">
          <h3>${t('detail.scene_header', {}, lang)}</h3>
          <p>${escapeHtml(movie.cue_timestamp)} — ${escapeHtml(movie.scene_long?.[lang] || movie.scene_long?.en || '')}</p>
        </div>
        <div class="press-at">
          <div>${t('detail.press_play_at', {}, lang)}</div>
          <div class="time">${escapeHtml(formatLocalTime(pressPlayAt, tz, lang))}</div>
          <div class="tz">${escapeHtml(tz)}</div>
        </div>
        <div class="controls">
          <label>${t('common.offset', {}, lang)}: <select id="offset-select">${offsetOptions}</select></label>
        </div>
        <button class="cta" data-cta="${ctaState}" ${ctaState === 'disabled' ? 'disabled' : ''}>${escapeHtml(ctaLabel)}</button>
        <div class="outlinks">
          <a class="outlink" href="${escapeHtml(movie.imdb_url)}" target="_blank" rel="noopener">${t('detail.imdb', {}, lang)} ↗</a>
          <a class="outlink" href="${escapeHtml(movie.letterboxd_url)}" target="_blank" rel="noopener">${t('detail.letterboxd', {}, lang)} ↗</a>
        </div>
      </div>
    </section>
  `
}

export function attachDetailEvents(root, { onOffsetChange, onStart }) {
  const sel = root.querySelector('#offset-select')
  if (sel) sel.addEventListener('change', e => onOffsetChange(Number(e.target.value)))
  const cta = root.querySelector('.cta')
  if (cta && cta.dataset.cta !== 'disabled') {
    cta.addEventListener('click', () => onStart())
  }
}
