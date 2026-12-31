import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { validateMovie } from '../js/data.js'

const MOVIES_URL = new URL('../data/movies.json', import.meta.url)

async function loadMoviesJSON() {
  const text = await readFile(MOVIES_URL, 'utf8')
  return JSON.parse(text)
}

test('movies.json has all catalog entries', async () => {
  const data = await loadMoviesJSON()
  assert.equal(data.length, 25)
})

test('every movie passes schema validation', async () => {
  const data = await loadMoviesJSON()
  for (const m of data) {
    assert.deepEqual(validateMovie(m), [], `invalid: ${m.imdb_id}`)
  }
})

test('every movie has unique imdb_id', async () => {
  const data = await loadMoviesJSON()
  const ids = data.map(m => m.imdb_id)
  assert.equal(new Set(ids).size, ids.length)
})

test('validateMovie flags missing required fields', () => {
  const errors = validateMovie({ imdb_id: 'tt1' })
  assert.ok(errors.length > 0)
  assert.ok(errors.some(e => e.includes('title')))
})

test('validateMovie accepts torrent: null and torrent object', () => {
  const base = {
    imdb_id: 'tt1', title: 'X', year: 2020, genre: 'Drama', cut: 'Standard',
    runtime: '01:30:00', cue_timestamp: '01:29:00',
    scene_short: { en: 'a', es: 'a' }, scene_long: { en: 'b', es: 'b' },
    climax_line: 'c', poster: 'posters/tt1.jpg', srt: 'srt/tt1.srt',
    imdb_url: 'https://imdb.com/title/tt1/',
    letterboxd_url: 'https://letterboxd.com/film/x/'
  }
  assert.deepEqual(validateMovie({ ...base, torrent: null }), [])
  assert.deepEqual(
    validateMovie({ ...base, torrent: { magnet: 'magnet:?xt=...', source: 'YTS' } }),
    []
  )
})

test('validateMovie flags malformed cue_timestamp', () => {
  const base = {
    imdb_id: 'tt1', title: 'X', year: 2020, genre: 'Drama', cut: 'Standard',
    runtime: '01:30:00', cue_timestamp: 'bad',
    scene_short: { en: 'a', es: 'a' }, scene_long: { en: 'b', es: 'b' },
    climax_line: 'c', poster: 'posters/tt1.jpg', srt: 'srt/tt1.srt',
    imdb_url: 'https://imdb.com/title/tt1/',
    letterboxd_url: 'https://letterboxd.com/film/x/',
    torrent: null
  }
  const errors = validateMovie(base)
  assert.ok(errors.some(e => e.includes('cue_timestamp')))
})
