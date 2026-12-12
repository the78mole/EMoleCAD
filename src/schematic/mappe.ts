import { analysiere, type Analyse, type Knoten } from '../model/analyse'
import { standardParams, typDef } from '../model/library'
import { fundort, komponentenMap, planId, ortLesen, ortGueltig, ortVoll, sortierteBelegung, zeilen, type Komponenten } from '../model/schrank'
import type { Projekt, Schrank } from '../model/types'
import { blattTeilung, zeichnePlaene, type VerweisText } from './blaetter'
import { erzeugeBlatt, zeichenflaeche, type Blatt, type BlattLogo, type Vorlage } from './blatt'
import type { Modus } from './render'
import { blatt, schrankTitel, type Seite } from './schrankBlatt'
import { zeichneQr, verweis } from './qr'
import { Svg, textBreite } from './svg'

/**
 * Dokumentationsmappe je Schrank: zuerst die Liste der bedienbaren Geräte im Verteilerfeld, dann
 * (beim Zählerschrank) alle Geräte im Zählerfeld, danach die Pläne. Der Zählerschrank bekommt den
 * ganzen Plan, ein Verteiler nur den Teil ab seiner Unterverteilung (`uv`) samt untergeordneten
 * Verteilungen. Querverweise auf Blätter außerhalb der Mappe nennen den Schrank („+1 S.2-B3“).
 */

export interface MappenZeile {
  /** Ort im Schrank, z. B. 1-2:3:5 */
  ort: string
  /** Zeile im Schrank, z. B. 1-2:3 */
  reihe: string
  /** Bereich der Zeile, z. B. „Block 1“, „Zählerfeld“ */
  bereich: string
  /** Lage in der Zeile: „TE 5“ bzw. „Platz 2“ */
  platz: string
  bmk: string
  geraet: string
  kenndaten: string
  /** Stromkreis bzw. Bezeichnung */
  bezeichnung: string
  /** Vorgeschalteter FI (BMK) */
  fi: string
  /** Gerät ist selbst ein FI (RCD, RCBO): in der Spalte FI ein grüner Haken */
  selbstFi: boolean
}

export interface MappenListen {
  /** Bedienbare Geräte im Verteilerfeld (Blöcke) */
  verteiler: MappenZeile[]
  /** Alle Geräte im Zählerfeld (AAR, Zählerplätze, RfZ, NAR, APZ, Aufsatz) */
  zaehler: MappenZeile[]
}

export interface MappenOptionen {
  vorlage: Vorlage
  modi: Modus[]
  farbig: boolean
  tabelle: boolean
  maxAbgaenge: number
  logo?: BlattLogo
}

const FI_TYPEN = new Set(['rcd', 'rcbo'])

/** Bezeichnung eines Geräts: eigener Name, sonst die Namen der direkt gespeisten Abgänge */
function bezeichnung(n: Knoten | undefined, name?: string): string {
  if (name) return name
  if (!n) return ''
  const namen = n.kinder.map((c) => c.k.name || bezeichnung(c)).filter(Boolean)
  return [...new Set(namen)].join(', ')
}

/**
 * Stromkreis bzw. Bezeichnung eines eingebauten Geräts (wie in der Geräteliste der Mappe): eigener Name,
 * sonst die Namen der gespeisten Abgänge. Einzelpole (FC2.1) gehören zum Einzel-LS FC2.
 */
export function stromkreisName(a: Analyse, ks: Komponenten, id: string): string {
  const basis = planId(ks, id)
  const n = a.knoten.get(basis)
  if (basis === id) return bezeichnung(n, ks.get(id)?.name)
  // Einzelpol: Stromkreis des Einzel-LS (eigener Name oder gespeiste Abgänge) plus Phase, z. B. „Herd L1“
  return `${bezeichnung(n, ks.get(basis)?.name)} ${ks.get(id)?.phase ?? ''}`.trim()
}

