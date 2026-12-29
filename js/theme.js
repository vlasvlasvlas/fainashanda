function localDateParts(date, tz) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date)
  const o = {}
  for (const p of parts) if (p.type !== 'literal') o[p.type] = Number(p.value)
  return o
}

export function isFestiveWindow(now, tz) {
  const { month, day } = localDateParts(now, tz)
  // Dec 31 (any time) OR Jan 1 (any time)
  if (month === 12 && day === 31) return true
  if (month === 1 && day === 1) return true
  return false
}

export function applyTheme(festive, doc = globalThis.document) {
  if (!doc || !doc.body) return
  doc.body.setAttribute('data-festive', festive ? 'true' : 'false')
}

/**
 * Watches the festive-window boundary. Invokes onToggle(festive) at startup
 * and again each time the state flips. Returns a stop function.
 *
 * `schedule(cb, ms)` defaults to setTimeout; `clear(id)` to clearTimeout.
 */
export function startFestiveWatcher(
  { tz, getNow = () => new Date(), intervalMs = 60_000, schedule, clear } = {},
  onToggle
) {
  const sched = schedule || ((cb, ms) => setTimeout(cb, ms))
  const clr = clear || clearTimeout
  let stopped = false
  let last = null
  let timer = null

  function tick() {
    if (stopped) return
    const cur = isFestiveWindow(getNow(), tz)
    if (cur !== last) {
      last = cur
      try { onToggle(cur) } catch { /* noop */ }
    }
    timer = sched(tick, intervalMs)
  }

  tick()
  return function stop() {
    stopped = true
    if (timer != null) clr(timer)
  }
}

/**
 * Low-density confetti canvas. No-op when prefers-reduced-motion.
 * Returns a stop function.
 */
export function startConfetti(canvas, { win = globalThis.window } = {}) {
  if (!canvas || !win) return () => {}
  const reduced = win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced) return () => {}

  let stopped = false
  let particles = []
  const ctx = canvas.getContext && canvas.getContext('2d')
  if (!ctx) return () => {}

  function resize() {
    canvas.width = win.innerWidth
    canvas.height = win.innerHeight
  }
  resize()
  win.addEventListener('resize', resize)

  function spawn() {
    particles.push({
      x: Math.random() * canvas.width,
      y: -10,
      vx: (Math.random() - 0.5) * 0.4,
      vy: 0.5 + Math.random() * 0.8,
      size: 2 + Math.random() * 3,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.05,
      hue: 40 + Math.random() * 20 // warm gold
    })
  }

  const DENSITY = 60 // max particles on screen
  function step() {
    if (stopped) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (particles.length < DENSITY && Math.random() < 0.3) spawn()
    particles = particles.filter(p => p.y < canvas.height + 10)
    for (const p of particles) {
      p.x += p.vx
      p.y += p.vy
      p.rot += p.vr
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = `hsl(${p.hue}, 85%, 60%)`
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size)
      ctx.restore()
    }
    win.requestAnimationFrame(step)
  }
  win.requestAnimationFrame(step)

  return () => {
    stopped = true
    win.removeEventListener('resize', resize)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }
}
