#!/usr/bin/env node
// Generates editorial SVG placeholder posters for all 22 films + audio cue WAV.
// Run: node scripts/gen-placeholders.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const GENRE_PALETTES = {
  'Sci-Fi / Action': { bg1: '#0f172a', bg2: '#07090f', glow: '#38bdf8', accent: '#e2b857' },
  'Fantasy':         { bg1: '#14231d', bg2: '#070b09', glow: '#34d399', accent: '#e5be63' },
  'Rom-Com':         { bg1: '#2a121b', bg2: '#0b0709', glow: '#fb7185', accent: '#f2c777' },
  'Drama':           { bg1: '#221a12', bg2: '#090807', glow: '#d4a94b', accent: '#f0c96d' },
  'Animation':       { bg1: '#152033', bg2: '#090a10', glow: '#f59e0b', accent: '#fbbf24' },
  '80s Classic':     { bg1: '#221433', bg2: '#08070f', glow: '#c084fc', accent: '#f4c552' },
  'Sports':          { bg1: '#281711', bg2: '#0a0706', glow: '#fb923c', accent: '#e8bc5c' },
  'Cult Classic':    { bg1: '#271117', bg2: '#090708', glow: '#f43f5e', accent: '#e2b857' },
  'Horror':          { bg1: '#240d0f', bg2: '#070506', glow: '#ef4444', accent: '#d9a452' },
  'Musical':         { bg1: '#1a1638', bg2: '#080714', glow: '#818cf8', accent: '#f5cb69' }
}

function hashId(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h
}

function posterSVG(movie) {
  // 400x600 (2:3) editorial cinema poster placeholder.
  // Title & graphic live cleanly in upper 62% so the live T-0 HUD in the bottom third stays crisp.
  const pal = GENRE_PALETTES[movie.genre] || GENRE_PALETTES['Drama']
  const seed = hashId(movie.imdb_id)
  const cx = 140 + (seed % 120)
  const cy = 175 + ((seed >> 4) % 90)
  const ringR = 95 + (seed % 45)

  const lines = wordWrap(movie.title.toUpperCase(), 15)
  const fontSize = lines.some(l => l.length > 13) ? 30 : 34
  const lineH = fontSize + 8
  const startY = 230 - ((lines.length - 1) * lineH) / 2
  const titleTspans = lines.map((l, i) =>
    `<tspan x="200" y="${Math.round(startY + i * lineH)}">${esc(l)}</tspan>`
  ).join('')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="${pal.bg1}"/>
      <stop offset="100%" stop-color="${pal.bg2}"/>
    </linearGradient>
    <radialGradient id="orb" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${pal.glow}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${pal.glow}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="400" height="600" fill="url(#bg)"/>
  <circle cx="${cx}" cy="${cy}" r="210" fill="url(#orb)"/>
  <circle cx="200" cy="230" r="${ringR}" fill="none" stroke="${pal.accent}" stroke-width="0.75" opacity="0.22"/>
  <circle cx="200" cy="230" r="${ringR + 28}" fill="none" stroke="#ffffff" stroke-width="0.5" opacity="0.1"/>
  <line x1="56" y1="120" x2="344" y2="120" stroke="${pal.accent}" stroke-width="0.75" opacity="0.28"/>
  <line x1="150" y1="365" x2="250" y2="365" stroke="${pal.accent}" stroke-width="1" opacity="0.4"/>
  <text x="200" y="102" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="#ffffff" fill-opacity="0.52" text-anchor="middle" letter-spacing="4">${esc(movie.genre.toUpperCase())}</text>
  <text font-family="Palatino, Georgia, serif" font-weight="700" font-size="${fontSize}" fill="#f4f1ea" text-anchor="middle" letter-spacing="1.5">${titleTspans}</text>
  <text x="200" y="395" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="${pal.accent}" fill-opacity="0.78" text-anchor="middle" letter-spacing="3">CUE ${esc(movie.cue_timestamp)}</text>
</svg>`
}

function wordWrap(str, maxChars) {
  const words = str.split(/\s+/)
  const lines = []
  let line = ''
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line) {
      lines.push(line.trim())
      line = w
    } else {
      line = (line + ' ' + w).trim()
    }
  }
  if (line) lines.push(line.trim())
  return lines.slice(0, 4)
}

// Minimal 1s 44.1kHz mono WAV with an 880Hz sine chime, exponential decay.
function makeCueWav() {
  const sampleRate = 44100
  const seconds = 1.0
  const samples = Math.floor(sampleRate * seconds)
  const dataSize = samples * 2
  const buf = Buffer.alloc(44 + dataSize)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataSize, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(dataSize, 40)
  const freq = 880
  for (let i = 0; i < samples; i++) {
    const t = i / sampleRate
    const envelope = Math.exp(-3 * t)
    const sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.6
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2)
  }
  return buf
}

const moviesPath = join(root, 'data', 'movies.json')
const movies = JSON.parse(await readFile(moviesPath, 'utf8'))

await mkdir(join(root, 'posters'), { recursive: true })
await mkdir(join(root, 'srt'), { recursive: true })
await mkdir(join(root, 'assets'), { recursive: true })

// Posters: editorial SVG placeholders; preserve .jpg if already fetched from TMDB
for (const m of movies) {
  if (m.poster && m.poster.endsWith('.jpg')) continue
  const svgPath = join(root, 'posters', `${m.imdb_id}.svg`)
  await writeFile(svgPath, posterSVG(m))
}

await writeFile(join(root, 'assets', 'cue.wav'), makeCueWav())

console.log('Generated 22 editorial placeholder posters (.svg) and cue.wav.')
