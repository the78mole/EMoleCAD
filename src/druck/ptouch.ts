/**
 * Raster-Protokoll der Brother P-touch-Geräte mit 128-Punkt-Druckkopf (180 dpi):
 * PT-E560BT, PT-E310BT, PT-E550W, PT-P750W, PT-P710BT.
 *
 * Grundlage ist die „Raster Command Reference“ von Brother für PT-E550W/P750W/P710BT. Für den PT-E560BT
 * veröffentlicht Brother keine eigene Referenz; Kopf und Befehlssatz entsprechen dem E550W.
 *
 * Ein Auftrag besteht aus Seiten (= Etiketten). Jede Seite ist eine 1-Bit-Bitmap: `laenge` Rasterzeilen in
 * Vorschubrichtung, jede Zeile `hoehe` Punkte quer zum Band. Zwischen den Seiten kann der Drucker
 * halb schneiden, nach jeder n-ten Seite voll schneiden. Ohne „kein Kettendruck“ bleibt das letzte Etikett
 * im Gerät und wird erst vom nächsten Auftrag (oder „Vorschub & Schnitt“) abgeschnitten – spart den Vorlauf.
 */

export const DPI = 180
export const KOPF_PUNKTE = 128
const ZEILE_BYTES = KOPF_PUNKTE / 8

export const mmZuPunkte = (mm: number) => Math.round((mm / 25.4) * DPI)
export const punkteZuMm = (p: number) => (p / DPI) * 25.4

export type MedienArt = 'tze' | 'hse2' | 'hse3'

/** Bandsorte: Breite, bedruckbare Punkte und Rand oben (Punkte ab Kopfanfang) */
export interface Medium {
  art: MedienArt
  /** Nennbreite in mm */
  breite: number
  /** bedruckbare Punkte quer zum Band */
  punkte: number
  /** ungenutzte Punkte vor dem Druckbereich */
  rand: number
  name: string
}

/** Code der Medienart im Status und in ESC i z */
export const MEDIEN_CODE: Record<MedienArt, number> = { tze: 0x01, hse2: 0x11, hse3: 0x17 }

/**
 * Medienarten laut Status (Byte 11). Alle Bandsorten in TZe-Kassetten haben dieselben Druckbereiche:
 * laminiert, nicht laminiert, Textil, flexibel (TZe-FX), Satin.
 */
export const BAND_ARTEN: Record<number, { art: MedienArt; name: string }> = {
  0x01: { art: 'tze', name: 'laminiert' },
  0x03: { art: 'tze', name: 'nicht laminiert' },
  0x04: { art: 'tze', name: 'Textil' },
  0x14: { art: 'tze', name: 'flexibel (FX)' },
  0x15: { art: 'tze', name: 'Satin' },
  0x11: { art: 'hse2', name: 'Schrumpfschlauch 2:1' },
  0x17: { art: 'hse3', name: 'Schrumpfschlauch 3:1' },
}

const medium = (art: MedienArt, breite: number, punkte: number): Medium => ({
  art, breite, punkte, rand: Math.floor((KOPF_PUNKTE - punkte) / 2),
  name: art === 'tze' ? `TZe ${breite.toLocaleString('de-DE')} mm` : `HSe ${art === 'hse2' ? '2:1' : '3:1'} ${breite.toLocaleString('de-DE')} mm`,
})

/**
 * Druckbereiche. TZe laut Raster-Referenz E550W/P750W, Schrumpfschlauch 2:1 ebenso;
 * Schrumpfschlauch 3:1 gibt es nur am E560BT/E310BT, die Werte sind aus der Schlauchbreite abgeleitet (Richtwert).
 */
export const MEDIEN: Medium[] = [
  medium('tze', 3.5, 24), medium('tze', 6, 32), medium('tze', 9, 50), medium('tze', 12, 70), medium('tze', 18, 112), medium('tze', 24, 128),
  medium('hse2', 5.8, 28), medium('hse2', 8.8, 48), medium('hse2', 11.7, 66), medium('hse2', 17.7, 106), medium('hse2', 23.6, 128),
  medium('hse3', 5.2, 26), medium('hse3', 9, 50), medium('hse3', 11.2, 64), medium('hse3', 21, 112),
]

export const mediumSuchen = (art: MedienArt, breite: number): Medium | undefined => {
  const passend = MEDIEN.filter((m) => m.art === art)
  if (!passend.length) return undefined
  // Der Drucker meldet die Breite ganzzahlig (z. B. 5 für 5,2 mm); nächstliegende Sorte nehmen
  return passend.reduce((a, b) => (Math.abs(b.breite - breite) < Math.abs(a.breite - breite) ? b : a))
}

/** Eine Seite: Punkte zeilenweise, `bits[x * hoehe + y]` (x = Rasterzeile in Vorschubrichtung, y = quer, 0 = oben) */
export interface Bitmap {
  laenge: number
  hoehe: number
  bits: Uint8Array
}

