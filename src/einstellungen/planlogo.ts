import { useEffect, useState } from 'react'
import type { BlattLogo } from '../schematic/blatt'
import { logoAusDatei } from './logo'

/**
 * Logo aus dem Plan (`logo:` im YAML) in ein Schriftfeld-Logo umwandeln.
 * Bilddaten werden direkt gelesen; eine https-Adresse wird einmal geladen und als
 * Bilddaten eingebettet, damit SVG- und PDF-Export ohne Netz funktionieren.
 * Dafür muss der Server das Bild per CORS freigeben (z. B. raw.githubusercontent.com).
 */
const ZEITLIMIT = 15_000
const cache = new Map<string, Promise<BlattLogo>>()

function typAusAdresse(url: string): string {
  const pfad = new URL(url).pathname.toLowerCase()
  if (pfad.endsWith('.svg')) return 'image/svg+xml'
  if (pfad.endsWith('.png')) return 'image/png'
  if (/\.jpe?g$/.test(pfad)) return 'image/jpeg'
  return ''
}

async function laden(wert: string): Promise<BlattLogo> {
  let blob: Blob
  let typ: string
  if (wert.startsWith('data:')) {
    blob = await (await fetch(wert)).blob()
    typ = blob.type
  } else {
    let r: Response
    try {
      r = await fetch(wert, { signal: AbortSignal.timeout(ZEITLIMIT), credentials: 'omit' })
    } catch (e) {
      throw new Error((e as Error)?.name === 'TimeoutError'
        ? `Das Logo unter ${wert} lädt nicht (Zeitüberschreitung).`
        : `Das Logo unter ${wert} lässt sich nicht laden. Der Server muss das Bild für andere Seiten freigeben (CORS), z. B. raw.githubusercontent.com oder ein Gist.`)
    }
    if (!r.ok) throw new Error(`Das Logo unter ${wert} lässt sich nicht laden (Fehler ${r.status}).`)
    blob = await r.blob()
    // manche Server liefern SVG als text/plain; dann zählt die Dateiendung
    typ = blob.type.startsWith('image/') ? blob.type.split(';')[0] : typAusAdresse(wert)
  }
  const l = await logoAusDatei(new File([blob], 'logo', { type: typ }))
  return { daten: l.daten, breite: l.breite, hoehe: l.hoehe }
}

/** Logo laden (zwischengespeichert; ein Fehlschlag wird beim nächsten Mal neu versucht) */
export function planLogoLaden(wert: string): Promise<BlattLogo> {
  let p = cache.get(wert)
  if (!p) {
    p = laden(wert)
    cache.set(wert, p)
    p.catch(() => cache.delete(wert))
  }
  return p
}

export interface PlanLogoStand {
  logo?: BlattLogo
  fehler?: string
  laedt: boolean
}

/** Logo aus dem Plan auflösen; ohne `logo` im Plan: nichts */
export function usePlanLogo(wert: string | undefined): PlanLogoStand {
  const [erg, setErg] = useState<{ wert: string; logo?: BlattLogo; fehler?: string }>()
  useEffect(() => {
    if (!wert) return
    let aktiv = true
    planLogoLaden(wert).then(
      (logo) => { if (aktiv) setErg({ wert, logo }) },
      (e: Error) => { if (aktiv) setErg({ wert, fehler: `Logo im Plan: ${e.message}` }) },
    )
    return () => { aktiv = false }
  }, [wert])
  if (!wert) return { laedt: false }
  return erg?.wert === wert ? { logo: erg.logo, fehler: erg.fehler, laedt: false } : { laedt: true }
}
