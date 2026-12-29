export function createRouter(routes, { win = globalThis.window, onNotFound } = {}) {
  function resolve(hash) {
    const h = hash || '#/'
    for (const route of routes) {
      const m = h.match(route.pattern)
      if (m) {
        route.handler(m.slice(1))
        return
      }
    }
    if (onNotFound) onNotFound(h)
  }

  // Suppress the hashchange that `navigate` itself triggers, so the handler
  // runs exactly once per call.
  let suppressNextHashChange = false
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('hashchange', () => {
      if (suppressNextHashChange) { suppressNextHashChange = false; return }
      resolve(win.location.hash)
    })
  }

  return {
    start() { resolve(win && win.location ? win.location.hash : '#/') },
    navigate(hash) {
      const prev = win && win.location ? win.location.hash : null
      if (win && win.location && prev !== hash) {
        suppressNextHashChange = true
        win.location.hash = hash
      }
      resolve(hash)
    }
  }
}
