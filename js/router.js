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

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('hashchange', () => resolve(win.location.hash))
  }

  return {
    start() { resolve(win && win.location ? win.location.hash : '#/') },
    navigate(hash) {
      if (win && win.location) win.location.hash = hash
      resolve(hash)
    }
  }
}
