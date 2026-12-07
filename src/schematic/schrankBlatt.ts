import { typDef } from '../model/library'
import {
  FELD_RAND, PLATZ_RAND, TE, aufZaehlerplatz, luftMm, platzNutzbreite, eintragBreiteMm, komponentenMap, lageMm, ortGueltig, ortLesen, platzMass, teJeReihe, zeilen, type Komponenten, type Ort,
} from '../model/schrank'
import type { Belegung, Komponente, Projekt, Schrank } from '../model/types'
import { huelle, rahmen, zeichenflaeche, type Blatt, type BlattLogo, type Vorlage } from './blatt'
import { Svg, textBreite } from './svg'

/** Schrankblätter für den PDF-Export: Frontansicht je Schrank (maßstäblich) und Beschriftungsstreifen im TE-Raster (1:1). */

/** Höhe eines Beschriftungsstreifens in mm */
export const STREIFEN_HOEHE = 12
/** Platz je Streifen auf dem Blatt: Überschrift + Streifen + Abstand */
const STREIFEN_ABSTAND = 4.5 + STREIFEN_HOEHE + 5
/** Abstand zwischen Streifenspalten (mm) */
const SPALTEN_ABSTAND = 10
/** Übliche Verkleinerungsmaßstäbe 1:n */
const MASSSTAEBE = [1, 2, 2.5, 5, 10, 15, 20, 25, 50, 100]
/** Kopfzeile über der Frontansicht (Papier-mm) */
const KOPF = 16
/** Höhe eines Reiheneinbaugeräts (mm) */
const GERAET_HOEHE = 90

/** Ein Blatt, das erst mit Blattnummer und Gesamtzahl gezeichnet wird */
export type Seite = (blattNr: number, blattGesamt: number) => Blatt

export const kurzText = (k: Komponente) => k.name || typDef(k.typ).kurz?.(k.params ?? {}) || typDef(k.typ).label
export const schrankTitel = (s: Schrank) => `+${s.nr}${s.name ? ' ' + s.name : ''}`

/** Einträge mit gültigem Ort (veraltete Plätze nach Umbau im YAML bleiben dort stehen, werden aber nicht gezeichnet) */
function eintraege(s: Schrank): { e: Belegung; o: Ort }[] {
  return (s.belegung ?? []).map((e) => ({ e, o: ortLesen(e.ort) })).filter((x): x is { e: Belegung; o: Ort } => !!x.o && ortGueltig(s, x.o))
}
/** Hat der Schrank mindestens einen gültig belegten Platz? */
export const belegt = (s: Schrank) => eintraege(s).length > 0

/** Größte Schriftgröße ≤ max, mit der der Text in die Breite passt; unter `min` wird der Text mit „…“ gekürzt */
function passend(t: string, breite: number, max: number, fett = false, min = 1.3): { t: string; g: number } {
  const b = textBreite(t, max, fett)
  if (b <= breite) return { t, g: max }
  const g = (max * breite) / b
  if (g >= min || max <= min) return { t, g: Math.max(0.8, g) }
  let n = t.length
  while (n > 1 && textBreite(t.slice(0, n) + '…', min, fett) > breite) n--
  return { t: t.slice(0, n).trimEnd() + '…', g: min }
}