/** Geräte eines Schranks für die Listen der Mappe, in Einbaureihenfolge */
export function mappenListen(p: Projekt, a: Analyse, s: Schrank): MappenListen {
  const ks = komponentenMap(p)
  const out: MappenListen = { verteiler: [], zaehler: [] }
  for (const e of sortierteBelegung(s)) {
    const k = e.id ? ks.get(e.id) : undefined
    const o = ortLesen(e.ort)
    if (!k || !o || !ortGueltig(s, o)) continue
    const z = zeilen(s.felder[o.seg - 1], s)[o.zeile - 1]
    const def = typDef(k.typ)
    const imVerteiler = z?.bereich === 'block'
    if (imVerteiler && !def.bedienbar) continue
    // Einzelpol (FC2.1): Stromkreis und FI vom Einzel-LS FC2
    const n = a.knoten.get(planId(ks, k.id))
    let fi = ''
    if (!FI_TYPEN.has(k.typ)) for (let v = n?.eltern; v; v = v.eltern) if (FI_TYPEN.has(v.k.typ)) { fi = v.bmk; break }
    const zeile: MappenZeile = {
      ort: ortVoll(s, o),
      reihe: `${s.nr}-${o.seg}:${o.zeile}`,
      bereich: z?.name ?? '',
      platz: z?.art === 'platz' ? `Platz ${o.teil}` : `TE ${o.teil}`,
      bmk: n && n.k.id === k.id ? n.bmk : `-${k.id}`,
      geraet: def.label,
      kenndaten: def.kurz?.({ ...standardParams(k.typ), ...(k.params ?? {}) }) ?? '',
      bezeichnung: stromkreisName(a, ks, k.id),
      fi,
      selbstFi: FI_TYPEN.has(k.typ),
    }
    ;(imVerteiler ? out.verteiler : out.zaehler).push(zeile)
  }
  return out
}

// ---------- Gerätelisten (Hochformat) ----------

const SPALTEN: { titel: string; key: Exclude<keyof MappenZeile, 'selbstFi'>; anteil: number }[] = [
  { titel: 'Platz', key: 'platz', anteil: 0.08 },
  { titel: 'BMK', key: 'bmk', anteil: 0.09 },
  { titel: 'Gerät', key: 'geraet', anteil: 0.24 },
  // Kenndaten breit genug für „40A/30mA Typ A EV“
  { titel: 'Kenndaten', key: 'kenndaten', anteil: 0.17 },
  { titel: 'Stromkreis / Bezeichnung', key: 'bezeichnung', anteil: 0.33 },
  { titel: 'FI', key: 'fi', anteil: 0.09 },
]
const ZEILE_H = 6
const TITEL_H = 10
const ABSTAND = 6

/** Listenblätter im Hochformat: DIN A4 hoch mit Rahmen und Schriftfeld der gewählten Vorlage */
export function hochformat(v: Vorlage): Vorlage {
  return v.breite === 0 ? v : { ...v, id: `${v.id}-hoch`, label: 'DIN A4 hoch', breite: 210, hoehe: 297 }
}

function gekuerzt(t: string, g: number, w: number, fett = false): string {
  if (textBreite(t, g, fett) <= w) return t
  let n = t.length
  while (n > 1 && textBreite(t.slice(0, n) + '…', g, fett) > w) n--
  return t.slice(0, n).trimEnd() + '…'
}

/** Ein Element der Liste; die Höhe bestimmt den Seitenumbruch */
export type Posten =
  | { art: 'titel'; text: string }
  | { art: 'kopf' }
  | { art: 'gruppe'; text: string }
  | { art: 'zeile'; z: MappenZeile }
  | { art: 'leer'; text: string }
  | { art: 'abstand' }
  | { art: 'link'; url: string }

/** Kantenlänge des QR-Codes zum geteilten Plan (mm) */
export const QR_GROESSE = 30
/** Höhe des Knopfs „Shared Link“ unter dem QR-Code (mm) */
const KNOPF_H = 5.5
/** Block mit QR-Code und Link: Code, Knopf, Abstand */
const LINK_H = 3 + QR_GROESSE + 2 + KNOPF_H + ABSTAND
const hoehe = (p: Posten) => (p.art === 'titel' ? TITEL_H : p.art === 'abstand' ? ABSTAND : p.art === 'link' ? LINK_H : ZEILE_H)

