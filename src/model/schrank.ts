import type { Belegung, Block, Feld, Komponente, NpeLage, Projekt, Schrank } from './types'

/** Schrankbelegung: Geometrie der Felder (Segmente), Prüfung und Änderung der Belegung.
 *  Koordinate eines Platzes: "<Schrank>-<Segment>:<Zeile>:<Teilung>". Zeilen werden je Segment von oben
 *  über alle Bereiche (Aufsatz, AAR, Zählerplätze, NAR bzw. Blöcke und APZ) durchgezählt. Maße in mm. */

/** Teilungseinheit (Rastermaß) in mm; die Geräte selbst sind je TE 17,5 mm breit, der Rest ist Luft */
export const TE = 18
/** Tatsächliche Gerätebreite je TE (mm) */
export const TE_GERAET = 17.5
/** Höhe einer N/PE-Klemmleiste im Verteilerfeld (zählt nicht als Zeile) */
export const NPE_HOEHE = 50
/** Teilungseinheiten je Reihe im Zählerschrank (Feldbreite 250 mm) */
export const TE_ZAEHLERSCHRANK = 12

export type ZeilenArt = 'reihe' | 'platz' | 'leer'
export type Bereich = 'aufsatz' | 'aar' | 'rfz' | 'zaehlerfeld' | 'nar' | 'block' | 'apz' | 'leer'

export interface Zeile {
  art: ZeilenArt
  bereich: Bereich
  /** Beschriftung des Bereichs */
  name: string
  /** Höhe in mm */
  h: number
  /** Erste Zeile eines Bereichs bzw. Blocks */
  beginn?: boolean
  /** NAR: Sammelschienen statt Hutschiene */
  sammelschiene?: boolean
  /** NAR ohne Tragschiene: Geräte frei auf der Montageplatte (z. B. NH-Sicherungsunterteile) */
  frei?: boolean
  /** N/PE-Leiste oben/unten in dieser Zeile (Höhe in mm) */
  npeOben?: number
  npeUnten?: number
  /** Zählerplätze: Bauform und Anzahl Plätze (Dreipunkt: 1 = Zähler, 2 und 3 = Zählerbauch) */
  platz?: 'ehz' | 'dreipunkt'
  plaetze?: number
  /** Stabiler Schlüssel, um Belegungen beim Umbau eines Felds mitzunehmen */
  schluessel: string
}

export interface Ort { seg: number; zeile: number; teil: number }

export function ortLesen(t: string): Ort | undefined {
  const m = /^\s*(\d+)\s*:\s*(\d+)\s*:\s*(\d+)\s*$/.exec(t)
  if (!m) return undefined
  const [seg, zeile, teil] = [Number(m[1]), Number(m[2]), Number(m[3])]
  return seg >= 1 && zeile >= 1 && teil >= 1 ? { seg, zeile, teil } : undefined
}
export const ortText = (o: Ort) => `${o.seg}:${o.zeile}:${o.teil}`
export const ortVoll = (s: Schrank, o: Ort | string) => `${s.nr}-${typeof o === 'string' ? o : ortText(o)}`

export function teJeReihe(s: Schrank): number {
  return s.art === 'verteiler' ? Math.max(1, Math.min(48, s.te ?? 12)) : TE_ZAEHLERSCHRANK
}

/** Standardfelder eines neuen Schranks */
export function neuerSchrank(nr: number, art: Schrank['art']): Schrank {
  return art === 'verteiler'
    ? { nr, name: 'Verteiler', art, felder: [{ vorlage: 'verteiler', bloecke: [{ reihen: 4, npe: 'oben' }] }] }
    : { nr, name: 'Zählerschrank', art, felder: [{ vorlage: 'ehz' }, { vorlage: 'verteiler', apz: true, bloecke: [{ reihen: 3, npe: 'oben' }, { reihen: 2, npe: 'oben' }] }] }
}

/** Zählerfeld mit Verteilerblöcken statt AAR (ältere Schränke: Hutschienen und N/PE-Klemmen über dem Zählerplatz) */
export const mitVerteilerbloecken = (f: Feld) => f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && !!f.bloecke?.length
/** Mindesthöhe einer Reihe in Verteilerblöcken über dem Zählerplatz (mm) */
const BLOCK_REIHE_MIN = 125
/** Höhe der Verteilerblöcke über dem Zählerplatz: mindestens so hoch wie ein AAR (300 mm), bei vielen Reihen höher */
function blockbereichHoehe(bl: Block[]): number {
  const n = bl.reduce((a, b) => a + b.reihen, 0)
  const np = bl.filter((b) => !b.leer && b.npe !== 'keine').length
  return Math.max(300, n * BLOCK_REIHE_MIN + np * NPE_HOEHE)
}
/** Höhe des anlagenseitigen Anschlussraums (mm); ohne AAR (ältere Schränke) entfällt er, Verteilerblöcke ersetzen ihn */
const aarHoehe = (f: Feld) => (mitVerteilerbloecken(f) ? blockbereichHoehe(f.bloecke!) : f.aar === 0 ? 0 : 300)
/** Grundhöhe eines Zählerfelds ohne Aufsatz (mm) */
const feldHoehe = (f: Feld) => (f.vorlage === 'dreipunkt-2' ? 1050 : 750) + aarHoehe(f)
/** Höhe von Verteiler- und Leerfeldern im Zählerschrank: so hoch wie das höchste Zählerfeld (Standard 1050 mm) */
function schrankHoehe(s: Schrank): number {
  const hs = s.felder.filter((x) => x.vorlage !== 'verteiler' && x.vorlage !== 'leer').map(feldHoehe)
  return hs.length ? Math.max(...hs) : 1050
}