/** Text eines Felds (Gerät oder Etikett) zweizeilig in ein Rechteck setzen; bei schmalen Feldern senkrecht */
function feldText(s: Svg, x: number, y: number, w: number, h: number, oben: string, unten: string, max: number) {
  const quer = textBreite(oben, Math.min(max, h / 3), true) <= w - 0.8 || w >= h
  if (quer) {
    const a = passend(oben, w - 0.8, Math.min(max, h / 3), true)
    const b = passend(unten, w - 0.8, Math.min(max * 0.75, h / 4))
    const mitte = y + h / 2
    s.text(x + w / 2, unten ? mitte - 0.2 : mitte + a.g * 0.35, a.t, { groesse: a.g, fett: true, anker: 'middle' })
    if (unten) s.text(x + w / 2, mitte + b.g + 0.3, b.t, { groesse: b.g, anker: 'middle' })
  } else {
    // senkrecht, von unten nach oben lesbar
    const a = passend(oben, h - 1, Math.min(max, w * 0.45), true, 0.8)
    const b = passend(unten, h - 1, Math.min(max * 0.75, w * 0.35), false, Math.min(1.3, w * 0.35))
    const mx = x + w / 2, my = y + h / 2
    const zwei = !!unten && a.g + b.g + 0.6 <= w
    s.text(zwei ? mx - 0.2 : mx + a.g * 0.35, my, a.t, { groesse: a.g, fett: true, anker: 'middle', drehung: -90 })
    if (zwei) s.text(mx + b.g + 0.3, my, b.t, { groesse: b.g, anker: 'middle', drehung: -90 })
  }
}

// ---------- Frontansicht ----------

interface Front { inhalt: string; breite: number; hoehe: number; massstab: number }

