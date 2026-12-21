import { useSyncExternalStore } from 'react'
import { STATUS_ANFRAGE, druckauftrag, initialisieren, statusLesen, vorschubUndSchnitt, type AuftragsOptionen, type Bitmap, type DruckerStatus, type Medium } from './ptouch'
import { verbindeBluetooth, verbindeUsb, type Transport } from './transport'

/** Gemeinsame Druckerverbindung für alle Reiter (Beschriftungen, Tools) */
export interface DruckerZustand {
  transport?: Transport
  status?: DruckerStatus
  beschaeftigt: boolean
  meldung?: string
  fehler?: boolean
  /** Kettendruck: letztes Etikett bleibt im Gerät, spart den Vorlauf */
  kettendruck: boolean
}

const KETTE = 'molecad.druck.kettendruck'
const ketteLaden = () => { try { return localStorage.getItem(KETTE) !== 'nein' } catch { return true } }

let zustand: DruckerZustand = { beschaeftigt: false, kettendruck: ketteLaden() }
const hoerer = new Set<() => void>()
const setze = (z: Partial<DruckerZustand>) => { zustand = { ...zustand, ...z }; hoerer.forEach((h) => h()) }

export function useDrucker(): DruckerZustand {
  return useSyncExternalStore((h) => { hoerer.add(h); return () => hoerer.delete(h) }, () => zustand)
}

export function kettendruckSetzen(an: boolean) {
  try { localStorage.setItem(KETTE, an ? 'ja' : 'nein') } catch { /* egal */ }
  setze({ kettendruck: an })
}

/** Exklusiv ausführen und Fehler als Meldung anzeigen */
async function exklusiv<T>(was: string, f: (t: Transport) => Promise<T>, zusatz?: () => string): Promise<T | undefined> {
  const t = zustand.transport
  if (!t) { setze({ meldung: 'Kein Drucker verbunden', fehler: true }); return undefined }
  if (zustand.beschaeftigt) return undefined
  setze({ beschaeftigt: true, meldung: was, fehler: false })
  try {
    return await f(t)
  } catch (e) {
    setze({ meldung: `Fehler: ${(e as Error).message}${zusatz?.() ?? ''}`, fehler: true })
    return undefined
  } finally {
    setze({ beschaeftigt: false })
  }
}

/** Stückgröße beim Schreiben; das Zeitlimit gilt je Stück, nicht für den ganzen Auftrag */
const STUECK = 2048
/** so lange darf der Drucker ein Stück nicht annehmen, bevor es als hängend gilt */
const STUECK_MS = 20000

/**
 * Schreiben mit Zeitlimit je Stück. Der Drucker nimmt Rasterdaten nur so schnell an, wie er druckt
 * (über Bluetooth spürbar), ein langes Band braucht also lange – solange es vorangeht, wird gewartet.
 * Nur wenn ein Stück gar nicht angenommen wird, gilt das Gerät als hängend.
 */
async function schreiben(t: Transport, d: Uint8Array) {
  for (let i = 0; i < d.length; i += STUECK) {
    let zeit: ReturnType<typeof setTimeout> | undefined
    try {
      await Promise.race([
        t.schreiben(d.subarray(i, i + STUECK)),
        new Promise((_, nein) => { zeit = setTimeout(() => nein(new Error('Drucker nimmt keine Daten an')), STUECK_MS) }),
      ])
    } finally { clearTimeout(zeit) }
  }
}

/**
 * Nach einem abgebrochenen Auftrag: hängendes Schreiben abbrechen und den Drucker zurücksetzen, damit er
 * nicht auf den Rest wartet. Geht das nicht, wird die Verbindung getrennt (neu verbinden nötig).
 */
async function zuruecksetzen(t: Transport): Promise<string> {
  await t.abbrechen?.()
  try {
    await schreiben(t, initialisieren())
    return ' – Drucker zurückgesetzt'
  } catch {
    await t.schliessen().catch(() => undefined)
    if (zustand.transport === t) setze({ transport: undefined, status: undefined })
    return ' – Verbindung getrennt, bitte Drucker aus- und einschalten und neu verbinden'
  }
}

async function statusHolen(t: Transport): Promise<DruckerStatus> {
  t.verwerfen()
  await schreiben(t, STATUS_ANFRAGE)
  const roh = await t.lesen(32, 4000)
  merken(roh)
  return statusLesen(roh)
}