/** Zeilen der Blöcke (Verteilerfeld bzw. Verteilerblöcke über dem Zählerplatz) bei Gesamthöhe `hoch` */
function blockZeilen(bl: Block[], hoch: number, blockIds: string[] | undefined, name: string): Zeile[] {
  const z: Zeile[] = []
  const n = bl.reduce((a, b) => a + b.reihen, 0)
  const np = bl.filter((b) => !b.leer && b.npe !== 'keine').length
  const rh = (hoch - np * NPE_HOEHE) / n
  bl.forEach((b, bi) => {
    const bid = blockIds?.[bi] ?? String(bi)
    // leerer Block: eine Zeile ohne Hutschienen, so hoch wie seine Reihen
    if (b.leer) { z.push({ art: 'leer', bereich: 'block', name: `${name} ${bi + 1} · leer`, h: rh * b.reihen, schluessel: `B${bid}:leer`, beginn: true }); return }
    for (let j = 0; j < b.reihen; j++) {
      const oben = b.npe === 'oben' && j === 0
      const unten = b.npe === 'unten' && j === b.reihen - 1
      const r: Zeile = { art: 'reihe', bereich: 'block', name: `${name} ${bi + 1}`, h: rh + (oben || unten ? NPE_HOEHE : 0), schluessel: `B${bid}:${j}`, beginn: j === 0 }
      if (oben) r.npeOben = NPE_HOEHE
      if (unten) r.npeUnten = NPE_HOEHE
      z.push(r)
    }
  })
  return z
}

/**
 * Zeilen eines Felds von oben nach unten. `blockIds` gibt stabile Schlüssel der Blöcke vor (Standard: Index),
 * damit beim Entfernen eines Blocks die Belegung der übrigen Blöcke erhalten bleibt.
 */
export function zeilen(f: Feld, s: Schrank, blockIds?: string[]): Zeile[] {
  const z: Zeile[] = []
  const reihe = (bereich: Bereich, name: string, h: number, schluessel: string, beginn = false): Zeile => ({ art: 'reihe', bereich, name, h, schluessel, beginn })
  if (f.aufsatz && s.art === 'zaehlerschrank') z.push(reihe('aufsatz', 'Aufsatz', 150, 'A0', true), reihe('aufsatz', 'Aufsatz', 150, 'A1'))
  if (f.vorlage === 'verteiler') {
    const bl = f.bloecke?.length ? f.bloecke : [{ reihen: 4, npe: 'oben' as NpeLage }]
    const apz = s.art === 'zaehlerschrank' && f.apz ? 300 : 0
    const n = bl.reduce((a, b) => a + b.reihen, 0)
    const np = bl.filter((b) => !b.leer && b.npe !== 'keine').length
    const hoch = s.art === 'verteiler' ? n * 150 + np * NPE_HOEHE : schrankHoehe(s) - apz
    z.push(...blockZeilen(bl, hoch, blockIds, 'Block'))
    if (apz) z.push(reihe('apz', 'APZ', 150, 'P0', true), reihe('apz', 'APZ', 150, 'P1'))
    return z
  }
  if (f.vorlage === 'leer') {
    z.push({ art: 'leer', bereich: 'leer', name: 'Leerfeld', h: s.art === 'zaehlerschrank' ? schrankHoehe(s) : 1050, schluessel: 'L', beginn: true })
    return z
  }
  // ältere Schränke: Verteilerblöcke (Hutschienen, N/PE-Klemmen) statt AAR über dem Zählerplatz
  if (mitVerteilerbloecken(f)) z.push(...blockZeilen(f.bloecke!, aarHoehe(f), blockIds, 'Verteilerblock'))
  const aar = mitVerteilerbloecken(f) ? 0 : f.aar ?? 2
  for (let i = 0; i < aar; i++) z.push(reihe('aar', 'AAR', aarHoehe(f) / aar, `R${i}`, i === 0))
  if (f.vorlage === 'ehz') {
    z.push(reihe('rfz', 'RfZ', 150, 'RfZ', true))
    z.push({ art: 'platz', bereich: 'zaehlerfeld', name: 'Zählerfeld', platz: 'ehz', plaetze: 2, h: 300, schluessel: 'Z0', beginn: true })
  } else if (f.vorlage === 'dreipunkt') {
    z.push({ art: 'platz', bereich: 'zaehlerfeld', name: 'Zählerfeld', platz: 'dreipunkt', plaetze: 3, h: 450, schluessel: 'Z0', beginn: true })
  } else {
    z.push({ art: 'platz', bereich: 'zaehlerfeld', name: 'Zählerfeld', platz: 'dreipunkt', plaetze: 3, h: 375, schluessel: 'Z0', beginn: true })
    z.push({ art: 'platz', bereich: 'zaehlerfeld', name: 'Zählerfeld', platz: 'dreipunkt', plaetze: 3, h: 375, schluessel: 'Z1' })
  }
  const nar = f.nar ?? 'sammelschiene'
  if (nar === 'hutschiene') z.push(reihe('nar', 'NAR · Hutschiene', 300, 'N', true))
  else if (nar === 'frei') z.push({ ...reihe('nar', 'NAR · frei', 300, 'N', true), frei: true })
  else z.push({ ...reihe('nar', 'NAR · Sammelschienen', 300, 'N', true), sammelschiene: true })
  return z
}

export interface Platz {
  p: number
  /** zaehler: Zählerplatz (eHZ oder Dreipunkt); bauch: Raum im Bauch eines Dreipunktzählers */
  art: 'zaehler' | 'bauch'
  /** Lage und Größe in mm ab linkem Feldrand bzw. Zeilenoberkante */
  l: number
  t: number
  w: number
  h: number
}

/**
 * Plätze einer Platz-Zeile. eHZ: zwei Zählerplätze. Dreipunkt: Platz 1 = Zähler, Plätze 2 und 3 = Zählerbauch
 * (kurze Hutschiene unter dem Zähler, z. B. für SMGW oder Steuerbox). Ein Platz ohne Zähler nimmt auch andere
 * Geräte auf (in der Praxis kurze Hutschienen), etwa einen Rundsteuerempfänger.
 */
export function plaetze(z: Zeile): Platz[] {
  if (z.art !== 'platz') return []
  if (z.platz === 'ehz') {
    const t = (z.h - 200) / 2
    return [{ p: 1, art: 'zaehler', l: 20, t, w: 100, h: 200 }, { p: 2, art: 'zaehler', l: 130, t, w: 100, h: 200 }]
  }
  const bh = z.h >= 450 ? 120 : 90
  const mh = z.h - 35 - bh
  const bt = 15 + mh + 10
  return [
    { p: 1, art: 'zaehler', l: 35, t: 15, w: 180, h: mh },
    { p: 2, art: 'bauch', l: 35, t: bt, w: 87, h: bh },
    { p: 3, art: 'bauch', l: 128, t: bt, w: 87, h: bh },
  ]
}