/** Frontansicht eines Schranks im Maßstab 1:n (Papier-mm), Ursprung oben links */
export function zeichneFront(sch: Schrank, ks: Komponenten, n: number): Front {
  const m = 1 / n
  const teN = teJeReihe(sch)
  const segW = teN * TE + 2 * FELD_RAND
  const felder = sch.felder.map((f) => zeilen(f, sch))
  const hoehen = felder.map((z) => z.reduce((a, x) => a + x.h, 0))
  const maxH = Math.max(0, ...hoehen)
  const s = new Svg()
  const liste = eintraege(sch)
  const gText = Math.min(2.4, Math.max(1.2, TE * m * 0.5))
  s.text(0, 4.5, `Schrank ${schrankTitel(sch)}`, { groesse: 4, fett: true })
  s.text(0, 9, `Maßstab 1:${String(n).replace('.', ',')} · Koordinate ${sch.nr}-Segment:Zeile:Teilung`, { groesse: 2.2, farbe: '#555' })
  felder.forEach((zs, si) => {
    const x0 = si * segW * m
    let y = KOPF + (maxH - hoehen[si]) * m
    s.text(x0 + (segW * m) / 2, y - 1.5, `Segment ${si + 1}`, { groesse: 2.4, anker: 'middle', fett: true })
    s.rechteck(x0, y, segW * m, hoehen[si] * m, { breite: 0.5, fuellung: '#fff' })
    zs.forEach((z, zi) => {
      const h = z.h * m
      if (zi > 0) s.linie(x0, y, x0 + segW * m, y, z.beginn ? { breite: 0.35 } : { breite: 0.15, farbe: '#999', strich: '1 1' })
      s.text(x0 + 0.8, y + 2.6, `Z${zi + 1}`, { groesse: 1.8, farbe: '#555' })
      if (z.beginn) s.text(x0 + segW * m - 0.8, y + 2.6, z.name, { groesse: 1.6, anker: 'end', farbe: '#777' })
      const hier = liste.filter(({ o }) => o.seg === si + 1 && o.zeile === zi + 1)
      const rx = x0 + FELD_RAND * m
      if (z.art === 'reihe') {
        const no = z.npeOben ?? 0, nu = z.npeUnten ?? 0
        const yc = y + (no + (z.h - no - nu) / 2) * m
        const npe = (yy: number) => {
          s.rechteck(rx, yy, teN * TE * m, 30 * m, { breite: 0.2, fuellung: '#eef3ee' })
          s.text(rx + 1, yy + 15 * m + 0.6, 'N', { groesse: 1.6, farbe: '#1f6fd1' })
          s.text(rx + teN * TE * m - 1, yy + 15 * m + 0.6, 'PE', { groesse: 1.6, farbe: '#2e9e3e', anker: 'end' })
        }
        if (no) npe(y + 19 * m)
        if (nu) npe(y + h - 34 * m)
        if (z.sammelschiene) {
          ;['L1', 'L2', 'L3', 'N', 'PE'].forEach((l, j) => {
            const yy = yc + (j - 2) * 20 * m
            s.rechteck(rx, yy - 6 * m, teN * TE * m, 12 * m, { breite: 0.15, fuellung: '#e4d2b0' })
            s.text(rx + teN * TE * m + 0.6, yy + 0.5, l, { groesse: 1.4, farbe: '#555' })
          })
        } else if (z.frei) {
          // keine Tragschiene: Montageplatte, Geräte (z. B. NH-Sicherungsunterteile) frei verschraubt
          s.rechteck(rx, y + 20 * m, teN * TE * m, (z.h - 40) * m, { breite: 0.15, fuellung: '#f1f2f3', strich: '2 1' })
        } else {
          s.rechteck(rx, yc - 17.5 * m, teN * TE * m, 35 * m, { breite: 0.15, fuellung: '#e6e8ea' })
        }
        const gh = Math.min(GERAET_HOEHE, z.h - no - nu - 10) * m
        for (const { e, o } of hier) {
          const k = e.id ? ks.get(e.id) : undefined
          const gx = rx + lageMm(e, o) * m, gw = eintragBreiteMm(e, ks) * m
          if (k) {
            const luft = luftMm(k, gw)
            s.rechteck(gx + luft, yc - gh / 2, gw - 2 * luft, gh, { breite: 0.25, fuellung: '#f7f8f9' })
            feldText(s, gx, yc - gh / 2, gw, gh, k.id, kurzText(k), gText)
          } else {
            s.rechteck(gx, yc - gh / 2, gw, gh, { breite: 0.2, fuellung: '#fff', strich: '1 0.6' })
            feldText(s, gx, yc - gh / 2, gw, gh, e.text ?? e.id ?? '', '', gText)
          }
        }
      } else if (z.art === 'platz') {
        for (let p = 1; p <= (z.plaetze ?? 1); p++) {
          const pm = platzMass(z, p)
          const px = x0 + pm.l * m, py = y + pm.t * m, pw = pm.w * m, ph = pm.h * m
          const e = hier.find(({ o }) => o.teil === p)?.e
          const k = e?.id ? ks.get(e.id) : undefined
          if (k && aufZaehlerplatz(k) && pm.art === 'zaehler') {
            s.rechteck(px, py, pw, ph, { breite: 0.35, fuellung: '#f7f8f9' })
            feldText(s, px, py, pw, ph, k.id, kurzText(k), gText * 1.3)
            continue
          }
          const bauch = pm.art === 'bauch'
          s.rechteck(px, py, pw, ph, { breite: 0.2, farbe: '#999', fuellung: '#fff', strich: bauch ? '0.6 0.8' : '1.5 1' })
          if (!e) {
            s.text(px + pw / 2, py + ph / 2 + 0.6, `Platz ${p} ${bauch ? 'Zählerbauch' : z.platz === 'ehz' ? 'eHZ' : 'Dreipunkt'}`, { groesse: 1.6, anker: 'middle', farbe: '#999' })
            continue
          }
          // kurze Hutschiene mit dem Gerät in seiner Breite
          const yc = py + ph / 2
          s.rechteck(px + PLATZ_RAND * m, yc - 17.5 * m, platzNutzbreite(pm) * m, 35 * m, { breite: 0.15, fuellung: '#e6e8ea' })
          const gw = Math.min(platzNutzbreite(pm) * m, eintragBreiteMm(e, ks) * m), gh = Math.min(GERAET_HOEHE * m, ph - 2 * m)
          const luft = luftMm(k, gw)
          s.rechteck(px + PLATZ_RAND * m + luft, yc - gh / 2, gw - 2 * luft, gh, { breite: k ? 0.25 : 0.2, fuellung: k ? '#f7f8f9' : '#fff', strich: k ? undefined : '1 0.6' })
          feldText(s, px + PLATZ_RAND * m, yc - gh / 2, gw, gh, k ? k.id : e.text ?? e.id ?? '', k ? kurzText(k) : '', gText)
        }
      }
      y += h
    })
  })
  return { inhalt: s.toString(), breite: sch.felder.length * segW * m + 4, hoehe: KOPF + maxH * m, massstab: n }
}

