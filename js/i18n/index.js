import en from './en.js'
import es from './es.js'

const DICTS = { en, es }
const STORAGE_KEY = 'lang'

export function detectLanguage(navLang) {
  if (typeof navLang !== 'string' || navLang.length === 0) return 'en'
  const base = navLang.toLowerCase().split('-')[0]
  return base === 'es' ? 'es' : 'en'
}

let currentLang = 'en'

export function getLanguage(storage) {
  if (storage) {
    const v = storage.getItem(STORAGE_KEY)
    if (v === 'en' || v === 'es') { currentLang = v; return v }
  }
  return currentLang
}

export function setLanguage(lang, storage) {
  if (lang !== 'en' && lang !== 'es') return
  currentLang = lang
  if (storage) storage.setItem(STORAGE_KEY, lang)
}

export function t(key, params = {}, lang) {
  const useLang = lang || currentLang
  const dict = DICTS[useLang] || DICTS.en
  const raw = dict[key]
  if (raw === undefined) return key
  return raw.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? String(params[name]) : `{${name}}`))
}
