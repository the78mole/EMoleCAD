import { analysiere, type Analyse, type Knoten } from '../model/analyse'
import { typDef } from '../model/library'
import { fundort, komponentenMap, ortLesen, ortGueltig, ortVoll, sortierteBelegung, zeilen } from '../model/schrank'
import type { Projekt, Schrank } from '../model/types'
import { blattTeilung, zeichnePlaene, type VerweisText } from './blaetter'
import { erzeugeBlatt, zeichenflaeche, type Blatt, type BlattLogo, type Vorlage } from './blatt'
import type { Modus } from './render'
import { blatt, schrankTitel, type Seite } from './schrankBlatt'
import { textBreite, type Svg } from './svg'

/**
 * Dokumentationsmappe je Schrank: zuerst die Liste der bedienbaren Geräte im Verteilerfeld, dann
 * (beim Zählerschrank) alle Geräte im Zählerfeld, danach die Pläne. Der Zählerschrank bekommt den
 * ganzen Plan, ein Verteiler nur den Teil ab seiner Unterverteilung (`uv`) samt untergeordneten
 * Verteilungen. Querverweise auf Blätter außerhalb der Mappe nennen den Schrank („+1 S.2-B3“).
 */

export interface MappenZeile {
  /** Ort im Schrank, z. B. 1-2:3:5 */
  ort: string
  bmk: string
  geraet: string
  kenndaten: string
  /** Stromkreis bzw. Bezeichnung */
  bezeichnung: string
  /** Vorgeschalteter FI (BMK) */
  fi: string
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
    const n = a.knoten.get(k.id)
    let fi = ''
    if (!FI_TYPEN.has(k.typ)) for (let v = n?.eltern; v; v = v.eltern) if (FI_TYPEN.has(v.k.typ)) { fi = v.bmk; break }
    const zeile: MappenZeile = {
      ort: ortVoll(s, o),
      bmk: n?.bmk ?? `-${k.id}`,
      geraet: def.label,
      kenndaten: def.kurz?.(k.params ?? {}) ?? '',
      bezeichnung: bezeichnung(n, k.name),
      fi,
    }
    ;(imVerteiler ? out.verteiler : out.zaehler).push(zeile)
  }
  return out
}

// ---------- Tabellenblätter ----------

const SPALTEN: { titel: string; key: keyof MappenZeile; anteil: number }[] = [
  { titel: 'Ort', key: 'ort', anteil: 0.1 },
  { titel: 'BMK', key: 'bmk', anteil: 0.08 },
  { titel: 'Gerät', key: 'geraet', anteil: 0.22 },
  { titel: 'Kenndaten', key: 'kenndaten', anteil: 0.14 },
  { titel: 'Stromkreis / Bezeichnung', key: 'bezeichnung', anteil: 0.38 },
  { titel: 'FI', key: 'fi', anteil: 0.08 },
]
const ZEILE_H = 6
const KOPF_H = 12

function gekuerzt(t: string, g: number, w: number, fett = false): string {
  if (textBreite(t, g, fett) <= w) return t
  let n = t.length
  while (n > 1 && textBreite(t.slice(0, n) + '…', g, fett) > w) n--
  return t.slice(0, n).trimEnd() + '…'
}

function tabelle(s: Svg, x: number, y: number, w: number, ueberschrift: string, zeilen: MappenZeile[], leer: string) {
  s.text(x, y + 5, ueberschrift, { groesse: 4, fett: true })
  let yy = y + KOPF_H
  const breiten = SPALTEN.map((c) => c.anteil * w)
  const kopf = () => {
    s.rechteck(x, yy, w, ZEILE_H, { breite: 0.35, fuellung: '#eef2f6' })
    let xx = x
    SPALTEN.forEach((c, i) => { s.text(xx + 1.5, yy + 4.1, c.titel, { groesse: 2.5, fett: true }); xx += breiten[i] })
    yy += ZEILE_H
  }
  kopf()
  if (!zeilen.length) {
    s.text(x + 1.5, yy + 4.1, leer, { groesse: 2.5, farbe: '#666' })
    return
  }
  for (const z of zeilen) {
    s.rechteck(x, yy, w, ZEILE_H, { breite: 0.2, fuellung: 'none' })
    let xx = x
    SPALTEN.forEach((c, i) => {
      s.text(xx + 1.5, yy + 4.1, gekuerzt(z[c.key], 2.5, breiten[i] - 3, c.key === 'bmk'), { groesse: 2.5, fett: c.key === 'bmk' })
      xx += breiten[i]
    })
    yy += ZEILE_H
  }
  // senkrechte Trennlinien
  let xx = x
  breiten.slice(0, -1).forEach((b) => { xx += b; s.linie(xx, y + KOPF_H, xx, yy, { breite: 0.2 }) })
}

/** Listen als Blätter; lange Listen gehen auf weiteren Blättern weiter */
function listenSeiten(p: Projekt, s: Schrank, l: MappenListen, v: Vorlage, logo?: BlattLogo): Seite[] {
  const frei = v.breite === 0
  const fl = frei ? { x: 5, y: 5, w: 260, h: Infinity } : zeichenflaeche(v)
  const jeBlatt = Math.max(1, Math.floor((fl.h - KOPF_H - ZEILE_H) / ZEILE_H))
  const seiten: Seite[] = []
  const teile = (kurz: string, titel: string, zeilen: MappenZeile[], leer: string) => {
    for (let i = 0; i === 0 || i < zeilen.length; i += jeBlatt) {
      const stueck = zeilen.slice(i, i + jeBlatt)
      const t = i ? `${titel} (Fortsetzung)` : titel
      seiten.push((nr, gesamt) => blatt(p, v, `${kurz} ${schrankTitel(s)}`, nr, gesamt, logo, fl.w, KOPF_H + (stueck.length + 1) * ZEILE_H, (svg) => tabelle(svg, fl.x, fl.y, fl.w, t, stueck, leer)))
    }
  }
  teile('Geräteliste Verteilerfeld', `Bedienbare Geräte im Verteilerfeld – ${schrankTitel(s)}`, l.verteiler, 'Keine bedienbaren Geräte im Verteilerfeld eingebaut.')
  if (s.art === 'zaehlerschrank') teile('Geräteliste Zählerfeld', `Geräte im Zählerfeld – ${schrankTitel(s)}`, l.zaehler, 'Keine Geräte im Zählerfeld eingebaut.')
  return seiten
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