/** Kleinster übliche Maßstab, mit dem die Frontansicht in die Fläche passt */
export function frontMassstab(sch: Schrank, w: number, h: number): number {
  const teN = teJeReihe(sch)
  const breite = sch.felder.length * (teN * TE + 2 * FELD_RAND)
  const hoehe = Math.max(0, ...sch.felder.map((f) => zeilen(f, sch).reduce((a, x) => a + x.h, 0)))
  const passt = MASSSTAEBE.find((n) => breite / n + 4 <= w && hoehe / n + KOPF <= h)
  // sehr große Schränke: nächster ganzzahliger Maßstab, der noch passt
  return passt ?? Math.ceil(Math.max(breite / Math.max(1, w - 4), hoehe / Math.max(1, h - KOPF)))
}

// ---------- Beschriftungsstreifen ----------

export interface Etikett { x: number; w: number; oben: string; unten: string }
export interface Streifen { titel: string; breite: number; etiketten: Etikett[] }

/** Streifen aller belegten Reihen (je Reihe einer, in Einbaureihenfolge); zu breite Reihen in Stücke zu ganzen TE */
export function streifen(sch: Schrank, ks: Komponenten, maxBreite = Infinity): Streifen[] {
  const teN = teJeReihe(sch)
  const proStueck = Math.max(1, Math.min(teN, Math.floor((maxBreite + 1e-6) / TE)))
  const out: Streifen[] = []
  const liste = eintraege(sch)
  sch.felder.forEach((f, si) => zeilen(f, sch).forEach((z, zi) => {
    if (z.art !== 'reihe') return
    const hier = liste.filter(({ o }) => o.seg === si + 1 && o.zeile === zi + 1).sort((a, b) => lageMm(a.e, a.o) - lageMm(b.e, b.o))
    if (!hier.length) return
    const stuecke = Math.ceil(teN / proStueck)
    for (let i = 0; i < stuecke; i++) {
      const von = i * proStueck * TE, bis = Math.min(teN, (i + 1) * proStueck) * TE
      const etiketten: Etikett[] = []
      for (const { e, o } of hier) {
        const x = lageMm(e, o), w = eintragBreiteMm(e, ks)
        // Teil des Etiketts in diesem Stück; Text dort, wo die Mitte liegt
        const a = Math.max(x, von), b = Math.min(x + w, bis)
        if (b - a <= 0.01) continue
        const mitte = x + w / 2
        const k = e.id ? ks.get(e.id) : undefined
        const mitText = mitte >= von && (mitte < bis || i === stuecke - 1)
        etiketten.push({ x: a - von, w: b - a, oben: mitText ? (k ? k.id : e.text ?? e.id ?? '') : '', unten: mitText && k ? kurzText(k) : '' })
      }
      if (!etiketten.length) continue
      const teil = stuecke > 1 ? ` (Teil ${i + 1}/${stuecke}, TE ${i * proStueck + 1}–${Math.min(teN, (i + 1) * proStueck)})` : ''
      out.push({ titel: `${schrankTitel(sch)} · Reihe ${sch.nr}-${si + 1}:${zi + 1} · ${z.name}${teil}`, breite: bis - von, etiketten })
    }
  }))
  return out
}

/** Streifen im Maßstab 1:1 ab (x, y) zeichnen */
function zeichneStreifen(s: Svg, st: Streifen, x: number, y: number) {
  s.text(x, y + 3, st.titel, { groesse: 2.4, fett: true })
  const y0 = y + 4.5
  s.rechteck(x, y0, st.breite, STREIFEN_HOEHE, { breite: 0.2, fuellung: '#fff' })
  // TE-Raster als Anlegemarken
  for (let i = 1; i * TE < st.breite - 0.01; i++) {
    s.linie(x + i * TE, y0, x + i * TE, y0 + 1.2, { breite: 0.15, farbe: '#aaa' })
    s.linie(x + i * TE, y0 + STREIFEN_HOEHE - 1.2, x + i * TE, y0 + STREIFEN_HOEHE, { breite: 0.15, farbe: '#aaa' })
  }
  for (const et of st.etiketten) {
    s.linie(x + et.x, y0, x + et.x, y0 + STREIFEN_HOEHE, { breite: 0.25 })
    s.linie(x + et.x + et.w, y0, x + et.x + et.w, y0 + STREIFEN_HOEHE, { breite: 0.25 })
    if (et.oben) feldText(s, x + et.x, y0, et.w, STREIFEN_HOEHE, et.oben, et.unten, 3.2)
  }
}