/** Randabstand der kurzen Hutschiene auf einem Zählerplatz bzw. im Zählerbauch (mm, je Seite) */
export const PLATZ_RAND = 4
/** Nutzbare Breite für Geräte auf der kurzen Hutschiene eines Platzes */
export const platzNutzbreite = (pl: Platz) => pl.w - 2 * PLATZ_RAND

/** Lage und Größe eines Platzes p in einer Platz-Zeile (Platz 1, wenn es p nicht gibt) */
export function platzMass(z: Zeile, p: number): Platz {
  const alle = plaetze(z)
  return alle.find((x) => x.p === p) ?? alle[0] ?? { p, art: 'zaehler', l: 0, t: 0, w: 0, h: 0 }
}

/** Abstand der Hutschiene vom linken Feldrand (mm) */
export const FELD_RAND = (250 - TE_ZAEHLERSCHRANK * TE) / 2

// ---------- Geräte ----------

/** Typen, die in einen Schrank eingebaut werden können */
export const EINBAU_TYPEN = new Set(['hlak', 'zaehler', 'stromwandler', 'sls', 'trennschalter', 'lastumschalter', 'schuetz', 'sicherung', 'rcd', 'ls', 'rcbo', 'spd', 'steuerbox', 'smgw', 'messumformer', 'fernwirk', 'klemmleiste', 'stromstoss', 'treppenlicht', 'uebergabe14a', 'rj45_14a', 'rj45', 'klingeltrafo', 'schranksteckdose'])

export const einbaubar = (k: Komponente) => EINBAU_TYPEN.has(k.typ)

const zahl = (v: unknown, d: number) => {
  const x = parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(x) ? x : d
}

/** Zähler: Bauform (eHZ-Platz, Dreipunkt-Platz oder Hutschiene) */
export function bauform(k: Komponente): 'ehz' | 'dreipunkt' | 'hutschiene' {
  const b = String(k.params?.bauform ?? 'ehz')
  return b === 'dreipunkt' || b === 'hutschiene' ? b : 'ehz'
}
/** Braucht einen Zählerplatz (eHZ oder Dreipunkt) statt einer Reihe */
export const aufZaehlerplatz = (k: Komponente) => k.typ === 'zaehler' && bauform(k) !== 'hutschiene'
/** Auf der Sammelschiene nur mit Adapter */
export const mitAdapter = (k: Komponente) => ['ls', 'rcbo'].includes(k.typ)
/** NH-Sicherungsunterteil bzw. -Lasttrennschalter (Schmelzsicherung mit Bauform NH…) */
export const istNh = (k: Komponente) => k.typ === 'sicherung' && /^NH/i.test(String(k.params?.bauform ?? ''))
/** Darf direkt (ohne Adapter) auf die Sammelschienen */
const aufSammelschiene = (k: Komponente) => ['sls', 'spd'].includes(k.typ) || istNh(k)

function polzahl(k: Komponente): number {
  // FI/FI-LS: N immer geschaltet, 2- oder 4-polig (RCD standardmäßig 4-, RCBO 2-polig)
  if (k.typ === 'rcd' || k.typ === 'rcbo') return k.pole === 3 || k.pole === 4 || (!k.pole && k.typ === 'rcd') ? 4 : 2
  if (k.pole) return k.pole
  if (k.params?.pole !== undefined) return zahl(k.params.pole, 1)
  return ['sls', 'spd', 'trennschalter', 'sicherung', 'stromwandler', 'schuetz'].includes(k.typ) ? 3 : 1
}

/** Standardbreite in TE (noch zu prüfen, siehe offene Fragen) */
export function standardTe(k: Komponente): number {
  const p = polzahl(k)
  switch (k.typ) {
    case 'ls': return p
    // 4-polig regelmäßig 4 TE, 2-polig 2 TE (kompakte 1-TE-Geräte über „Breite (TE)“)
    case 'rcd': return p >= 3 ? 4 : 2
    case 'rcbo': return p >= 3 ? 4 : 2
    case 'sls': return 3
    case 'spd': return p >= 3 ? 4 : 2
    case 'hlak': return 4
    case 'zaehler': return 4
    case 'trennschalter': return p >= 3 ? 4 : 2
    case 'lastumschalter': return 6
    case 'schuetz': return p >= 3 ? 3 : 2
    case 'sicherung': return istNh(k) ? 2 * p : p
    case 'stromwandler': return 3
    case 'fernwirk': return 6
    case 'stromstoss': case 'treppenlicht': return 1
    // Phoenix TS -14A ENWG (6 Push-in-Klemmen) und RJ45-Kupplung (30,5 mm) je etwa 2 TE
    case 'uebergabe14a': case 'rj45_14a': case 'rj45': return 2
    // Klingeltrafo meist 2 TE, Hutschienen-Schutzkontaktsteckdose 2,5 TE
    case 'klingeltrafo': return 2
    case 'schranksteckdose': return 2.5
    default: return 4
  }
}

export interface KlemmenMass {
  n: number
  /** Breite je Klemme (mm) */
  kb: number
  endLinks: boolean
  endRechts: boolean
  /** Breite einer Endklemme (mm) */
  ehb: number
  /** Dicke einer Abdeckplatte (mm) */
  abb: number
  abSeite: 'links' | 'rechts' | 'keine'
  /** Klemmen (1…n), an denen eine Abdeckplatte sitzt */
  ab: number[]
  /** Bezeichnungen je Klemme */
  namen: string[]
  /** Gesamtbreite in mm */
  mm: number
}

/** Obergrenze für die Klemmenanzahl einer Leiste (mehr passt in keine Reihe) */
export const MAX_KLEMMEN = 200