/** Abschnitt: Überschrift, Spaltenkopf, je Zeile im Schrank eine Gruppe mit ihren Geräten von links nach rechts */
export function abschnitt(titel: string, zeilen: MappenZeile[], leer: string): Posten[] {
  const out: Posten[] = [{ art: 'titel', text: titel }, { art: 'kopf' }]
  if (!zeilen.length) return [...out, { art: 'leer', text: leer }]
  let reihe = ''
  for (const z of zeilen) {
    if (z.reihe !== reihe) {
      reihe = z.reihe
      out.push({ art: 'gruppe', text: `Reihe ${z.reihe} · ${z.bereich}` })
    }
    out.push({ art: 'zeile', z })
  }
  return out
}

/** Posten auf Seiten verteilen; auf Folgeseiten Überschrift, Spaltenkopf und Gruppe wiederholen */
export function umbrechen(posten: Posten[], hoeheSeite: number): Posten[][] {
  const seiten: Posten[][] = [[]]
  let y = 0, titel = '', gruppe = ''
  const neu = () => {
    seiten.push([])
    y = 0
    const kopf: Posten[] = [{ art: 'titel', text: `${titel} (Fortsetzung)` }, { art: 'kopf' }]
    if (gruppe) kopf.push({ art: 'gruppe', text: `${gruppe} (Fortsetzung)` })
    for (const k of kopf) { seiten[seiten.length - 1].push(k); y += hoehe(k) }
  }
  posten.forEach((p, i) => {
    if (p.art === 'titel') { titel = p.text; gruppe = '' }
    if (p.art === 'gruppe') gruppe = p.text
    // Überschrift, Kopf und Gruppe nicht allein am Seitenende stehen lassen
    let block = hoehe(p)
    for (let j = i; ['titel', 'kopf', 'gruppe'].includes(posten[j]?.art) && j + 1 < posten.length; j++) block += hoehe(posten[j + 1])
    if (p.art === 'abstand' && y + block > hoeheSeite) return
    if (y + block > hoeheSeite && y > 0) {
      if (p.art === 'titel') {
        // neuer Abschnitt: frische Seite, keine Fortsetzungsköpfe
        seiten.push([])
        y = 0
      } else if (p.art === 'gruppe') {
        // die Gruppe folgt selbst, daher nur Überschrift und Spaltenkopf wiederholen
        const g = gruppe
        gruppe = ''
        neu()
        gruppe = g
      } else neu()
    }
    seiten[seiten.length - 1].push(p)
    y += hoehe(p)
  })
  return seiten
}

/** Grüner Haken (als Pfad, damit er auch im PDF ohne Sonderzeichen erscheint) */
function haken(s: Svg, x: number, y: number) {
  s.pfad(`M ${x + 0.3} ${y + 3.1} L ${x + 1.5} ${y + 4.4} L ${x + 3.8} ${y + 1.5}`, { farbe: '#16a34a', breite: 0.55 })
}

/** Lange Texte an Wortgrenzen (bzw. hart) auf Zeilen der Breite w umbrechen */
function zeilenUmbruch(t: string, g: number, w: number): string[] {
  const out: string[] = []
  let z = ''
  for (const wort of t.split(' ')) {
    const neu = z ? `${z} ${wort}` : wort
    if (textBreite(neu, g) <= w || !z) z = neu
    else { out.push(z); z = wort }
    while (textBreite(z, g) > w && z.length > 1) {
      let n = z.length
      while (n > 1 && textBreite(z.slice(0, n), g) > w) n--
      out.push(z.slice(0, n))
      z = z.slice(n)
    }
  }
  if (z) out.push(z)
  return out
}

