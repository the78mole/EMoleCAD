import { useSyncExternalStore } from 'react'
import { idbAendern, idbHolen } from '../speicher/idb'
import { istLogo, type Logo } from './logo'

/**
 * Firmenfeld für Etiketten (Reiter Tools): Logo, Firma und Gesellschaftsform.
 * App-weite Einstellung, liegt nur in diesem Browser (IndexedDB) und unabhängig vom Schriftfeld-Logo.
 */
export interface Firmenfeld {
  logo?: Logo
  /** z. B. „Elektro-Glaser“; umbricht nach einem Bindestrich */
  firma: string
  /** z. B. „GmbH“, wird hochkant am rechten Rand gesetzt */
  form: string
}

const SCHLUESSEL = 'molecad.firmenfeld'
export const LEERES_FIRMENFELD: Firmenfeld = { firma: '', form: '' }

export function firmenfeldPruefen(v: unknown): Firmenfeld {
  const r = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const text = (x: unknown) => (typeof x === 'string' ? x.slice(0, 60) : '')
  return { logo: istLogo(r.logo) ? r.logo : undefined, firma: text(r.firma), form: text(r.form) }
}

let aktuell: Firmenfeld = LEERES_FIRMENFELD
const hoerer = new Set<() => void>()
const melden = () => hoerer.forEach((h) => h())

async function neuLaden() {
  aktuell = firmenfeldPruefen(await idbHolen<unknown>(SCHLUESSEL))
  melden()
}

const kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(SCHLUESSEL) : undefined
if (kanal) kanal.onmessage = () => void neuLaden()
if (typeof indexedDB !== 'undefined') void neuLaden()

export const firmenfeldHolen = () => aktuell

/**
 * Einzelne Felder ändern: wird in einer Transaktion mit dem zuletzt gespeicherten Stand zusammengeführt,
 * gleichzeitige Änderungen an anderen Feldern (Logo-Import, anderer Tab) gehen nicht verloren.
 * Wirft, wenn der Browser es nicht speichern konnte.
 */
export async function firmenfeldAendern(teil: Partial<Firmenfeld>) {
  let neu: Firmenfeld
  try {
    neu = await idbAendern(SCHLUESSEL, (alt) => firmenfeldPruefen({ ...firmenfeldPruefen(alt), ...teil }))
  } catch {
    throw new Error('Das Firmenfeld konnte im Browser nicht gespeichert werden (Speicher voll oder gesperrt).')
  }
  aktuell = neu
  melden()
  kanal?.postMessage('geaendert')
}

export function useFirmenfeld(): Firmenfeld {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => { hoerer.delete(h) } }, firmenfeldHolen, firmenfeldHolen)
}

export const firmenfeldLeer = (f: Firmenfeld) => !f.logo && !f.firma.trim() && !f.form.trim()

/** „Elektro-Glaser“ → ["Elektro-", "Glaser"]; ohne Bindestrich eine Zeile, ein Zeilenumbruch im Text gewinnt */
export function firmaZeilen(firma: string): string[] {
  const t = firma.trim()
  if (!t) return []
  if (t.includes('\n')) return t.split('\n').map((z) => z.trim()).filter(Boolean).slice(0, 2)
  const i = t.indexOf('-')
  return i > 0 && i < t.length - 1 ? [t.slice(0, i + 1), t.slice(i + 1)] : [t]
}