/** Maße einer Klemmleiste: Klemmen + Endklemmen + Abdeckplatten (Maße auf sinnvolle Bereiche begrenzt) */
export function klemmenMass(k: Komponente): KlemmenMass {
  const p = k.params ?? {}
  const n = Math.min(MAX_KLEMMEN, Math.max(1, Math.round(zahl(p.klemmen, 7))))
  const kb = Math.min(50, Math.max(1, zahl(p.klemmenbreite, 5.2)))
  const eh = String(p.endklemmen ?? 'beide')
  const ehb = Math.min(50, Math.max(0, zahl(p.endklemmeBreite, 6)))
  const abb = Math.min(20, Math.max(0, zahl(p.abdeckplatteDicke, 2.2)))
  const abSeite = p.abdeckplatten === 'links' || p.abdeckplatten === 'keine' ? p.abdeckplatten : 'rechts'
  let ab = String(p.abdeckplattenAn ?? '').split(/[ ,;]+/).map(Number).filter((x) => Number.isInteger(x) && x >= 1 && x <= n)
  if (!ab.length) ab = [abSeite === 'links' ? 1 : n]
  if (abSeite === 'keine') ab = []
  ab = [...new Set(ab)].sort((a, b) => a - b)
  const liste = String(p.belegung ?? '').split(',').map((t) => t.trim()).filter(Boolean)
  const namen = Array.from({ length: n }, (_, i) => liste[i] ?? String(i + 1))
  const endLinks = eh === 'beide' || eh === 'links'
  const endRechts = eh === 'beide' || eh === 'rechts'
  return { n, kb, endLinks, endRechts, ehb, abb, abSeite, ab, namen, mm: n * kb + (Number(endLinks) + Number(endRechts)) * ehb + ab.length * abb }
}

/** Breite eines Geräts in TE (Klemmleisten aufgerundet) */
export function teBreite(k: Komponente): number {
  if (k.typ === 'klemmleiste') return Math.ceil(klemmenMass(k).mm / TE - 1e-9)
  const te = k.params?.te
  // auf halbe TE gerundet (z. B. Hutschienensteckdose 2,5 TE)
  return te !== undefined && te !== '' ? Math.max(1, Math.round(zahl(te, 1) * 2) / 2) : standardTe(k)
}

/** Luft je Seite (mm) zwischen Rasterbreite und Gerätekörper; Reihenklemmen sitzen bündig */
export function luftMm(k: Komponente | undefined, breite: number): number {
  return k && k.typ !== 'klemmleiste' ? (breite * (TE - TE_GERAET)) / TE / 2 : 0
}

/** Breite eines Geräts in mm (Klemmleisten genau) */
export function breiteMm(k: Komponente): number {
  return k.typ === 'klemmleiste' ? klemmenMass(k).mm : teBreite(k) * TE
}

// ---------- Belegung ----------

export type Komponenten = Map<string, Komponente>
/** 3-poliger LS, der als drei 1-polige Einzel-LS ausgeführt ist (params.einzeln), z. B. E-Herd an 5G2,5
 *  mit getrennten LS. Im Plan bleibt er ein Abgang; im Schrank wird jeder Pol als eigenes Gerät
 *  <id>.1 … <id>.3 (L1–L3) eingebaut, auch an getrennten Plätzen. */
export const istEinzelLs = (k: Komponente): boolean => k.typ === 'ls' && k.params?.einzeln === true && k.pole === 3

const PHASEN = ['L1', 'L2', 'L3'] as const

/** Erzeugte Einzelpole (zur Unterscheidung von echten Komponenten mit gleicher ID) */
const POLE = new WeakSet<Komponente>()

/** Die Einzelpole eines Einzel-LS als eigene Geräte (je 1 TE, Phase L1–L3), sonst leer */
export function einzelPole(k: Komponente): Komponente[] {
  if (!istEinzelLs(k)) return []
  return PHASEN.map((ph, i) => {
    // Breite aus der Zeit als 3-poliger LS gilt nicht für die Pole: je 1 TE
    const { te: _te, ...params } = k.params ?? {}
    const pol: Komponente = { ...k, id: `${k.id}.${i + 1}`, pole: 1, phase: ph, name: `${k.name ?? ''} ${ph}`.trim(), params: { ...params, einzeln: false } }
    POLE.add(pol)
    return pol
  })
}

/** Kennzeichen eines Einzelpols ("FC2.1") zerlegen */
export function polTeile(id: string): { basis: string; pol: number } | undefined {
  const m = /^(.+)\.([1-3])$/.exec(id)
  return m ? { basis: m[1], pol: Number(m[2]) } : undefined
}

/** Komponente im Plan zu einem Gerät im Schrank: bei Einzelpolen der Einzel-LS, sonst die ID selbst */
export function planId(ks: Komponenten, id: string): string {
  const k = ks.get(id)
  const t = polTeile(id)
  return k && POLE.has(k) && t ? t.basis : id
}

/** Einzel-LS, zu dem die ID als Einzelpol gehört (nicht, wenn es eine echte Komponente mit dieser ID gibt) */
export function einzelLsVon(p: Projekt, id: string): Komponente | undefined {
  const t = polTeile(id)
  if (!t || p.komponenten.some((k) => k.id === id)) return undefined
  const k = p.komponenten.find((x) => x.id === t.basis)
  return k && istEinzelLs(k) ? k : undefined
}

/** Einbaubare Geräte des Projekts: Einzel-LS als ihre Einzelpole */
export const einbauGeraete = (p: Projekt): Komponente[] => {
  const echt = new Set(p.komponenten.map((k) => k.id))
  return p.komponenten.flatMap((k) => (istEinzelLs(k) ? einzelPole(k).filter((x) => !echt.has(x.id)) : [k]))
}

/** Geräte nach ID, einschließlich der Einzelpole von Einzel-LS (FC2.1 …); echte Komponenten gehen vor */
export const komponentenMap = (p: Projekt): Komponenten => {
  const m: Komponenten = new Map(p.komponenten.map((k) => [k.id, k]))
  for (const k of p.komponenten) for (const x of einzelPole(k)) if (!m.has(x.id)) m.set(x.id, x)
  return m
}

/** Belegung anpassen, wenn ein LS zum Einzel-LS wird oder es nicht mehr ist:
 *  FC2 → FC2.1–FC2.3 auf den drei TE ab seinem Platz bzw. die Pole → FC2 am Platz des ersten Pols */
export function einzelUmbauen(p: Projekt, alt: Komponente, neu: Komponente): Projekt {
  const war = istEinzelLs(alt), ist = istEinzelLs(neu)
  if (war === ist || !p.schraenke) return p
  const ids = einzelPole(war ? alt : neu).map((x) => x.id)
  const schraenke = p.schraenke.map((s) => {
    if (!s.belegung?.some((e) => e.id === neu.id || (e.id && ids.includes(e.id)))) return s
    let belegung: Belegung[]
    if (ist) {
      belegung = s.belegung.flatMap((e) => {
        if (e.id !== neu.id) return [e]
        const o = ortLesen(e.ort)
        if (!o) return [e]
        return ids.map((id, i) => (e.mm !== undefined ? { ...e, id, mm: e.mm + i * TE } : { ...e, id, ort: `${o.seg}:${o.zeile}:${o.teil + i}` }))
      })
    } else {
      const erster = sortierteBelegung(s).find((e) => e.id && ids.includes(e.id))
      belegung = s.belegung.flatMap((e) => (!e.id || !ids.includes(e.id) ? [e] : e === erster ? [{ ...e, id: neu.id }] : []))
    }
    return { ...s, belegung }
  })
  return { ...p, schraenke }
}

