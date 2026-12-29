import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSRT, findActive } from '../js/srt.js'

const SAMPLE = `1
00:00:01,000 --> 00:00:03,000
Hello world.

2
00:00:04,000 --> 00:00:06,000
<i>Second line</i>

3
00:00:07,000 --> 00:00:09,000
Three & four
`

test('parses 3 well-formed cues', () => {
  const cues = parseSRT(SAMPLE)
  assert.equal(cues.length, 3)
  assert.equal(cues[0].start_ms, 1000)
  assert.equal(cues[0].end_ms, 3000)
  assert.equal(cues[0].text, 'Hello world.')
})

test('strips HTML tags', () => {
  const cues = parseSRT(SAMPLE)
  assert.equal(cues[1].text, 'Second line')
})

test('decodes HTML entities', () => {
  const cues = parseSRT(SAMPLE)
  assert.equal(cues[2].text, 'Three & four')
})

test('CRLF parses identically to LF', () => {
  const crlf = SAMPLE.replace(/\n/g, '\r\n')
  const a = parseSRT(SAMPLE)
  const b = parseSRT(crlf)
  assert.deepEqual(a, b)
})

test('malformed cues are skipped, valid ones kept', () => {
  const malformed = `1
not-a-timestamp
This cue is broken.

2
00:00:04,000 --> 00:00:06,000
This cue is fine.

3
00:00:07,500 --> 00:00:09,500
<b>Also fine</b>
`
  const cues = parseSRT(malformed)
  assert.equal(cues.length, 2)
  assert.equal(cues[0].text, 'This cue is fine.')
  assert.equal(cues[1].text, 'Also fine')
})

test('findActive before all cues', () => {
  const cues = parseSRT(SAMPLE)
  const r = findActive(cues, 0)
  assert.equal(r.current, undefined)
  assert.equal(r.next, cues[0])
})

test('findActive within a cue', () => {
  const cues = parseSRT(SAMPLE)
  const r = findActive(cues, 2000)
  assert.equal(r.current, cues[0])
  assert.equal(r.next, cues[1])
})

test('findActive between cues', () => {
  const cues = parseSRT(SAMPLE)
  const r = findActive(cues, 3500) // gap between cue 0 and cue 1
  assert.equal(r.current, undefined)
  assert.equal(r.prev, cues[0])
  assert.equal(r.next, cues[1])
})

test('findActive after all cues', () => {
  const cues = parseSRT(SAMPLE)
  const r = findActive(cues, 60000)
  assert.equal(r.current, undefined)
  assert.equal(r.prev, cues[2])
  assert.equal(r.next, undefined)
})

test('parses millisecond precision correctly', () => {
  const srt = `1
02:30:55,000 --> 02:30:58,500
Climax line.
`
  const cues = parseSRT(srt)
  assert.equal(cues[0].start_ms, (2 * 3600 + 30 * 60 + 55) * 1000)
  assert.equal(cues[0].end_ms, (2 * 3600 + 30 * 60 + 58) * 1000 + 500)
})