/** Geteilter Plan: Hinweis links, rechts QR-Code mit dem Knopf „Shared Link“ in derselben Breite darunter */
function zeichneLink(s: Svg, x: number, y: number, w: number, url: string) {
  const qx = x + w - QR_GROESSE
  s.text(x, y + 6, 'Plan online', { groesse: 4, fett: true })
  const tw = w - QR_GROESSE - 8
  let yy = y + 12
  for (const z of zeilenUmbruch('Diesen Plan gibt es auch online: QR-Code scannen oder auf „Shared Link“ klicken. Zum Ansehen ist kein Konto nötig.', 2.8, tw)) {
    s.text(x, yy, z, { groesse: 2.8 })
    yy += 4
  }
  yy += 1.5
  for (const z of zeilenUmbruch(url, 2.3, tw)) {
    s.text(x, yy, z, { groesse: 2.3, farbe: '#555' })
    yy += 3.2
  }
  const inhalt = new Svg()
  // Ruhezone (4 Module) liegt außen; oben etwas Luft, damit sie nicht in den Rahmen ragt
  const qy = y + 3
  zeichneQr(inhalt, qx, qy, QR_GROESSE, url)
  const ky = qy + QR_GROESSE + 2
  inhalt.rechteck(qx, ky, QR_GROESSE, KNOPF_H, { fuellung: '#e8f0fe', farbe: '#1a56db', breite: 0.3 })
  inhalt.text(qx + QR_GROESSE / 2, ky + KNOPF_H / 2 + 1.1, 'Shared Link', { groesse: 3.2, fett: true, anker: 'middle', farbe: '#1a56db' })
  verweis(s, url, inhalt, qx, qy, QR_GROESSE, QR_GROESSE + 2 + KNOPF_H)
}

function zeichneListe(s: Svg, x: number, y: number, w: number, posten: Posten[]) {
  const breiten = SPALTEN.map((c) => c.anteil * w)
  let yy = y
  let tabStart = 0
  const linien = (bis: number) => {
    let xx = x
    breiten.slice(0, -1).forEach((b) => { xx += b; s.linie(xx, tabStart, xx, bis, { breite: 0.2 }) })
  }
  for (const p of posten) {
    if (p.art === 'link') {
      zeichneLink(s, x, yy, w, p.url)
    } else if (p.art === 'titel') {
      s.text(x, yy + 6, p.text, { groesse: 4, fett: true })
    } else if (p.art === 'kopf') {
      s.rechteck(x, yy, w, ZEILE_H, { breite: 0.35, fuellung: '#eef2f6' })
      let xx = x
      SPALTEN.forEach((c, i) => { s.text(xx + 1.5, yy + 4.1, c.titel, { groesse: 2.5, fett: true }); xx += breiten[i] })
    } else if (p.art === 'gruppe') {
      s.rechteck(x, yy, w, ZEILE_H, { breite: 0.3, fuellung: '#dfe6ee' })
      s.text(x + 1.5, yy + 4.1, p.text, { groesse: 2.6, fett: true })
    } else if (p.art === 'leer') {
      s.text(x + 1.5, yy + 4.1, p.text, { groesse: 2.5, farbe: '#666' })
    } else if (p.art === 'zeile') {
      s.rechteck(x, yy, w, ZEILE_H, { breite: 0.2, fuellung: 'none' })
      let xx = x
      SPALTEN.forEach((c, i) => {
        if (c.key === 'fi' && p.z.selbstFi) haken(s, xx + 1.5, yy)
        else s.text(xx + 1.5, yy + 4.1, gekuerzt(p.z[c.key], 2.5, breiten[i] - 3, c.key === 'bmk'), { groesse: 2.5, fett: c.key === 'bmk' })
        xx += breiten[i]
      })
      linien(yy + ZEILE_H)
      tabStart = yy + ZEILE_H
    }
    if (p.art === 'kopf' || p.art === 'gruppe') {
      if (p.art === 'kopf') { tabStart = yy; linien(yy + ZEILE_H) }
      tabStart = yy + ZEILE_H
    }
    yy += hoehe(p)
  }
}

