import { test } from 'node:test'
import assert from 'node:assert/strict'
import { detectLanguage, getLanguage, setLanguage, t } from '../js/i18n/index.js'

function mockStorage() {
  const store = new Map()
  return {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  }
}

test('detectLanguage plain "es" returns es', () => {
  assert.equal(detectLanguage('es'), 'es')
})

test('detectLanguage regional es-AR returns es', () => {
  assert.equal(detectLanguage('es-AR'), 'es')
})

test('detectLanguage es-MX returns es', () => {
  assert.equal(detectLanguage('es-MX'), 'es')
})

test('detectLanguage pt-BR falls back to en', () => {
  assert.equal(detectLanguage('pt-BR'), 'en')
})

test('detectLanguage empty string returns en', () => {
  assert.equal(detectLanguage(''), 'en')
})

test('detectLanguage undefined returns en', () => {
  assert.equal(detectLanguage(undefined), 'en')
})

test('setLanguage + getLanguage round-trip via storage', () => {
  const s = mockStorage()
  setLanguage('es', s)
  assert.equal(getLanguage(s), 'es')
  setLanguage('en', s)
  assert.equal(getLanguage(s), 'en')
})

test('t returns Spanish when lang is es', () => {
  const v = t('gallery.title', {}, 'es')
  assert.ok(typeof v === 'string' && v.length > 0)
  assert.notEqual(v, 'gallery.title')
})

test('t returns English when lang is en', () => {
  const v = t('gallery.title', {}, 'en')
  assert.ok(typeof v === 'string' && v.length > 0)
  assert.notEqual(v, 'gallery.title')
})

test('t interpolates {name}', () => {
  const out = t('countdown.in', { time: '02:14:03' }, 'en')
  assert.ok(out.includes('02:14:03'), `got: ${out}`)
})

test('t unknown key returns the key itself', () => {
  assert.equal(t('this.key.does.not.exist', {}, 'en'), 'this.key.does.not.exist')
})

test('brand.name switches between Final Countdown (en) and Faina Shanda (es)', () => {
  assert.equal(t('brand.name', {}, 'en'), 'The Final Countdown')
  assert.equal(t('brand.name', {}, 'es'), 'The Faina Shanda')
})

test('detectLanguage selects es for LATAM and Spain timezones even with English browser', () => {
  assert.equal(detectLanguage('en-US', 'America/Argentina/Buenos_Aires'), 'es')
  assert.equal(detectLanguage('en-US', 'America/Mexico_City'), 'es')
  assert.equal(detectLanguage('en-US', 'America/Bogota'), 'es')
  assert.equal(detectLanguage('en-US', 'Europe/Madrid'), 'es')
})

test('detectLanguage keeps en for non-Spanish timezones (US, Brazil, UK)', () => {
  assert.equal(detectLanguage('en-US', 'America/New_York'), 'en')
  assert.equal(detectLanguage('pt-BR', 'America/Sao_Paulo'), 'en')
  assert.equal(detectLanguage('en-GB', 'Europe/London'), 'en')
})
