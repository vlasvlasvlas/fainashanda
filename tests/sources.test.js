import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolveWatchLinks, validateSource } from '../js/sources.js'

const MOVIE = {
  imdb_id: 'tt0167261',
  title: 'The Lord of the Rings: The Two Towers',
  year: 2002
}

test('data/sources.json is a valid array of sources', async () => {
  const raw = await readFile(new URL('../data/sources.json', import.meta.url), 'utf8')
  const sources = JSON.parse(raw)
  assert.ok(Array.isArray(sources) && sources.length >= 1)
  for (const s of sources) {
    assert.deepEqual(validateSource(s), [], `invalid source: ${s?.id}`)
  }
})

test('resolveWatchLinks interpolates imdb_id, title, and year across multiple sources', () => {
  const sources = [
    { id: 's1', label: { en: 'Option 1', es: 'Opción 1' }, url_template: 'https://example.com/movie/{imdb_id}' },
    { id: 's2', label: 'Search', url_template: 'https://example.org/search?q={title}&y={year}' },
    { id: 's3', label: 'Disabled', enabled: false, url_template: 'https://disabled.example/{imdb_id}' },
    { id: 's4', label: 'Unsafe', url_template: 'javascript:alert(1)' }
  ]
  const links = resolveWatchLinks(MOVIE, sources, 'es')
  assert.equal(links.length, 2)
  assert.equal(links[0].label, 'Opción 1')
  assert.equal(links[0].href, 'https://example.com/movie/tt0167261')
  assert.equal(links[1].href, 'https://example.org/search?q=The%20Lord%20of%20the%20Rings%3A%20The%20Two%20Towers&y=2002')
})

test('resolveWatchLinks prepends per-movie watch_url override ahead of sources', () => {
  const sources = [{ id: 's1', label: 'Default', url_template: 'https://example.com/{imdb_id}' }]
  const links = resolveWatchLinks({ ...MOVIE, watch_url: 'https://custom.example/watch' }, sources, 'en')
  assert.equal(links.length, 2)
  assert.equal(links[0].href, 'https://custom.example/watch')
  assert.equal(links[1].href, 'https://example.com/tt0167261')
})