// ---------- Blätter ----------

/** Blätter aller belegten Schränke: je Schrank die Frontansicht, danach die Beschriftungsstreifen */
export function schrankSeiten(p: Projekt, v: Vorlage, logo?: BlattLogo): Seite[] {
  const ks = komponentenMap(p)
  const seiten: Seite[] = []
  const frei = v.breite === 0
  const fl = frei ? { x: 5, y: 5, w: Infinity, h: Infinity } : zeichenflaeche(v)
  for (const sch of p.schraenke ?? []) {
    if (!belegt(sch)) continue
    const n = frei ? 5 : frontMassstab(sch, fl.w, fl.h)
    const front = zeichneFront(sch, ks, n)
    const titelF = `Schrankansicht ${schrankTitel(sch)}`
    seiten.push((nr, gesamt) => blatt(p, v, titelF, nr, gesamt, logo, front.breite, front.hoehe, (s) => s.roh(`<g transform="translate(${fl.x} ${fl.y})">${front.inhalt}</g>`)))

    const alle = streifen(sch, ks, fl.w)
    const hinweis = 'Maßstab 1:1 - beim Drucken „Tatsächliche Größe“ wählen. Schnittlinien = Rahmen, Striche = TE-Raster (18 mm).'
    const sb = Math.max(0, ...alle.map((t) => t.breite))
    const spalten = frei ? 1 : Math.max(1, Math.floor((fl.w + SPALTEN_ABSTAND) / (sb + SPALTEN_ABSTAND)))
    const jeSpalte = frei ? alle.length : Math.max(1, Math.floor((fl.h - 6) / STREIFEN_ABSTAND))
    const jeBlatt = spalten * jeSpalte
    for (let i = 0; i < alle.length; i += jeBlatt) {
      const teil = alle.slice(i, i + jeBlatt)
      const titelS = `Beschriftungsstreifen ${schrankTitel(sch)}`
      seiten.push((nr, gesamt) => blatt(p, v, titelS, nr, gesamt, logo, sb + 2, 6 + teil.length * STREIFEN_ABSTAND, (s) => {
        s.text(fl.x, fl.y + 3, hinweis, { groesse: 2.2, farbe: '#555' })
        teil.forEach((st, j) => {
          const sp = Math.floor(j / jeSpalte), ze = j % jeSpalte
          zeichneStreifen(s, st, fl.x + sp * (sb + SPALTEN_ABSTAND), fl.y + 6 + ze * STREIFEN_ABSTAND)
        })
      }))
    }
  }
  return seiten
}

/** Blatt mit Rahmen und Schriftfeld (bzw. ohne Rahmen an den Inhalt angepasst), Inhalt in Papier-mm */
export function blatt(p: Projekt, v: Vorlage, titel: string, nr: number, gesamt: number, logo: BlattLogo | undefined, w: number, h: number, zeichne: (s: Svg) => void): Blatt {
  const s = new Svg()
  if (v.breite === 0) {
    const W = w + 10, H = h + 10
    s.rechteck(0, 0, W, H, { farbe: 'none', fuellung: '#fff' })
    zeichne(s)
    return { breite: W, hoehe: H, svg: huelle(W, H, s.toString()) }
  }
  rahmen(s, p, v, titel, nr, gesamt, logo)
  zeichne(s)
  return { breite: v.breite, hoehe: v.hoehe, svg: huelle(v.breite, v.hoehe, s.toString()) }
}