/** Lage (mm ab Reihenanfang) und Breite (mm) eines Eintrags */
export function lageMm(e: Belegung, o: Ort): number {
  return e.mm ?? (o.teil - 1) * TE
}
export function eintragBreiteMm(e: Belegung, ks: Komponenten): number {
  const k = e.id ? ks.get(e.id) : undefined
  return k ? breiteMm(k) : Math.max(1, e.breite ?? 1) * TE
}

/** Gibt es Segment und Zeile des Orts im Schrank? */
export function ortGueltig(s: Schrank, o: Ort): boolean {
  const f = s.felder[o.seg - 1]
  const z = f ? zeilen(f, s)[o.zeile - 1] : undefined
  return !!z && z.art !== 'leer' && (z.art !== 'platz' || plaetze(z).some((x) => x.p === o.teil))
}

/** Wo ist ein Gerät eingebaut? Einträge mit ungültigem Ort zählen nicht (das Gerät erscheint wieder in der Liste). */
export function fundort(p: Projekt, id: string): { schrank: Schrank; eintrag: Belegung; ort: Ort } | undefined {
  for (const schrank of p.schraenke ?? []) for (const eintrag of schrank.belegung ?? []) {
    if (eintrag.id !== id) continue
    const ort = ortLesen(eintrag.ort)
    if (ort && ortGueltig(schrank, ort)) return { schrank, eintrag, ort }
  }
  // Einzel-LS: Ort seines ersten eingebauten Pols
  const k = p.komponenten.find((x) => x.id === id)
  if (k && istEinzelLs(k)) for (const x of einzelPole(k)) {
    const f = fundort(p, x.id)
    if (f) return f
  }
  return undefined
}

/** Prüft die Belegung aller Schränke (z. B. nach Änderungen im YAML oder an der Gerätebreite) */
export function schrankMeldungen(p: Projekt): { stufe: 'fehler' | 'warnung'; text: string; id?: string }[] {
  const out: { stufe: 'fehler' | 'warnung'; text: string; id?: string }[] = []
  const ks = komponentenMap(p)
  for (const s of p.schraenke ?? []) {
    if (!s.uv) continue
    const k = ks.get(s.uv)
    if (!k) out.push({ stufe: 'warnung', text: `Schrank ${s.nr}: Unterverteilung "${s.uv}" gibt es nicht im Plan` })
    else if (k.typ !== 'unterverteilung') out.push({ stufe: 'warnung', text: `Schrank ${s.nr}: "${s.uv}" ist keine Unterverteilung`, id: s.uv })
    const auch = (p.schraenke ?? []).filter((t) => t !== s && t.uv === s.uv && t.nr < s.nr)
    if (auch.length) out.push({ stufe: 'warnung', text: `Schrank ${s.nr}: Unterverteilung "${s.uv}" gehört schon zu Schrank ${auch.map((t) => t.nr).join(', ')}`, id: s.uv })
  }
  // Einzel-LS: alle Pole einbauen, nicht den LS als Ganzes
  const eingebaut = new Set((p.schraenke ?? []).flatMap((s) => (s.belegung ?? []).map((e) => e.id).filter(Boolean) as string[]))
  for (const k of p.komponenten) {
    if (k.typ === 'ls' && k.params?.einzeln === true && k.pole !== 3) out.push({ stufe: 'warnung', text: `${k.id}: Einzel-LS gibt es nur 3-polig (Polzahl auf 3 stellen oder Haken entfernen)`, id: k.id })
    if (!istEinzelLs(k)) continue
    if (eingebaut.has(k.id)) out.push({ stufe: 'warnung', text: `${k.id} ist als Einzel-LS ausgeführt: statt ${k.id} die Pole ${k.id}.1 bis ${k.id}.3 einbauen`, id: k.id })
    const pole = einzelPole(k).map((x) => x.id)
    const fehlt = pole.filter((x) => !eingebaut.has(x))
    if (fehlt.length && fehlt.length < pole.length) out.push({ stufe: 'warnung', text: `${k.id}: Einzel-LS ${fehlt.join(', ')} nicht eingebaut`, id: k.id })
  }
  for (const s of p.schraenke ?? []) for (const e of s.belegung ?? []) {
    const wo = `Schrank ${s.nr}, ${ortVoll(s, e.ort)}`
    const o = ortLesen(e.ort)
    if (e.id && !ks.has(e.id)) { out.push({ stufe: 'warnung', text: `${wo}: Gerät "${e.id}" gibt es nicht im Plan` }); continue }
    if (!o || !ortGueltig(s, o)) { out.push({ stufe: 'warnung', text: `${wo}: diesen Platz gibt es im Schrank nicht${e.id ? `, ${e.id} gilt als nicht eingebaut` : ''}`, id: e.id }); continue }
    const f = pruefen(s, ks, o, { id: e.id, breite: e.breite, mm: e.mm, ohne: e })
    if (f) out.push({ stufe: 'warnung', text: `${wo}: ${e.id ?? e.text ?? 'Beschriftung'} passt nicht (${f})`, id: e.id })
  }
  return out
}

/** Ergebnis des Einrastens beim Ziehen */
export interface Einrasten { teil: number; mm?: number; fehler: string; kante: boolean }

/**
 * Einrasten auf einer Reihe: Kandidaten sind das TE-Raster und die Kanten der Nachbargeräte (rechts daneben
 * bzw. links davor). Gewählt wird der nächste freie Kandidat innerhalb von 2 TE um die Mausposition
 * (Gerätemitte), Kanten werden leicht bevorzugt. `maus` in mm ab Reihenanfang.
 */