export function leereBitmap(laenge: number, hoehe: number): Bitmap {
  return { laenge, hoehe, bits: new Uint8Array(laenge * hoehe) }
}

export interface AuftragsOptionen {
  medium: Medium
  /** Vorschub vor und nach jedem Etikett (mm); die Firmware hält einen Mindestwert ein */
  rand: number
  /** Halbschnitt zwischen den Seiten */
  halbschnitt: boolean
  /** Vollschnitt nach jeder n-ten Seite; 0 = gar nicht schneiden */
  vollschnittAlle: number
  /** true: Kettendruck, das letzte Etikett bleibt im Gerät (kein Vorlauf beim nächsten Auftrag) */
  kettendruck: boolean
  /** Medienart wie vom Drucker gemeldet (z. B. 0x14 für flexibles Band); sonst die Standardart des Mediums */
  medienCode?: number
}

const ESC = 0x1b

/** TIFF-PackBits (wie von Brother verlangt) */
export function packBits(d: Uint8Array): Uint8Array {
  const out: number[] = []
  let i = 0
  while (i < d.length) {
    // Wiederholung suchen
    let lauf = 1
    while (i + lauf < d.length && d[i + lauf] === d[i] && lauf < 128) lauf++
    if (lauf >= 2) {
      out.push((257 - lauf) & 0xff, d[i])
      i += lauf
      continue
    }
    // wörtliche Folge bis zur nächsten Wiederholung
    const start = i
    while (i < d.length && i - start < 128 && !(i + 1 < d.length && d[i] === d[i + 1])) i++
    out.push(i - start - 1, ...d.subarray(start, i))
  }
  return Uint8Array.from(out)
}

/** PackBits zurückwandeln (für Tests) */
export function packBitsEntpacken(d: Uint8Array): Uint8Array {
  const out: number[] = []
  let i = 0
  while (i < d.length) {
    const n = d[i++]
    if (n < 128) { out.push(...d.subarray(i, i + n + 1)); i += n + 1 } else if (n > 128) { out.push(...new Array<number>(257 - n).fill(d[i++])) }
  }
  return Uint8Array.from(out)
}

/** Eine Rasterzeile des Kopfs (16 Byte); Punkt 0 der Bitmap liegt bei Kopfpunkt `rand`, höchstes Bit zuerst */
export function rasterZeile(b: Bitmap, x: number, rand: number): Uint8Array {
  const z = new Uint8Array(ZEILE_BYTES)
  for (let y = 0; y < b.hoehe; y++) {
    if (!b.bits[x * b.hoehe + y]) continue
    const p = rand + y
    if (p < 0 || p >= KOPF_PUNKTE) continue
    z[p >> 3] |= 0x80 >> (p & 7)
  }
  return z
}

class Puffer {
  teile: number[] = []
  bytes(...b: number[]) { for (const x of b) this.teile.push(x & 0xff) }
  feld(a: Uint8Array) { for (const x of a) this.teile.push(x) }
  u16(v: number) { this.bytes(v, v >> 8) }
  u32(v: number) { this.bytes(v, v >> 8, v >> 16, v >> 24) }
}

/** ESC i S: Status anfordern (Antwort 32 Byte) */
export const STATUS_ANFRAGE = Uint8Array.of(ESC, 0x69, 0x53)
/** Druckerpuffer leeren und zurücksetzen */
export function initialisieren(): Uint8Array {
  const p = new Puffer()
  p.feld(new Uint8Array(100))
  p.bytes(ESC, 0x40)
  return Uint8Array.from(p.teile)
}

