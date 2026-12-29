import en from './en.js'
import es from './es.js'

const DICTS = { en, es }
const STORAGE_KEY = 'lang'

const SPANISH_ZONES = new Set([
  // Argentina (legacy aliases; America/Argentina/* is handled by prefix)
  'America/Buenos_Aires', 'America/Cordoba', 'America/Rosario', 'America/Mendoza',
  'America/Catamarca', 'America/Jujuy', 'America/Tucuman', 'America/Salta',
  'America/San_Juan', 'America/San_Luis', 'America/Rio_Gallegos', 'America/Ushuaia',
  'America/La_Rioja',
  // South America (Spanish-speaking)
  'America/Montevideo',
  'America/Santiago', 'America/Punta_Arenas', 'Pacific/Easter',
  'America/Asuncion',
  'America/La_Paz',
  'America/Lima',
  'America/Guayaquil', 'Pacific/Galapagos',
  'America/Bogota',
  'America/Caracas',
  // Mexico
  'America/Mexico_City', 'America/Cancun', 'America/Merida', 'America/Monterrey',
  'America/Matamoros', 'America/Chihuahua', 'America/Ciudad_Juarez', 'America/Ojinaga',
  'America/Mazatlan', 'America/Bahia_Banderas', 'America/Hermosillo',
  'America/Tijuana', 'America/Ensenada', 'America/Santa_Isabel',
  // Central America & Spanish Caribbean
  'America/Guatemala', 'America/El_Salvador', 'America/Tegucigalpa',
  'America/Managua', 'America/Costa_Rica', 'America/Panama',
  'America/Havana', 'America/Santo_Domingo', 'America/Puerto_Rico',
  // Spain & Equatorial Guinea
  'Europe/Madrid', 'Atlantic/Canary', 'Africa/Ceuta', 'Africa/Malabo'
])

export function isSpanishRegionTimezone(tz) {
  if (typeof tz !== 'string' || !tz) return false
  if (tz.startsWith('America/Argentina/')) return true
  return SPANISH_ZONES.has(tz)
}

export function detectLanguage(navLang, tz) {
  if (typeof navLang === 'string' && navLang.length > 0) {
    const base = navLang.toLowerCase().split('-')[0]
    if (base === 'es') return 'es'
  }
  if (isSpanishRegionTimezone(tz)) return 'es'
  return 'en'
}

let currentLang = 'en'

export function getLanguage(storage) {
  if (storage) {
    try {
      const v = storage.getItem(STORAGE_KEY)
      if (v === 'en' || v === 'es') { currentLang = v; return v }
    } catch { /* noop */ }
  }
  return currentLang
}

export function setLanguage(lang, storage) {
  if (lang !== 'en' && lang !== 'es') return
  currentLang = lang
  if (storage) {
    try { storage.setItem(STORAGE_KEY, lang) } catch { /* noop */ }
  }
}

export function t(key, params = {}, lang) {
  const useLang = lang || currentLang
  const dict = DICTS[useLang] || DICTS.en
  const raw = dict[key]
  if (raw === undefined) return key
  return raw.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? String(params[name]) : `{${name}}`))
}