export const mediumText = (s: DruckerStatus) => s.medium ? `${s.medium.name}${s.medium.art === 'tze' && s.artCode !== 0x01 && s.sorte ? ` ${s.sorte}` : ''}` : s.breite ? `unbekanntes Band ${s.breite} mm (Art 0x${s.artCode.toString(16)})` : 'kein Band'

export async function verbinden(art: 'bluetooth' | 'usb') {
  if (zustand.beschaeftigt) return
  setze({ beschaeftigt: true, meldung: 'Verbinde …', fehler: false })
  let t: Transport | undefined
  try {
    await zustand.transport?.schliessen().catch(() => undefined)
    t = art === 'bluetooth' ? await verbindeBluetooth() : await verbindeUsb()
    const neu = t
    neu.onEnde = () => { if (zustand.transport === neu) setze({ transport: undefined, status: undefined, meldung: 'Verbindung zum Drucker getrennt', fehler: true }) }
    await schreiben(t, initialisieren())
    const status = await statusHolen(t)
    setze({ transport: t, status, meldung: `Verbunden (${t.name}): ${mediumText(status)}${status.fehler.length ? ` – ${status.fehler.join(', ')}` : ''}`, fehler: status.fehler.length > 0 })
  } catch (e) {
    await t?.schliessen().catch(() => undefined)
    const abbruch = (e as Error).name === 'NotFoundError'
    setze({ transport: undefined, status: undefined, meldung: abbruch ? 'Kein Gerät gewählt' : `Fehler: ${(e as Error).message}`, fehler: !abbruch })
  } finally {
    setze({ beschaeftigt: false })
  }
}

export async function trennen() {
  const t = zustand.transport
  if (zustand.beschaeftigt) return
  // beschäftigt bis die alte Verbindung zu ist, sonst kann ein neues Verbinden mit ihr kollidieren
  setze({ transport: undefined, status: undefined, beschaeftigt: true, meldung: 'Trenne …', fehler: false })
  await t?.schliessen().catch(() => undefined)
  setze({ beschaeftigt: false, meldung: 'Getrennt' })
}

export async function statusAbfragen(): Promise<DruckerStatus | undefined> {
  return exklusiv('Frage Status ab …', async (t) => {
    const status = await statusHolen(t)
    setze({ status, meldung: `Eingelegt: ${mediumText(status)}${status.fehler.length ? ` – ${status.fehler.join(', ')}` : ''}`, fehler: status.fehler.length > 0 })
    return status
  })
}

let abbrechen = false
/** Laufendes Warten auf den Drucker abbrechen (die Verbindung bleibt) */
export function warteAbbrechen() { abbrechen = true }

/** Zuletzt empfangene Statusmeldungen (Fehlersuche: in der Konsole `__ptouch`) */
const protokoll: string[] = []
function merken(roh: Uint8Array) {
  protokoll.push(`${new Date().toISOString().slice(11, 23)} ${[...roh].map((b) => b.toString(16).padStart(2, '0')).join(' ')}`)
  if (protokoll.length > 50) protokoll.shift()
  ;(globalThis as { __ptouch?: string[] }).__ptouch = protokoll
}

/**
 * Warten, bis der Drucker fertig ist: „Druck fertig“ je Seite, oder Phasenwechsel zurück auf
 * empfangsbereit nach dem Drucken. Fehlermeldungen werden geworfen. Bleibt die Bestätigung aus,
 * endet das Warten spätestens nach `ms` (Druck gilt dann als unbestätigt) – die Seite blockiert nie.
 */
async function fertigAbwarten(t: Transport, seiten: number, ms: number): Promise<boolean> {
  const ende = Date.now() + ms
  let fertig = 0
  let gedruckt = false
  abbrechen = false
  while (fertig < seiten) {
    if (abbrechen) throw new Error('Warten abgebrochen')
    const rest = ende - Date.now()
    if (rest <= 0) return false
    let roh: Uint8Array
    try {
      roh = await t.lesen(32, Math.min(1000, rest))
    } catch {
      continue
    }
    merken(roh)
    let s
    try { s = statusLesen(roh) } catch { t.verwerfen(); continue }
    if (s.typ === 0x02 || s.fehler.length) throw new Error(s.fehler.join(', ') || 'Druckerfehler')
    if (s.typ === 0x01) fertig++
    if (s.typ === 0x06 && s.phase === 1) gedruckt = true
    if (s.typ === 0x06 && s.phase === 0 && gedruckt) return true
  }
  return true
}

