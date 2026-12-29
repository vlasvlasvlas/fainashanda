import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLifecycle } from '../js/lifecycle.js'

test('setStopper + stop() calls the stopper once and clears it', () => {
  const lc = createLifecycle()
  let stops = 0
  lc.setStopper(() => stops++)
  lc.stop()
  assert.equal(stops, 1)
  lc.stop() // no-op after clear
  assert.equal(stops, 1)
})

test('setStopper over an existing stopper calls the previous one first', () => {
  const lc = createLifecycle()
  const calls = []
  lc.setStopper(() => calls.push('first'))
  lc.setStopper(() => calls.push('second'))
  assert.deepEqual(calls, ['first'])
  lc.stop()
  assert.deepEqual(calls, ['first', 'second'])
})

test('mount(fn) stops the previous loop before running fn', () => {
  const lc = createLifecycle()
  const calls = []
  lc.setStopper(() => calls.push('stop'))
  lc.mount(() => calls.push('mount'))
  assert.deepEqual(calls, ['stop', 'mount'])
})