export function einrasten(s: Schrank, ks: Komponenten, seg: number, zeile: number, maus: number, was: { id?: string; breite?: number }): Einrasten {
  const k = was.id ? ks.get(was.id) : undefined
  const w = k ? breiteMm(k) : Math.max(1, was.breite ?? 1) * TE
  const teN = teJeReihe(s)
  const max = teN * TE - w
  const wunsch = maus - w / 2
  const kand: [number, boolean][] = []
  for (let i = 0; i < teN; i++) kand.push([i * TE, false])
  for (const e of s.belegung ?? []) {
    const eo = ortLesen(e.ort)
    if ((was.id && e.id === was.id) || !eo || eo.seg !== seg || eo.zeile !== zeile) continue
    const ex = lageMm(e, eo)
    const ew = eintragBreiteMm(e, ks)
    kand.push([ex + ew, true], [ex - w, true])
  }
  const pr = (v: number) => pruefen(s, ks, { seg, zeile, teil: teilVonMm(v) }, { id: was.id, breite: was.breite, mm: v })
  const ok = kand.filter(([v]) => v >= -0.01 && v <= max + 0.01).map(([v, kt]) => ({ v: Math.max(0, v), kt, d: Math.abs(v - wunsch) - (kt ? 2 : 0) })).sort((a, b) => a.d - b.d)
  const passt = ok.find((c) => !pr(c.v))
  const wahl = passt && Math.abs(passt.v - wunsch) < 2 * TE ? passt : ok[0] ?? { v: Math.max(0, Math.min(Math.max(0, max), wunsch)), kt: false }
  const teil = teilVonMm(wahl.v)
  const imRaster = Math.abs(wahl.v - (teil - 1) * TE) < 0.05
  return { teil, mm: imRaster ? undefined : wahl.v, fehler: pr(wahl.v), kante: wahl.kt && !imRaster }
}

/** Prüft, ob ein Gerät (id) bzw. eine Beschriftung (breite TE) an den Ort passt. Leer = passt, sonst Grund. */
export function pruefen(s: Schrank, ks: Komponenten, o: Ort, was: { id?: string; breite?: number; mm?: number; ohne?: Belegung }, blockIds?: string[]): string {
  const f = s.felder[o.seg - 1]
  if (!f) return 'Segment fehlt'
  const z = zeilen(f, s, blockIds)[o.zeile - 1]
  if (!z) return 'Zeile fehlt'
  const k = was.id ? ks.get(was.id) : undefined
  if (was.id && !k) return `${was.id} gibt es nicht`
  const x = was.mm ?? (o.teil - 1) * TE
  const w = k ? breiteMm(k) : Math.max(1, was.breite ?? 1) * TE
  if (z.art === 'leer') return z.bereich === 'block' ? 'Leerer Block' : 'Leerfeld'
  if (z.art === 'platz') {
    const pl = plaetze(z).find((x) => x.p === o.teil)
    if (!pl) return 'Platz fehlt'
    if (k && aufZaehlerplatz(k)) {
      if (pl.art === 'bauch') return 'Zähler gehört auf den Zählerplatz, nicht in den Zählerbauch'
      if (bauform(k) !== z.platz) return bauform(k) === 'ehz' ? 'eHZ-Zähler braucht einen eHZ-Platz' : 'Dreipunktzähler braucht einen Dreipunkt-Platz'
    } else if (w > platzNutzbreite(pl) + 0.01) {
      // freier Zählerplatz bzw. Zählerbauch: kurze Hutschiene, jedes Gerät, das in die Breite passt
      return `zu breit für den ${pl.art === 'bauch' ? 'Zählerbauch' : 'Zählerplatz'} (${Math.round(platzNutzbreite(pl))} mm)`
    }
  } else {
    if (k && aufZaehlerplatz(k)) return 'Zähler gehört auf einen Zählerplatz'
    if (z.sammelschiene && k && !aufSammelschiene(k) && !mitAdapter(k)) return 'Auf die Sammelschienen nur SLS, SPD, NH-Sicherungen oder LS mit Adapter'
    const n = teJeReihe(s)
    if (x < -0.01 || x + w > n * TE + 0.01) return `Reihe hat nur ${n} TE`
  }
  for (const e of s.belegung ?? []) {
    if (e === was.ohne || (was.id && e.id === was.id)) continue
    const eo = ortLesen(e.ort)
    if (!eo || eo.seg !== o.seg || eo.zeile !== o.zeile) continue
    if (z.art === 'platz') {
      if (eo.teil === o.teil) return `Platz belegt (${e.id ?? e.text})`
      continue
    }
    const ex = lageMm(e, eo)
    const ew = eintragBreiteMm(e, ks)
    if (x < ex + ew - 0.01 && ex < x + w - 0.01) return `Platz belegt (${e.id ?? e.text ?? 'Beschriftung'})`
  }
  return ''
}

const klon = (s: Schrank): Schrank => JSON.parse(JSON.stringify(s)) as Schrank

function schrankErsetzen(p: Projekt, nr: number, neu: Schrank): Projekt {
  return { ...p, schraenke: (p.schraenke ?? []).map((s) => (s.nr === nr ? neu : s)) }
}

/** Lage auf eine Zehntel-mm runden; im TE-Raster entfällt die mm-Angabe */
function mmAngabe(o: Ort, mm?: number): number | undefined {
  if (mm === undefined) return undefined
  const r = Math.round(mm * 10) / 10
  return Math.abs(r - (o.teil - 1) * TE) > 0.05 ? r : undefined
}

/** Teilung (TE), in der eine Lage in mm beginnt */
export const teilVonMm = (mm: number) => Math.floor(mm / TE + 1e-6) + 1

/** Gerät einbauen (bzw. umsetzen). Wirft mit Begründung, wenn es nicht passt. */
export function einbauen(p: Projekt, nr: number, id: string, o: Ort, mm?: number): Projekt {
  const s = p.schraenke?.find((x) => x.nr === nr)
  if (!s) throw new Error(`Schrank ${nr} fehlt`)
  const ks = komponentenMap(p)
  const f = pruefen(s, ks, o, { id, mm })
  if (f) throw new Error(f)
  const e: Belegung = { ort: ortText(o), id }
  const m = mmAngabe(o, mm)
  if (m !== undefined) e.mm = m
  const raus = ausbauen(p, id)
  return schrankErsetzen(raus, nr, { ...raus.schraenke!.find((x) => x.nr === nr)!, belegung: [...(raus.schraenke!.find((x) => x.nr === nr)!.belegung ?? []), e] })
}

