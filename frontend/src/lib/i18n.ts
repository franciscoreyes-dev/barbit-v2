import { isDemo } from './demo'

export const lang = isDemo ? (globalThis.localStorage?.getItem('language') ?? 'en') : 'it'
export const locale = lang === 'en' ? 'en-GB' : 'it-IT'
export const t = (en: string, it: string) => lang === 'en' ? en : it
export function shopDay(timeZone: string, date = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone, dateStyle: 'short' }).format(date)
}
export function shopTime(value: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', timeZone }).format(new Date(value))
}
