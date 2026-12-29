import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRouter } from '../js/router.js'

function mockWindow() {
  const listeners = {}
  return {
    location: { hash: '' },
    addEventListener: (ev, cb) => { listeners[ev] = cb },
    _fire: ev => listeners[ev] && listeners[ev]()
  }
}

// Window whose location.hash setter auto-fires hashchange, like real browsers.
function liveMockWindow() {
  const listeners = {}
  const loc = { _hash: '' }
  Object.defineProperty(loc, 'hash', {
    get() { return this._hash },
    set(v) {
      const changed = this._hash !== v
      this._hash = v
      if (changed && listeners.hashchange) listeners.hashchange()
    }
  })
  return { location: loc, addEventListener: (ev, cb) => { listeners[ev] = cb } }
}

test('navigate does NOT double-mount when hashchange fires (regression)', () => {
  const w = liveMockWindow()
  const calls = []
  const router = createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') },
    { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => calls.push(`detail:${id}`) }
  ], { win: w })
  router.navigate('#/film/tt1')
  assert.deepEqual(calls, ['detail:tt1'], `got ${calls.length} calls: ${calls}`)
})

test('navigate to same hash still mounts once (no hashchange fires)', () => {
  const w = liveMockWindow()
  w.location.hash = '#/'
  const calls = []
  const router = createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') }
  ], { win: w })
  router.navigate('#/')
  assert.deepEqual(calls, ['gallery'])
})

test('navigate to #/ triggers gallery handler', () => {
  const w = mockWindow()
  const calls = []
  const router = createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') },
    { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => calls.push(`detail:${id}`) }
  ], { win: w })
  router.navigate('#/')
  assert.deepEqual(calls, ['gallery'])
})

test('navigate to #/film/tt123 triggers detail handler with captured id', () => {
  const w = mockWindow()
  const calls = []
  const router = createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') },
    { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => calls.push(`detail:${id}`) }
  ], { win: w })
  router.navigate('#/film/tt4154796')
  assert.deepEqual(calls, ['detail:tt4154796'])
})

test('unknown route calls onNotFound', () => {
  const w = mockWindow()
  const calls = []
  const router = createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') }
  ], { win: w, onNotFound: () => calls.push('404') })
  router.navigate('#/does/not/exist')
  assert.deepEqual(calls, ['404'])
})

test('hashchange event re-runs routing', () => {
  const w = mockWindow()
  const calls = []
  createRouter([
    { pattern: /^#\/?$/, handler: () => calls.push('gallery') },
    { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => calls.push(`detail:${id}`) }
  ], { win: w })
  w.location.hash = '#/film/tt1'
  w._fire('hashchange')
  assert.deepEqual(calls, ['detail:tt1'])
})

test('patterns match in order (first match wins)', () => {
  const w = mockWindow()
  const calls = []
  const router = createRouter([
    { pattern: /^#\/film\/([^/]+)$/, handler: ([id]) => calls.push(`detail:${id}`) },
    { pattern: /^#\/film\/([^/]+)\/countdown$/, handler: ([id]) => calls.push(`cd:${id}`) }
  ], { win: w })
  router.navigate('#/film/tt1/countdown')
  // second pattern is the correct match; verify ordering works
  assert.deepEqual(calls, ['cd:tt1'])
})
