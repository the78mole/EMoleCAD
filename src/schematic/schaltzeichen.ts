/**
 * Schaltglieder mit Kontakt- und Auslöser-Kennzeichen nach DIN EN 60617 (Teile 7 und 8).
 * Kombination nach Nutzervorgabe: Auslöser in Form 1, dessen senkrechter Strich das bewegliche
 * Schaltstück selbst ist; der Ansatz steht senkrecht auf dem schrägen Schaltstück, nahe der Spitze.
 */
import type { Svg } from './svg'

export type Ausloeser = 'thermisch' | 'magnetisch' | 'magnetischVerz' | 'fehlerstrom'
/** Kennzeichen am festen Kontakt: Trennschalter (⊥) bzw. Lasttrennschalter (⊥ mit Kreis) */
export type KontaktMarke = 'trenn' | 'lasttrenn'

/** Wirkverbindung (mechanische Kopplung) zwischen Schaltstücken und zum Antrieb: fein gestrichelt */
export const WIRK = { strich: '0.4 0.35', breite: 0.18 } as const

type Pkt = [number, number]
type Lokal = (a: number, b: number) => Pkt
const P = (p: Pkt) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`

/** Lokales Achsensystem am Schaltstück. an(s): Punkt bei Anteil s von der Spitze (0) zum Drehpunkt (1);
 *  a = Abstand senkrecht nach außen (links), b = entlang des Schaltstücks Richtung Spitze */
function amSchaltstueck(tip: Pkt, piv: Pkt) {
  const tx = tip[0] - piv[0], ty = tip[1] - piv[1], len = Math.hypot(tx, ty)
  const ux = tx / len, uy = ty / len
  const nx = uy, ny = -ux
  return (s: number): Lokal => (a, b) => {
    const px = tip[0] + (piv[0] - tip[0]) * s, py = tip[1] + (piv[1] - tip[1]) * s
    return [px + a * nx + b * ux, py + a * ny + b * uy]
  }
}

function pfeilspitze(svg: Svg, q: Lokal, a: number, k: number, fa: string) {
  const l = 1.0 * k, w = 0.38 * k
  svg.pfad(`M ${P(q(a, 0))} L ${P(q(a - l, w))} L ${P(q(a - l, -w))} Z`, { fuellung: fa, farbe: fa, breite: 0.15 })
}

/** Auslöser Form 1 (IEC 60617 S00375 ff.), Strich = Schaltstück bei a = 0 */
function ausloeser(svg: Svg, q: Lokal, art: Ausloeser, k: number, fa: string) {
  const o = { farbe: fa, breite: 0.25 }
  const L = (a1: number, a2: number, b = 0) => svg.pfad(`M ${P(q(a1, b))} L ${P(q(a2, b))}`, o)
  switch (art) {
    case 'magnetisch': // elektromagnetischer Überstromauslöser
      L(0, 3 * k); pfeilspitze(svg, q, 3.1 * k, k, fa)
      break
    case 'magnetischVerz': { // … mit verzögerter Auslösung (Bogen im Ansatz)
      L(0, 3.6 * k); pfeilspitze(svg, q, 3.7 * k, k, fa)
      const c = 1.9 * k, r = 0.8 * k
      svg.pfad(`M ${P(q(c, r))} Q ${P(q(c - 1.3 * r, r))} ${P(q(c - r, 0))} Q ${P(q(c - 1.3 * r, -r))} ${P(q(c, -r))}`, o)
      break
    }
    case 'thermisch': { // elektrothermischer Überstromauslöser
      const h = 1.1 * k
      svg.pfad(`M ${P(q(0, 0))} L ${P(q(0.9 * k, 0))} L ${P(q(0.9 * k, h))} L ${P(q(2.1 * k, h))} L ${P(q(2.1 * k, 0))} L ${P(q(3.2 * k, 0))}`, o)
      break
    }
    case 'fehlerstrom': { // Fehlerstromauslöser
      L(0, 2.3 * k); pfeilspitze(svg, q, 2.4 * k, k, fa)
      const t = 3.1 * k
      svg.pfad(`M ${P(q(t, -0.5 * k))} L ${P(q(t, 0.5 * k))}`, o)
      L(t, t + 1.4 * k)
      break
    }
  }
}

/** Lage der Auslöser entlang des Schaltstücks (Anteil ab Spitze), je nach Anzahl; ab 4 gleichmäßig verteilt */
const LAGEN: Record<number, number[]> = { 1: [0.2], 2: [0.12, 0.62], 3: [0.04, 0.42, 0.8] }
const lagenFuer = (n: number): number[] => LAGEN[n] ?? Array.from({ length: n }, (_, i) => 0.04 + (0.8 * i) / Math.max(1, n - 1))

export function kontaktMarke(svg: Svg, x: number, y: number, art: KontaktMarke | undefined, fa: string, klein = false) {
  if (!art) return
  const w = klein ? 0.6 : 0.9, r = klein ? 0.42 : 0.6, b = 0.25
  svg.linie(x - w, y, x + w, y, { farbe: fa, breite: b })
  if (art === 'lasttrenn') svg.kreis(x, y + r, r, { farbe: fa, fuellung: '#fff', breite: b })
}

export interface SchalterOpt {
  farbe?: string
  /** waagrechter Versatz der Schaltstückspitze */
  dx?: number
  marke?: KontaktMarke
  /** Auslöser (nur am ersten Pol eines mehrpoligen Geräts angeben) */
  ausloeser?: Ausloeser[]
  /** Größe der Auslöser (allpolig kleiner) */
  k?: number
  /** Sicherungstrennschalter: Sicherungskörper im Schaltstück */
  sicherung?: boolean
  /** voreilender Kontakt (N): Strich an der Spitze des Schaltstücks Richtung fester Kontakt */
  voreilend?: boolean
}

/** Schließer (IEC 60617 S00227) mit Kennzeichen. Gibt den Angriffspunkt der Wirkverbindung zurück. */
export function schalter(svg: Svg, x: number, y0: number, y1: number, o: SchalterOpt = {}) {
  const fa = o.farbe ?? '#000'
  const ya = y0 + 3.5, yb = y1 - 3.5
  const dx = o.dx ?? 2.6
  const tip: Pkt = [x - dx, ya + 0.6], piv: Pkt = [x, yb]
  const an = amSchaltstueck(tip, piv)
  svg.linie(x, y0, x, ya, { farbe: fa })
  svg.linie(x, yb, x, y1, { farbe: fa })
  svg.linie(piv[0], piv[1], tip[0], tip[1], { farbe: fa })
  kontaktMarke(svg, x, ya, o.marke, fa)
  if (o.sicherung) {
    const m = an(0.38)
    const c = [m(0.65, 1.6), m(-0.65, 1.6), m(-0.65, -1.6), m(0.65, -1.6)]
    svg.pfad(`M ${c.map(P).join(' L ')} Z`, { farbe: fa, fuellung: '#fff', breite: 0.3 })
    svg.linie(...m(0, 1.6), ...m(0, -1.6), { farbe: fa, breite: 0.3 })
  }
  if (o.voreilend) svg.linie(...an(0)(0, 0), ...an(0)(-1.4, 0), { farbe: fa, breite: 0.3 })
  const aus = o.ausloeser ?? []
  const lagen = lagenFuer(aus.length)
  aus.forEach((art, i) => ausloeser(svg, an(lagen[i]), art, o.k ?? 1, fa))
  const [mitteX, mitteY] = an(o.sicherung ? 0.85 : 0.5)(0, 0)
  return { mitteX, mitteY }
}