/** Prüft, ob das eingelegte Band zum Auftrag passt */
export function bandPruefen(s: DruckerStatus | undefined, m: Medium): string | undefined {
  if (!s) return undefined
  if (s.fehler.length) return s.fehler.join(', ')
  if (!s.breite) return 'Kein Band eingelegt'
  if (!s.medium) return `Unbekanntes Band (${s.breite} mm, Art 0x${s.artCode.toString(16)})`
  if (s.medium && (s.medium.art !== m.art || s.medium.breite !== m.breite)) return `Eingelegt ist ${s.medium.name}, gewählt ${m.name}`
  return undefined
}

export interface Druckjob { seiten: Bitmap[]; optionen: Omit<AuftragsOptionen, 'kettendruck'>; name: string }

/**
 * Aufträge nacheinander drucken; vor dem ersten wird das Band geprüft. Die Aufträge dürfen als Funktion
 * kommen – dann wird der Drucker reserviert, bevor die Bilder erzeugt werden (keine Überholer).
 */
export async function drucken(auftraege: Druckjob[] | (() => Promise<Druckjob[]>), o: { abschneiden?: boolean } = {}): Promise<boolean> {
  let fertig = 0
  let gesamt = 0
  const r = await exklusiv('Bereite Druck vor …', async (t) => {
    // für den ganzen Stapel festhalten; „Drucken & abschneiden“ druckt diesmal ohne Kettendruck
    const kette = zustand.kettendruck && !o.abschneiden
    const jobs = typeof auftraege === 'function' ? await auftraege() : auftraege
    gesamt = jobs.length
    setze({ meldung: 'Prüfe Band …' })
    const status = await statusHolen(t)
    setze({ status })
    const falsch = jobs.length ? bandPruefen(status, jobs[0].optionen.medium) : undefined
    if (falsch) throw new Error(falsch)
    let i = 0
    let unbestaetigt = 0
    for (const [n, j] of jobs.entries()) {
      setze({ meldung: `Drucke ${jobs.length > 1 ? `${++i}/${jobs.length}: ` : ''}${j.name} …` })
      // beim Abschneiden nur der letzte Auftrag ohne Kettendruck, davor bleibt die Kette erhalten
      const ketteHier = o.abschneiden ? zustand.kettendruck && n < jobs.length - 1 : kette
      const daten = druckauftrag(j.seiten, { ...j.optionen, kettendruck: ketteHier, medienCode: status.artCode })
      t.verwerfen()
      try {
        await schreiben(t, daten)
      } catch (e) {
        throw new Error(`${(e as Error).message}${await zuruecksetzen(t)}`)
      }
      const mm = j.seiten.reduce((a, s) => a + s.laenge, 0) / 7
      if (!(await fertigAbwarten(t, j.seiten.length, 4000 + mm * 40))) unbestaetigt++
      fertig++
    }
    setze({ meldung: `Gedruckt: ${jobs.length === 1 ? jobs[0].name : `${jobs.length} Bänder`}${unbestaetigt ? ' (ohne Fertigmeldung des Druckers)' : ''}${kette ? ' – Kettendruck: letztes Etikett mit „Vorschub & Schnitt“ ausgeben' : ''}` })
    return true
  }, () => (gesamt > 1 ? ` (${fertig} von ${gesamt} Bändern gedruckt)` : ''))
  return r ?? false
}

export async function vorschub() {
  await exklusiv('Vorschub & Schnitt …', async (t) => {
    const status = await statusHolen(t)
    if (!status.medium) throw new Error(bandPruefen(status, { art: 'tze', breite: 0, punkte: 0, rand: 0, name: '' }) ?? 'Band unbekannt')
    t.verwerfen()
    await schreiben(t, vorschubUndSchnitt(status.medium, status.artCode))
    await fertigAbwarten(t, 1, 10000)
    setze({ meldung: 'Vorschub & Schnitt erledigt' })
  })
}
