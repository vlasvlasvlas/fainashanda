#!/usr/bin/env node
// Generates SVG placeholder posters for all 22 films + a minimal audio cue WAV.
// Run: node scripts/gen-placeholders.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function posterSVG(movie) {
  // 400x600 (2:3). Gold frame, bold title in serif.
  const lines = wordWrap(movie.title.toUpperCase(), 14)
  const y0 = 300 - ((lines.length - 1) * 20)
  const titleTspans = lines.map((l, i) =>
    `<tspan x="200" y="${y0 + i * 40}">${esc(l)}</tspan>`
  ).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#171410"/>
      <stop offset="100%" stop-color="#050404"/>
    </linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <rect x="12" y="12" width="376" height="576" fill="none" stroke="#d4a94b" stroke-width="2" opacity="0.6"/>
  <rect x="24" y="24" width="352" height="552" fill="none" stroke="#d4a94b" stroke-width="0.5" opacity="0.4"/>
  <text x="200" y="80" font-family="Georgia, serif" font-size="14" fill="#a39b8b" text-anchor="middle" letter-spacing="4">${esc(String(movie.year))}</text>
  <text font-family="Georgia, serif" font-weight="700" font-size="34" fill="#d4a94b" text-anchor="middle" letter-spacing="2">${titleTspans}</text>
  <text x="200" y="520" font-family="Georgia, serif" font-size="12" fill="#a39b8b" text-anchor="middle" letter-spacing="3">${esc(movie.genre.toUpperCase())}</text>
  <text x="200" y="560" font-family="Georgia, serif" font-size="10" fill="#6b6555" text-anchor="middle" letter-spacing="4">${esc(movie.cue_timestamp)}</text>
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

// Minimal 1s 44.1kHz mono WAV with a 800Hz sine, exponential decay.
function makeCueWav() {
  const sampleRate = 44100
  const seconds = 1.0
  const samples = Math.floor(sampleRate * seconds)
  const dataSize = samples * 2
  const buf = Buffer.alloc(44 + dataSize)
  // RIFF header
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataSize, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)           // PCM
  buf.writeUInt16LE(1, 22)           // 1 channel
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
await mkdir(join(root, 'assets', 'fonts'), { recursive: true })

// Posters: SVG placeholders; also update movies.json to .svg
let updated = false
for (const m of movies) {
  const svgPath = join(root, 'posters', `${m.imdb_id}.svg`)
  await writeFile(svgPath, posterSVG(m))
  const newPoster = `posters/${m.imdb_id}.svg`
  if (m.poster !== newPoster) { m.poster = newPoster; updated = true }
}

// Minimal demo SRT: the ~60s before cue_timestamp, with brief placeholder cues ending with climax line.
function demoSRT(m) {
  const toHMS = totalSec => {
    const h = Math.floor(totalSec / 3600)
    const mm = Math.floor((totalSec % 3600) / 60)
    const ss = Math.floor(totalSec % 60)
    const ms = Math.floor((totalSec - Math.floor(totalSec)) * 1000)
    const pad = (n, w = 2) => String(n).padStart(w, '0')
    return `${pad(h)}:${pad(mm)}:${pad(ss)},${pad(ms, 3)}`
  }
  const cueSec = m.cue_timestamp.split(':').reduce((a, v, i) => a + Number(v) * [3600, 60, 1][i], 0)
  const cues = [
    { d: 60, t: '(scene builds…)' },
    { d: 40, t: '(music swells…)' },
    { d: 15, t: '(a beat)' },
    { d: 0, t: m.climax_line }
  ]
  let idx = 1
  const parts = []
  for (const c of cues) {
    const start = Math.max(0, cueSec - c.d)
    const end = c.d === 0 ? cueSec + 3 : cueSec - Math.max(0, c.d - 4)
    parts.push(`${idx}\n${toHMS(start)} --> ${toHMS(end)}\n${c.t}\n`)
    idx++
  }
  return parts.join('\n')
}

for (const m of movies) {
  await writeFile(join(root, 'srt', `${m.imdb_id}.srt`), demoSRT(m))
}

if (updated) await writeFile(moviesPath, JSON.stringify(movies, null, 2) + '\n')

// Audio cue WAV
await writeFile(join(root, 'assets', 'cue.wav'), makeCueWav())

// Attribution notes
await writeFile(join(root, 'posters', 'ATTRIBUTION.md'),
  `# Poster attribution

These are **placeholder SVGs** generated by \`scripts/gen-placeholders.mjs\`.
Replace with real poster art (JPEG ≤100 KB, ≤800 px tall) and update
\`data/movies.json\` to point at the new filename. Use legally sourced art
(TMDB with attribution, Wikimedia Commons, press-kit releases).
`)

await writeFile(join(root, 'srt', 'ATTRIBUTION.md'),
  `# SRT snippet attribution

These are **minimal demo snippets** generated by \`scripts/gen-placeholders.mjs\`
so the karaoke mechanic has something to render. Each contains three stage-direction
cues followed by the film's climax line.

For the real deployment, author ~90-second snippets per film from the standard
English subtitles (trimmed, fair-use quotation), timestamps anchored to real
film time ending at \`cue_timestamp\`.
`)

await writeFile(join(root, 'assets', 'ATTRIBUTION.md'),
  `# Assets attribution

- \`cue.wav\` — procedurally generated 880 Hz chime (~1 s), MIT-licensed under this repo.
- \`fonts/\` — download Cinzel and Inter from Google Fonts (OFL) and place
  \`Cinzel-Regular.woff2\`, \`Cinzel-SemiBold.woff2\`, \`Inter-Regular.woff2\`, \`Inter-Medium.woff2\`
  in this directory. The site falls back to system serif/sans if these are missing.
`)

console.log(`Generated: 22 posters (.svg), 22 srt snippets, cue.wav, attribution files.`)