/** Gerätelisten als Blätter im Hochformat: Verteilerfeld, beim Zählerschrank darunter das Zählerfeld */
function listenSeiten(p: Projekt, s: Schrank, l: MappenListen, vorlage: Vorlage, logo?: BlattLogo): Seite[] {
  const v = hochformat(vorlage)
  const frei = v.breite === 0
  const fl = frei ? { x: 5, y: 5, w: 170, h: Infinity } : zeichenflaeche(v)
  const posten: Posten[] = p.gist ? [{ art: 'link', url: p.gist }] : []
  posten.push(...abschnitt(`Bedienbare Geräte im Verteilerfeld – ${schrankTitel(s)}`, l.verteiler, 'Keine bedienbaren Geräte im Verteilerfeld eingebaut.'))
  if (s.art === 'zaehlerschrank') posten.push({ art: 'abstand' }, ...abschnitt(`Geräte im Zählerfeld – ${schrankTitel(s)}`, l.zaehler, 'Keine Geräte im Zählerfeld eingebaut.'))
  return umbrechen(posten, fl.h).map((seite) => (nr: number, gesamt: number) =>
    blatt(p, v, `Geräteliste ${schrankTitel(s)}`, nr, gesamt, logo, fl.w, seite.reduce((a, x) => a + hoehe(x), 0), (svg) => zeichneListe(svg, fl.x, fl.y, fl.w, seite)))
}

// ---------- Mappen ----------

/** Projekt für die Mappen: Unterverteilungen mit eigenem Schrank stehen immer auf eigenen Blättern */
function mappenProjekt(p: Projekt): Projekt {
  const uvs = new Set((p.schraenke ?? []).filter((s) => s.art === 'verteiler' && s.uv).map((s) => s.uv!))
  if (!uvs.size) return p
  return { ...p, komponenten: p.komponenten.map((k) => (uvs.has(k.id) && k.typ === 'unterverteilung' ? { ...k, params: { ...k.params, eigenesBlatt: true } } : k)) }
}

/** Unterverteilung eines Verteilers, wenn es sie im Plan gibt */
export function mappenUv(a: Analyse, s: Schrank): Knoten | undefined {
  const n = s.art === 'verteiler' && s.uv ? a.knoten.get(s.uv) : undefined
  return n?.k.typ === 'unterverteilung' ? n : undefined
}

const nachfahr = (n: Knoten, von: Knoten): boolean => { for (let x: Knoten | undefined = n; x; x = x.eltern) if (x === von) return true; return false }

interface Aufbau {
  projekt: Projekt
  analyse: Analyse
  /** je Modus: Blätter des ganzen Plans (Index) je Schrank */
  blaetter: Map<Modus, Map<number, number[]>>
  listen: Map<number, Seite[]>
}

function aufbau(p: Projekt, o: MappenOptionen): Aufbau {
  const projekt = mappenProjekt(p)
  const analyse = analysiere(projekt)
  const listen = new Map<number, Seite[]>()
  for (const s of p.schraenke ?? []) listen.set(s.nr, listenSeiten(projekt, s, mappenListen(projekt, analyse, s), o.vorlage, o.logo))
  const blaetter = new Map<Modus, Map<number, number[]>>()
  for (const m of o.modi) {
    // immer „Einspeisung links“: nur dort stehen Unterverteilungen auf eigenen Blättern
    const teile = blattTeilung(analyse, { anordnung: 'hager', maxAbgaenge: o.maxAbgaenge })
    const je = new Map<number, number[]>()
    for (const s of p.schraenke ?? []) {
      if (s.art === 'zaehlerschrank') { je.set(s.nr, teile.map((_, i) => i)); continue }
      const uv = mappenUv(analyse, s)
      const idx: number[] = []
      if (uv && teile.length > 1) teile.forEach((t, i) => {
        const f = t.bezug?.fortsetzung ? analyse.knoten.get(t.bezug.fortsetzung) : undefined
        if (f && nachfahr(f, uv)) idx.push(i)
      })
      je.set(s.nr, idx)
    }
    blaetter.set(m, je)
  }
  return { projekt, analyse, blaetter, listen }
}

