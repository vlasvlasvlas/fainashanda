// Tracks a single "current stop function" and makes sure any mount
// transition tears down the previous loop before starting the next.
export function createLifecycle() {
  let currentStop = null

  function stop() {
    if (currentStop) {
      try { currentStop() } catch { /* noop */ }
      currentStop = null
    }
  }

  function setStopper(fn) {
    stop()
    currentStop = typeof fn === 'function' ? fn : null
  }

  function mount(fn) {
    stop()
    return fn()
  }

  return { stop, setStopper, mount }
}
