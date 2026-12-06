import { useSyncExternalStore } from 'react'
import { idbAendern, idbHolen, idbHolenStreng, idbLoeschenStreng, idbSchreibenStreng } from '../speicher/idb'
import type { GistStand } from '../teilen/gist'

/**
 * GitHub-Token zum Teilen über Gist und die Zuordnung Plan → Gist.
 * App-weit, nur in diesem Browser (IndexedDB), nie im Projekt-YAML.
 */
export interface GistZugang { token: string; login: string }

// Präfix `molecad.` wie die übrigen internen Schlüssel
const TOKEN = 'molecad.gisttoken'
const ZUORDNUNG = 'molecad.gists'

const istZugang = (v: unknown): v is GistZugang =>
  !!v && typeof (v as GistZugang).token === 'string' && typeof (v as GistZugang).login === 'string'

let aktuell: GistZugang | undefined
const hoerer = new Set<() => void>()
const melden = () => hoerer.forEach((h) => h())

async function neuLaden() {
  const v = await idbHolen<unknown>(TOKEN)
  aktuell = istZugang(v) ? v : undefined
  melden()
}

const kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(TOKEN) : undefined
if (kanal) kanal.onmessage = () => void neuLaden()
if (typeof indexedDB !== 'undefined') void neuLaden()

export const gistZugangHolen = () => aktuell

/** Token speichern (undefined = entfernen). Wirft, wenn der Browser nicht speichern konnte. */
export async function gistZugangSetzen(z: GistZugang | undefined) {
  try {
    if (z) await idbSchreibenStreng(TOKEN, z)
    else await idbLoeschenStreng(TOKEN)
  } catch {
    throw new Error(z ? 'Das Token konnte im Browser nicht gespeichert werden (Speicher voll oder gesperrt).' : 'Das Token konnte nicht entfernt werden.')
  }
  aktuell = z
  melden()
  kanal?.postMessage('geaendert')
}

function abonnieren(h: () => void) {
  hoerer.add(h)
  return () => { hoerer.delete(h) }
}

export function useGistZugang(): GistZugang | undefined {
  return useSyncExternalStore(abonnieren, gistZugangHolen, gistZugangHolen)
}

/** Schlüssel für „derselbe Plan“: Konto + Plantitel + Dateiname (falls gespeichert).
 *  Zwei Dateien mit gleichem Titel bekommen so getrennte Gists; ein anderes Konto legt eigene an. */
export const planSchluessel = (login: string, titel: string, datei?: string) => [login, titel, datei ?? ''].join('\n')

type Zuordnung = Record<string, GistStand>

const istStand = (v: unknown): v is GistStand =>
  !!v && typeof (v as GistStand).id === 'string' && typeof (v as GistStand).url === 'string' && typeof (v as GistStand).version === 'number'

/** Zuletzt für diesen Plan angelegtes Gist */
export async function gistFuerPlan(schluessel: string): Promise<GistStand | undefined> {
  try {
    const z = (await idbHolenStreng<Zuordnung>(ZUORDNUNG)) ?? {}
    const v = Object.hasOwn(z, schluessel) ? z[schluessel] : undefined
    return istStand(v) ? v : undefined
  } catch { return undefined }
}

/** Gist für diesen Plan merken (undefined = vergessen). Fehler beim Speichern sind nicht schlimm:
 *  dann wird beim nächsten Teilen eben ein neues Gist angelegt. */
export async function gistMerken(schluessel: string, s: GistStand | undefined) {
  try {
    await idbAendern(ZUORDNUNG, (alt) => {
      const z: Zuordnung = { ...((alt && typeof alt === 'object' ? alt : {}) as Zuordnung) }
      if (s) z[schluessel] = s
      else delete z[schluessel]
      return z
    })
  } catch { /* egal */ }
}

/** Alle Zuordnungen auf dieses Gist vergessen (nach dem Löschen) */
export async function gistVergessen(id: string) {
  try {
    await idbAendern(ZUORDNUNG, (alt) => {
      const z: Zuordnung = { ...((alt && typeof alt === 'object' ? alt : {}) as Zuordnung) }
      for (const [k, v] of Object.entries(z)) if (istStand(v) && v.id === id) delete z[k]
      return z
    })
  } catch { /* egal */ }
}