/** Kompletter Druckauftrag: Init, je Seite Steuerbefehle und Rasterzeilen, am Ende Druck mit Vorschub */
export function druckauftrag(seiten: Bitmap[], o: AuftragsOptionen): Uint8Array {
  if (!seiten.length) throw new Error('Nichts zu drucken')
  const p = new Puffer()
  p.feld(initialisieren())
  p.bytes(ESC, 0x69, 0x61, 0x01) // Raster-Modus
  // ESC i ! 0: automatische Statusmeldungen (Druck fertig, Phasenwechsel) einschalten.
  // Der PT-E560BT schickt sie über Bluetooth sonst offenbar nicht.
  p.bytes(ESC, 0x69, 0x21, 0x00)
  const randPunkte = Math.max(0, Math.min(0xffff, mmZuPunkte(o.rand)))
  const minZeilen = mmZuPunkte(MIN_SEITE_MM)
  seiten.forEach((s, i) => {
    if (s.hoehe > o.medium.punkte) throw new Error(`Bild ist ${s.hoehe} Punkte hoch, ${o.medium.name} hat nur ${o.medium.punkte}`)
    // ESC i z: Druckinformation – Medienart, Breite, Zeilenzahl, Seite (0 erste, 1 weitere, 2 letzte)
    const seite = i === 0 ? 0 : i === seiten.length - 1 ? 2 : 1
    p.bytes(ESC, 0x69, 0x7a, 0x80 | 0x04 | 0x02, o.medienCode ?? MEDIEN_CODE[o.medium.art], Math.round(o.medium.breite), 0)
    const zeilen = Math.max(s.laenge, minZeilen) // zu kurze Seiten mit Leerzeilen auffüllen
    p.u32(zeilen)
    p.bytes(seite, 0)
    // ESC i M: Auto-Schnitt
    p.bytes(ESC, 0x69, 0x4d, o.vollschnittAlle > 0 ? 0x40 : 0)
    // ESC i A: Vollschnitt nach jeder n-ten Seite
    p.bytes(ESC, 0x69, 0x41, Math.max(0, Math.min(255, o.vollschnittAlle)))
    // ESC i K: Halbschnitt (Bit 2), kein Kettendruck (Bit 3)
    p.bytes(ESC, 0x69, 0x4b, (o.halbschnitt ? 0x04 : 0) | (o.kettendruck ? 0 : 0x08))
    // ESC i d: Rand in Punkten
    p.bytes(ESC, 0x69, 0x64)
    p.u16(randPunkte)
    // M 02: PackBits-Kompression
    p.bytes(0x4d, 0x02)
    // Punkt 0 der Bitmap mittig im Druckbereich des Mediums
    const rand = o.medium.rand + Math.floor((o.medium.punkte - s.hoehe) / 2)
    for (let x = 0; x < zeilen; x++) {
      if (x >= s.laenge) { p.bytes(0x5a); continue }
      const z = rasterZeile(s, x, rand)
      if (z.every((v) => v === 0)) { p.bytes(0x5a); continue }
      const c = packBits(z)
      p.bytes(0x47)
      p.u16(c.length)
      p.feld(c)
    }
    p.bytes(i === seiten.length - 1 ? 0x1a : 0x0c)
  })
  return Uint8Array.from(p.teile)
}

/**
 * Mindestlänge einer Seite. Kürzere Seiten (früher 1 Rasterzeile) nimmt der PT-E560BT an, druckt sie aber nie:
 * er bleibt bei „Ausdruck… Bitte warten“ stehen und antwortet nicht mehr. 5 mm liegen sicher über dem Minimum.
 */
export const MIN_SEITE_MM = 5

/** „Vorschub & Schnitt“: ein leeres Etikett ohne Kettendruck schiebt das letzte Etikett aus und schneidet */
export function vorschubUndSchnitt(m: Medium, medienCode?: number): Uint8Array {
  return druckauftrag([leereBitmap(mmZuPunkte(MIN_SEITE_MM), m.punkte)], { medium: m, rand: 1, halbschnitt: false, vollschnittAlle: 1, kettendruck: false, medienCode })
}

export interface DruckerStatus {
  /** Modellcode (Byte 4) */
  modell: number
  fehler: string[]
  /** gemeldete Bandbreite in mm (0 = kein Band) */
  breite: number
  art?: MedienArt
  /** Bezeichnung der Bandsorte, z. B. „flexibel (FX)“ */
  sorte?: string
  /** Rohwert der Medienart */
  artCode: number
  /** 0 Antwort, 1 Druck fertig, 2 Fehler, 4 ausgeschaltet, 5 Meldung, 6 Phasenwechsel */
  typ: number
  /** Phase (Byte 19): 0 Empfangsbereit, 1 Drucken */
  phase: number
  medium?: Medium
}

const FEHLER1: [number, string][] = [[0x01, 'kein Band eingelegt'], [0x04, 'Messer blockiert'], [0x08, 'Akku schwach'], [0x40, 'falsches Netzteil']]
const FEHLER2: [number, string][] = [[0x01, 'falsches Band'], [0x10, 'Deckel offen'], [0x20, 'Druckkopf überhitzt']]

/** 32-Byte-Statusantwort auswerten */
export function statusLesen(d: Uint8Array): DruckerStatus {
  if (d.length < 32 || d[0] !== 0x80 || d[1] !== 0x20) throw new Error('Ungültige Statusantwort')
  const fehler = [...FEHLER1.filter(([b]) => d[8] & b), ...FEHLER2.filter(([b]) => d[9] & b)].map(([, t]) => t)
  const art = BAND_ARTEN[d[11]]?.art
  if (d[11] === 0xff) fehler.push('Band wird nicht unterstützt')
  if (d[18] === 0x02 && !fehler.length) fehler.push(`Druckerfehler (0x${d[8].toString(16)}/0x${d[9].toString(16)})`)
  return {
    modell: d[4], fehler, breite: d[10], art, sorte: BAND_ARTEN[d[11]]?.name, artCode: d[11], typ: d[18], phase: d[19],
    medium: art && d[10] ? mediumSuchen(art, d[10]) : undefined,
  }
}