/** Blattnummer in der Mappe eines Schranks für ein Blatt des ganzen Plans (undefined: nicht in der Mappe) */
function mappenNr(x: Aufbau, o: MappenOptionen, nr: number, m: Modus, idx: number): number | undefined {
  let n = x.listen.get(nr)?.length ?? 0
  for (const mm of o.modi) {
    const liste = x.blaetter.get(mm)?.get(nr) ?? []
    if (mm === m) { const i = liste.indexOf(idx); return i < 0 ? undefined : n + i + 1 }
    n += liste.length
  }
  return undefined
}

/** Schrank, in dem eine Komponente sitzt; sonst der ihrer speisenden Komponente */
function schrankVon(x: Aufbau, id: string): Schrank | undefined {
  for (let n = x.analyse.knoten.get(id); n; n = n.eltern) {
    const f = fundort(x.projekt, n.k.id)
    if (f) return f.schrank
  }
  return undefined
}

function mappeAus(x: Aufbau, o: MappenOptionen, s: Schrank): Blatt[] {
  const seiten: ((nr: number, gesamt: number) => Blatt)[] = [...(x.listen.get(s.nr) ?? [])]
  const zaehlerschrank = (x.projekt.schraenke ?? []).find((t) => t.art === 'zaehlerschrank')
  for (const m of o.modi) {
    const idx = x.blaetter.get(m)?.get(s.nr) ?? []
    if (!idx.length) continue
    const text: VerweisText = (z, pq) => {
      const i = z.blatt - 1
      const hier = mappenNr(x, o, s.nr, m, i)
      if (hier !== undefined) return `S.${hier}${pq ? '-' + pq : ''}`
      // Blatt einer anderen Mappe: Schrank der Gegenstelle, sonst der Zählerschrank (ganzer Plan)
      for (const t of [schrankVon(x, z.id), zaehlerschrank]) {
        if (!t || t.nr === s.nr) continue
        const dort = mappenNr(x, o, t.nr, m, i)
        if (dort !== undefined) return `+${t.nr} S.${dort}${pq ? '-' + pq : ''}`
      }
      // kein Blatt einer Mappe gefunden: nur einen anderen Schrank nennen, nie den eigenen
      const t = schrankVon(x, z.id)
      return t && t.nr !== s.nr ? `+${t.nr}` : ''
    }
    const opt = { modus: m, farbig: o.farbig, netz: x.projekt.netz, anordnung: 'hager' as const, tabelle: o.tabelle, maxAbgaenge: o.maxAbgaenge, daten: x.projekt.datenverbindungen, pa: x.projekt.potentialausgleich, schraenke: x.projekt.schraenke }
    const plaene = zeichnePlaene(x.analyse, opt, 1, o.vorlage, text)
    for (const i of idx) seiten.push((nr, gesamt) => erzeugeBlatt(plaene[i], x.projekt, m, o.vorlage, nr, gesamt, o.farbig, o.logo, schrankTitel(s)))
  }
  return seiten.map((f, i) => f(i + 1, seiten.length))
}

/** Dokumentationsmappe eines Schranks */
export function mappe(p: Projekt, nr: number, o: MappenOptionen): Blatt[] {
  const s = (p.schraenke ?? []).find((t) => t.nr === nr)
  return s ? mappeAus(aufbau(p, o), o, s) : []
}

/** Mappen aller Schränke (nach Schranknummer) */
export function alleMappen(p: Projekt, o: MappenOptionen): { schrank: Schrank; blaetter: Blatt[] }[] {
  const x = aufbau(p, o)
  return [...(p.schraenke ?? [])].sort((a, b) => a.nr - b.nr).map((s) => ({ schrank: s, blaetter: mappeAus(x, o, s) }))
}