/** Gerät aus allen Schränken entfernen */
export function ausbauen(p: Projekt, id: string): Projekt {
  if (!p.schraenke) return p
  return { ...p, schraenke: p.schraenke.map((s) => (s.belegung?.some((e) => e.id === id) ? { ...s, belegung: s.belegung.filter((e) => e.id !== id) } : s)) }
}

/** Freie Beschriftung (z. B. „Reserve“) setzen */
export function beschriftungSetzen(p: Projekt, nr: number, o: Ort, text: string, breite: number, alt?: Belegung, mm?: number): Projekt {
  const s = p.schraenke?.find((x) => x.nr === nr)
  if (!s) throw new Error(`Schrank ${nr} fehlt`)
  const lage = mm ?? alt?.mm
  const f = pruefen(s, komponentenMap(p), o, { breite, ohne: alt, mm: lage })
  if (f) throw new Error(f)
  const neu: Belegung = { ort: ortText(o), text: text || 'Reserve', breite }
  const m = mmAngabe(o, lage)
  if (m !== undefined) neu.mm = m
  const bel = (s.belegung ?? []).filter((e) => e !== alt)
  return schrankErsetzen(p, nr, { ...s, belegung: [...bel, neu] })
}

export function beschriftungEntfernen(p: Projekt, nr: number, e: Belegung): Projekt {
  const s = p.schraenke?.find((x) => x.nr === nr)
  if (!s) return p
  return schrankErsetzen(p, nr, { ...s, belegung: (s.belegung ?? []).filter((x) => x !== e) })
}

/** Reihen über dem Zählerplatz (AAR bzw. Verteilerblöcke eines Zählerfelds) als Zeilenindizes */
function oberreihen(zs: Zeile[]): number[] {
  const bis = zs.findIndex((z) => z.art === 'platz' || z.bereich === 'rfz')
  if (bis < 0) return []
  return zs.slice(0, bis).flatMap((z, i) => (z.art === 'reihe' && (z.bereich === 'aar' || z.bereich === 'block') ? [i] : []))
}
const istOberbereich = (zs: Zeile[], i: number) => oberreihen(zs).includes(i)

export interface Umbau { projekt: Projekt; raus: string[] }

/**
 * Felder eines Schranks ändern. Belegungen wandern über die Zeilenschlüssel mit; was nicht mehr passt,
 * fällt heraus (zurück in die Bibliothek). `aendern` bekommt eine Kopie des Schranks und Block-Schlüssel je Feld,
 * die es beim Umordnen/Löschen von Blöcken mitführen soll.
 */
export function umbauen(p: Projekt, nr: number, aendern: (s: Schrank, blockIds: string[][]) => void): Umbau {
  const alt = p.schraenke?.find((x) => x.nr === nr)
  if (!alt) return { projekt: p, raus: [] }
  const s = klon(alt)
  // Felder erhalten eine Kennung, damit Segmente umsortiert werden können
  const feldIds = s.felder.map((_, i) => i)
  const ids = s.felder.map((f) => (f.bloecke ?? []).map((_, i) => String(i)))
  const altZeilen = alt.felder.map((f, i) => zeilen(f, alt, ids[i]))
  const markiert = s.felder.map((f, i) => Object.assign(f, { __id: feldIds[i] }))
  aendern(s, ids)
  const neuIdx = new Map<number, number>()
  s.felder.forEach((f, i) => {
    const fid = (f as Feld & { __id?: number }).__id
    if (fid !== undefined) neuIdx.set(fid, i)
  })
  const raus: string[] = []
  const ks = komponentenMap(p)
  const bel: Belegung[] = []
  for (const e of s.belegung ?? []) {
    const o = ortLesen(e.ort)
    if (!o) continue
    const ni = neuIdx.get(o.seg - 1)
    const az = altZeilen[o.seg - 1]
    const schl = az?.[o.zeile - 1]?.schluessel
    if (ni === undefined || schl === undefined) { raus.push(e.id ?? e.text ?? '?'); continue }
    const f = s.felder[ni]
    const bi = ids[(f as Feld & { __id?: number }).__id ?? ni] ?? []
    const nz = zeilen(f, s, bi)
    let zi = nz.findIndex((z) => z.schluessel === schl)
    // Zählerfeld: AAR ↔ Verteilerblöcke über dem Zählerplatz – Geräte wandern in die Reihe gleicher Nummer
    if (zi < 0 && az && istOberbereich(az, o.zeile - 1)) {
      const n = oberreihen(az).indexOf(o.zeile - 1)
      zi = oberreihen(nz)[n] ?? -1
    }
    if (zi < 0) { raus.push(e.id ?? e.text ?? '?'); continue }
    bel.push({ ...e, ort: ortText({ seg: ni + 1, zeile: zi + 1, teil: o.teil }) })
  }
  for (const f of markiert) delete (f as Feld & { __id?: number }).__id
  s.belegung = []
  // nacheinander wieder einsetzen und prüfen (z. B. Reihe kürzer, Zählerplatz anderer Bauform)
  for (const e of bel) {
    const o = ortLesen(e.ort)!
    const f = e.id ? pruefen(s, ks, o, { id: e.id, mm: e.mm }) : pruefen(s, ks, o, { breite: e.breite, mm: e.mm })
    if (f) raus.push(e.id ?? e.text ?? '?')
    else s.belegung.push(e)
  }
  if (!s.belegung.length && !alt.belegung) delete s.belegung
  return { projekt: schrankErsetzen(p, nr, s), raus }
}

/** Segment von Position `von` vor Position `nach` (0-basiert, nach = Länge: ans Ende) verschieben */
export function segmentVerschieben(p: Projekt, nr: number, von: number, nach: number): Umbau {
  return umbauen(p, nr, (s) => {
    const [f] = s.felder.splice(von, 1)
    s.felder.splice(nach > von ? nach - 1 : nach, 0, f)
  })
}

/** Geräte in Einbaureihenfolge: Schränke nach Nummer, je Schrank Segment → Zeile → Lage */
export function einbaureihenfolge(p: Projekt): string[] {
  const ks = komponentenMap(p)
  const out: string[] = []
  for (const s of [...(p.schraenke ?? [])].sort((a, b) => a.nr - b.nr)) {
    const liste = (s.belegung ?? []).filter((e) => e.id && ks.has(e.id)).map((e) => ({ e, o: ortLesen(e.ort)! })).filter((x) => x.o)
    liste.sort((a, b) => a.o.seg - b.o.seg || a.o.zeile - b.o.zeile || lageMm(a.e, a.o) - lageMm(b.e, b.o))
    for (const x of liste) {
      const id = planId(ks, x.e.id!)
      if (!out.includes(id)) out.push(id)
    }
  }
  return out
}

