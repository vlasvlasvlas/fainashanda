import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isFestiveWindow, applyTheme } from '../js/theme.js'

function mockDoc() {
  const body = { attrs: {}, setAttribute(k, v) { this.attrs[k] = v }, getAttribute(k) { return this.attrs[k] || null }, removeAttribute(k) { delete this.attrs[k] } }
  return { body }
}

test('isFestiveWindow true on Dec 31 Buenos Aires', () => {
  // Dec 31 2026 18:00 UTC = 15:00 BA on Dec 31
  const now = new Date('2026-12-31T18:00:00Z')
  assert.equal(isFestiveWindow(now, 'America/Argentina/Buenos_Aires'), true)
})

test('isFestiveWindow true on Jan 1 Buenos Aires', () => {
  const now = new Date('2027-01-01T10:00:00Z') // 07:00 BA on Jan 1
  assert.equal(isFestiveWindow(now, 'America/Argentina/Buenos_Aires'), true)
})

test('isFestiveWindow false on Jan 2 Buenos Aires', () => {
  const now = new Date('2027-01-02T10:00:00Z')
  assert.equal(isFestiveWindow(now, 'America/Argentina/Buenos_Aires'), false)
})

test('isFestiveWindow false on June 15 Buenos Aires', () => {
  const now = new Date('2026-06-15T12:00:00Z')
  assert.equal(isFestiveWindow(now, 'America/Argentina/Buenos_Aires'), false)
})

test('isFestiveWindow true across DST (Auckland rolling into Jan 1)', () => {
  // Dec 31 2026 15:00 UTC = Jan 1 2027 04:00 NZDT
  const now = new Date('2026-12-31T15:00:00Z')
  assert.equal(isFestiveWindow(now, 'Pacific/Auckland'), true)
})

test('applyTheme true sets body[data-festive=true]', () => {
  const doc = mockDoc()
  applyTheme(true, doc)
  assert.equal(doc.body.getAttribute('data-festive'), 'true')
})

test('applyTheme false removes festive', () => {
  const doc = mockDoc()
  applyTheme(true, doc)
  applyTheme(false, doc)
  assert.equal(doc.body.getAttribute('data-festive'), 'false')
})

import { startFestiveWatcher } from '../js/theme.js'

test('startFestiveWatcher calls onToggle only when festive state changes', () => {
  // Start pre-festive, then flip across Dec 31 00:00 local.
  const clockVals = [
    new Date('2026-12-30T22:00:00Z'), // 19:00 BA Dec 30 → not festive
    new Date('2026-12-30T23:00:00Z'), // 20:00 BA Dec 30 → not festive
    new Date('2026-12-31T04:00:00Z'), // 01:00 BA Dec 31 → festive
    new Date('2026-12-31T06:00:00Z'), // 03:00 BA Dec 31 → festive (no re-call)
    new Date('2027-01-02T04:00:00Z')  // 01:00 BA Jan 2 → not festive
  ]
  let idx = 0
  const toggles = []
  let scheduled = null
  const sched = cb => { scheduled = cb; return 1 }
  const stop = startFestiveWatcher({
    tz: 'America/Argentina/Buenos_Aires',
    getNow: () => clockVals[Math.min(idx++, clockVals.length - 1)],
    schedule: sched,
    clear: () => {}
  }, festive => toggles.push(festive))
  // Fire the follow-up ticks, one per remaining clockVal.
  for (let i = 1; i < clockVals.length; i++) {
    const cb = scheduled
    scheduled = null
    if (cb) cb()
  }
  stop()
  // Initial state + 2 transitions = 3 calls: [false, true, false]
  assert.deepEqual(toggles, [false, true, false], JSON.stringify(toggles))
})