/** Standard-Präfix für Sammelschiene/APZ und Zählerplätze */
export const PRAEFIX_STANDARD = '0'

/** Präfix eines Bereichs im Schrank */
export function praefixVon(s: Schrank, bereich: 'nar' | 'zaehlerplatz'): string {
  const v = s.praefix?.[bereich]
  // nur Ziffern: das Präfix steht zwischen Kennbuchstaben und Nummer
  return v === undefined ? PRAEFIX_STANDARD : v.replace(/\D/g, '').slice(0, 3)
}

/**
 * Präfix in der Nummer je eingebautem Gerät für das Neu nummerieren: Geräte auf der Sammelschiene
 * (NAR) und im APZ bekommen das NAR-Präfix, Geräte im Zählerbauch und auf freien Zählerplätzen das
 * Zählerplatz-Präfix (z. B. SMGW → KE01). Zähler und Geräte in Reihen bleiben ohne Präfix.
 */
export function einbauPraefixe(p: Projekt): Map<string, string> {
  const ks = komponentenMap(p)
  const out = new Map<string, string>()
  for (const s of [...(p.schraenke ?? [])].sort((a, b) => a.nr - b.nr)) {
    // Einbaureihenfolge: bei Einzel-LS zählt der erste Pol
    for (const e of sortierteBelegung(s)) {
      const k = e.id ? ks.get(e.id) : undefined
      const o = ortLesen(e.ort)
      if (!k || !o || out.has(planId(ks, k.id))) continue
      const f = s.felder[o.seg - 1]
      const z = f ? zeilen(f, s)[o.zeile - 1] : undefined
      if (!z) continue
      let pre = ''
      if (z.bereich === 'nar' || z.bereich === 'apz') pre = praefixVon(s, 'nar')
      else if (z.art === 'platz' && k.typ !== 'zaehler') pre = praefixVon(s, 'zaehlerplatz')
      out.set(planId(ks, k.id), pre)
    }
  }
  return out
}

/** Belegung für die Ausgabe sortieren */
export function sortierteBelegung(s: Schrank): Belegung[] {
  return [...(s.belegung ?? [])].sort((a, b) => {
    const x = ortLesen(a.ort), y = ortLesen(b.ort)
    if (!x || !y) return 0
    return x.seg - y.seg || x.zeile - y.zeile || lageMm(a, x) - lageMm(b, y)
  })
}

/** Sitzt das Gerät auf den Sammelschienen und braucht einen Adapter? */
export function brauchtAdapter(s: Schrank, e: Belegung, ks: Komponenten): boolean {
  const o = ortLesen(e.ort)
  const k = e.id ? ks.get(e.id) : undefined
  if (!o || !k || !mitAdapter(k)) return false
  const f = s.felder[o.seg - 1]
  return !!f && !!zeilen(f, s)[o.zeile - 1]?.sammelschiene
}

/** Blöcke eines Verteilerfelds (mit Standard) */
export const bloecke = (f: Feld): Block[] => (f.bloecke?.length ? f.bloecke : [{ reihen: 4, npe: 'oben' }])

/** Einbau-Eigenschaften (stehen in `params` der Komponente, nicht in der Bibliothek, damit der Plan sie nicht zeigt) */
export interface EinbauParam {
  key: string
  label: string
  art: 'zahl' | 'text' | 'auswahl'
  optionen?: string[]
  hilfe?: string
  platzhalter?: string
}

export function einbauParams(k: Komponente): EinbauParam[] {
  if (k.typ === 'klemmleiste') {
    const m = klemmenMass(k)
    return [
      { key: 'klemmenbreite', label: 'Klemmenbreite (mm)', art: 'auswahl', optionen: ['5.2', '6.2', '8.2', '10.2', '12.2'] },
      { key: 'endklemmen', label: 'Endklemmen', art: 'auswahl', optionen: ['beide', 'links', 'rechts', 'keine'] },
      { key: 'endklemmeBreite', label: 'Endklemme Breite (mm)', art: 'text', platzhalter: String(m.ehb) },
      { key: 'abdeckplatten', label: 'Abdeckplatten', art: 'auswahl', optionen: ['rechts', 'links', 'keine'] },
      { key: 'abdeckplattenAn', label: '… an Klemme Nr.', art: 'text', platzhalter: String(m.ab.join(' ')), hilfe: 'Nummern der Klemmen, an denen eine Abdeckplatte sitzt, z. B. „3 6 9“. Alle Platten liegen auf der gewählten Seite der jeweiligen Klemme. Leer = eine Platte am Ende der Leiste (bei „links“ am Anfang).' },
      { key: 'abdeckplatteDicke', label: 'Abdeckplatte Dicke (mm)', art: 'text', platzhalter: String(m.abb) },
    ]
  }
  const te: EinbauParam = { key: 'te', label: 'Breite (TE)', art: 'zahl', platzhalter: String(standardTe(k)) }
  if (k.typ === 'zaehler') return bauform(k) === 'hutschiene'
    ? [{ key: 'bauform', label: 'Bauform', art: 'auswahl', optionen: ['ehz', 'dreipunkt', 'hutschiene'] }, te]
    : [{ key: 'bauform', label: 'Bauform', art: 'auswahl', optionen: ['ehz', 'dreipunkt', 'hutschiene'] }]
  return [te]
}

/** Standardwert eines Einbau-Parameters für die Anzeige */
export function einbauStandard(k: Komponente, key: string): string {
  const m = k.typ === 'klemmleiste' ? klemmenMass(k) : undefined
  switch (key) {
    case 'klemmenbreite': return String(m?.kb ?? 5.2)
    case 'endklemmen': return m ? (m.endLinks && m.endRechts ? 'beide' : m.endLinks ? 'links' : m.endRechts ? 'rechts' : 'keine') : 'beide'
    case 'abdeckplatten': return m?.abSeite ?? 'rechts'
    case 'bauform': return bauform(k)
    default: return ''
  }
}
