import { eigenstaendigeUv, type Analyse, type Knoten } from '../model/analyse'
import { standardParams } from '../model/library'
import { planquadrat, type Vorlage } from './blatt'
import { einspeiseKette, hatZaehler, VERWEIS_MUSTER, zeichnePlan, type BlattBezug, type Plan, type PlanOptionen } from './render'

interface Teil {
  wurzeln: Knoten[]
  potential: Knoten[]
  /** Speisende Komponente auf einem anderen Blatt */
  zu?: Knoten
  /** Wurzel dieses Teils (bei ausgelagerten Zählersträngen) */
  start?: Knoten
  /** Folgeblatt: nur diese Abgänge von `zu` stehen auf dem Blatt; `zu` selbst wird nur als
   *  Fortsetzung (Zuführung von seinem Blatt) gezeichnet */
  nur?: Knoten[]
  /** Blatt einer Unterverteilung (Abgänge hinter `zu`) */
  uv?: boolean
}

/** Weitere Zählerstränge, die aus der Einspeisekette (vor dem Hauptzähler) abzweigen */
function weitereZaehlerstraenge(w: Knoten): Knoten[] {
  const kette = einspeiseKette(w)
  const inKette = new Set(kette)
  // nur Abzweige vor dem Hauptzähler; Unterzähler hinter ihm bleiben im Verteilerbaum
  const zaehler = kette.findIndex((k) => k.k.typ === 'zaehler')
  const vor = zaehler >= 0 ? kette.slice(0, zaehler) : kette.slice(0, -1)
  return vor.flatMap((k) => k.kinder.filter((c) => !inKette.has(c) && hatZaehler(c)))
}

/**
 * Anzahl der Endstromkreise (Spalten) eines Teilbaums. Abgänge, die schon auf einem anderen
 * Blatt stehen (z.B. hinter einer Unterverteilung), zählen je Zielblatt als ein Verweis.
 */
function endstromkreise(n: Knoten, teilVon?: Map<Knoten, Teil>, hier?: Teil): number {
  if (!n.kinder.length) return 1
  const ziele = new Set<Teil>()
  let s = 0
  for (const c of n.kinder) {
    const z = teilVon?.get(c)
    if (z?.uv && z !== hier) { if (!ziele.has(z)) { ziele.add(z); s++ } continue }
    s += endstromkreise(c, teilVon, hier)
  }
  return s
}

/** Unterverteilung, deren Abgänge auf einem eigenen Blatt weitergehen (Parameter `eigenesBlatt`) */
export function uvEigenesBlatt(n: Knoten): boolean {
  if (n.k.typ !== 'unterverteilung' || !n.kinder.length) return false
  return ({ ...standardParams(n.k.typ), ...(n.k.params ?? {}) }).eigenesBlatt !== false
}

/** Bezeichnung einer UV für ihr Blatt: Name, sonst Ort */
function uvName(n: Knoten): string | undefined {
  const ort = n.k.params?.ort
  return n.k.name || (ort ? `Unterverteilung ${ort}` : 'Unterverteilung')
}

/**
 * Lagert die Abgänge der Unterverteilungen eines Blatts auf eigene Blätter aus. Die UV selbst
 * bleibt an ihrem Platz stehen (mit Verweis), nur der Teil unterhalb geht auf das neue Blatt.
 */
function uvBlaetter(t: Teil, teilVon: Map<Knoten, Teil>): Teil[] {
  const neu: Teil[] = []
  const gehe = (n: Knoten) => {
    if (uvEigenesBlatt(n)) {
      const u: Teil = { wurzeln: [], potential: [], zu: n, nur: [...n.kinder], uv: true }
      n.kinder.forEach((c) => teilVon.set(c, u))
      neu.push(u)
      return
    }
    n.kinder.forEach((c) => { const z = teilVon.get(c); if (!z || z === t) gehe(c) })
  }
  ;(t.nur ?? t.wurzeln).forEach(gehe)
  return neu
}

/**
 * Teilansicht der Analyse: kopiert die Knoten des Teils. Abgänge, die auf anderen Blättern
 * stehen, bleiben als kinderlose Verweise stehen – je Zielblatt und speisender Komponente einer.
 */
function sicht(a: Analyse, t: Teil, teilVon: Map<Knoten, Teil>): { sicht: Analyse; gruppen: Map<string, Knoten[]> } {
  const knoten = new Map<string, Knoten>()
  const gruppen = new Map<string, Knoten[]>()
  const kopie = (n: Knoten, eltern: Knoten | undefined, tiefe: number, kinder = n.kinder): Knoten => {
    const c: Knoten = { ...n, eltern, tiefe, kinder: [] }
    knoten.set(n.k.id, c)
    const ziele = new Map<Teil, Knoten[]>()
    for (const k of kinder) {
      const ziel = teilVon.get(k)
      if (!ziel || ziel === t) { c.kinder.push(kopie(k, c, tiefe + 1)); continue }
      const g = ziele.get(ziel)
      if (g) { g.push(k); continue }
      ziele.set(ziel, [k])
      const v: Knoten = { ...k, eltern: c, tiefe: tiefe + 1, kinder: [] }
      knoten.set(k.k.id, v)
      gruppen.set(k.k.id, ziele.get(ziel)!)
      c.kinder.push(v)
    }
    return c
  }
  const wurzeln = t.nur ? [kopie(t.zu!, undefined, 0, t.nur)] : t.wurzeln.map((w) => kopie(w, undefined, 0))
  const potential = t.potential.map((p) => { const c: Knoten = { ...p, eltern: undefined, kinder: [] }; knoten.set(p.k.id, c); return c })
  return { sicht: { ...a, wurzeln, potential, knoten, meldungen: [] }, gruppen }
}

/**
 * Bricht die Abgänge eines Blatts auf Folgeblätter um, sobald mehr als `max` Endstromkreise
 * darauf stünden. Umgebrochen wird an ganzen Teilbäumen (üblicherweise ein FI mit seinen
 * Stromkreisen); passt ein Teilbaum allein nicht auf ein Blatt, wird innerhalb davon
 * umgebrochen. Gibt die Folgeblätter zurück.
 */
function umbrechen(t: Teil, kopf: Knoten, fest: number, max: number, teilVon: Map<Knoten, Teil>): Teil[] {
  const folge: Teil[] = []
  let akt = t
  let anzahl = fest
  const ek = (n: Knoten) => endstromkreise(n, teilVon, t)
  let rest = ek(kopf)
  /** Blatt, auf dem eine Komponente mit Abgängen steht */
  const blattVon = new Map<Knoten, Teil>([[kopf, t]])
  const neu = (p: Knoten) => {
    akt = { wurzeln: [], potential: [], zu: p, nur: [] }
    folge.push(akt)
    anzahl = 0
  }
  /** Setzt Abgang u (von p gespeist) auf das aktuelle Blatt */
  const setze = (u: Knoten, p: Knoten) => {
    if (blattVon.get(p) !== akt) {
      if (!(akt.nur && akt.zu === p)) neu(p)
      akt.nur!.push(u)
      teilVon.set(u, akt)
    }
    blattVon.set(u, akt)
  }
  /** UV-Blätter, deren Verweis schon gezählt ist */
  const uvGezaehlt = new Set<Teil>()
  const verteile = (liste: Knoten[], p: Knoten) => {
    for (const u of liste) {
      // Abgang steht schon auf einem UV-Blatt (z.B. wenn die UV selbst Kopf der Kette ist):
      // bleibt dort und zählt je UV-Blatt nur als ein Verweis
      const z = teilVon.get(u)
      if (z?.uv && z !== t) {
        if (!uvGezaehlt.has(z)) { uvGezaehlt.add(z); anzahl += 1; rest -= 1 }
        continue
      }
      const c = ek(u)
      // Platz für den Verweis auf das Folgeblatt freihalten, falls danach noch etwas kommt
      const passt = anzahl + c + (rest - c > 0 ? 1 : 0) <= max
      if (passt) {
        setze(u, p)
        anzahl += c
        rest -= c
      } else if (c > max && u.kinder.length) {
        // Teilbaum ist für ein Blatt zu groß: Kopf hierher, Abgänge verteilen
        if (anzahl > 0 && anzahl + 2 > max) neu(p)
        setze(u, p)
        verteile(u.kinder, u)
      } else {
        const frisch = anzahl === 0 && (akt.nur ? akt.zu === p : blattVon.get(p) === akt)
        if (!frisch) neu(p)
        setze(u, p)
        anzahl += c
        rest -= c
      }
    }
  }
  verteile(kopf.kinder, kopf)
  return folge
}

/**
 * Teilt den Plan auf Blätter auf:
 * - Weitere Zählerstränge (z.B. separater Zähler für steuerbare Verbraucher nach § 14a EnWG,
 *   Modul 2) kommen jeweils auf ein eigenes Blatt. Der ungezählte Bereich (SPD, SMGW,
 *   Steuerbox) bleibt auf dem ersten Blatt beisammen.
 * - Mit `maxAbgaenge` werden die Abgänge eines Blatts auf Folgeblätter umgebrochen.
 */
export function blattTeilung(a: Analyse, o: Pick<PlanOptionen, 'anordnung' | 'maxAbgaenge'>, startNr = 1): { sicht: Analyse; bezug?: BlattBezug }[] {
  if ((o.anordnung ?? 'hager') !== 'hager') return [{ sicht: a }]
  const teilVon = new Map<Knoten, Teil>()
  const basis: Teil[] = [{ wurzeln: a.wurzeln, potential: a.potential }]
  for (let i = 0; i < basis.length; i++) {
    const t = basis[i]
    const haupt = t.start ?? t.wurzeln.find((w) => w.def.wurzel)
    for (const n of haupt ? weitereZaehlerstraenge(haupt) : []) {
      const s: Teil = { wurzeln: [n], potential: [], zu: n.eltern, start: n }
      teilVon.set(n, s)
      basis.push(s)
    }
  }
  const max = o.maxAbgaenge ?? 0
  const teile: Teil[] = []
  /** Nimmt ein Blatt auf: erst UV-Blätter abtrennen, dann umbrechen; UV-Blätter folgen dahinter */
  const nimm = (t: Teil) => {
    const uvs = uvBlaetter(t, teilVon)
    teile.push(t)
    const folge = umbrechenTeil(t)
    teile.push(...folge)
    // UVs, die erst auf einem Folgeblatt stehen, wurden schon mit t abgetrennt
    uvs.forEach(nimm)
  }
  const umbrechenTeil = (t: Teil): Teil[] => {
    if (max <= 0) return []
    if (t.uv) return umbrechen(t, t.zu!, 0, max, teilVon)
    const haupt = t.start ?? t.wurzeln.find((w) => w.def.wurzel) ?? t.wurzeln.find(eigenstaendigeUv)
    if (!haupt) return []
    const kette = einspeiseKette(haupt)
    const kopf = kette[kette.length - 1]
    if (!kopf.kinder.length) return []
    // Spalten außerhalb des Verteilerbaums: ungezählter Bereich, Abzweige, Verweise, lose Teile
    const inKette = new Set(kette)
    const gesehen = new Set<Teil>()
    const fest = (n: Knoten): number => {
      if (n === kopf) return 0
      const ziel = teilVon.get(n)
      if (ziel && ziel !== t) { if (gesehen.has(ziel)) return 0; gesehen.add(ziel); return 1 }
      if (!n.kinder.length) return inKette.has(n) ? 0 : 1
      return n.kinder.reduce((s, c) => s + fest(c), 0)
    }
    const festAnzahl = t.wurzeln.reduce((s, w) => s + fest(w), 0)
    return umbrechen(t, kopf, festAnzahl, max, teilVon)
  }
  basis.forEach(nimm)
  if (teile.length === 1) return [{ sicht: a }]

  const nr = new Map(teile.map((t, i) => [t, startNr + i]))
  const ort = new Map<string, { blatt: number; bmk: string }>()
  for (const t of teile) {
    const blatt = nr.get(t)!
    const markiere = (n: Knoten) => {
      ort.set(n.k.id, { blatt, bmk: n.bmk })
      n.kinder.forEach((c) => { const z = teilVon.get(c); if (!z || z === t) markiere(c) })
    }
    ;(t.nur ?? t.wurzeln).forEach(markiere)
    t.potential.forEach((p) => ort.set(p.k.id, { blatt, bmk: p.bmk }))
  }
  return teile.map((t) => {
    const s = t.start ?? t.zu
    const leiter = (k: Knoten) => (k.dc ? 'DC' : k.pole === 3 ? '3/N/PE' : `${k.phase}/N/PE`)
    const zufuehrung = t.zu && s ? { id: t.zu.k.id, bmk: t.zu.bmk, blatt: ort.get(t.zu.k.id)!.blatt, leiter: t.nur?.some((c) => c.dc) ? 'DC' : leiter(s), name: t.uv ? uvName(t.zu) : undefined } : undefined
    const { sicht: v, gruppen } = sicht(a, t, teilVon)
    const verweis = new Map<string, string>()
    for (const [id, g] of gruppen) {
      verweis.set(id, g.length > 1 ? `${g[0].bmk} ... ${g[g.length - 1].bmk}` : g[0].bmk)
    }
    return { sicht: v, bezug: { nr: nr.get(t)!, ort, zufuehrung, verweis, fortsetzung: t.nur ? t.zu!.k.id : undefined } }
  })
}

/**
 * Zeichnet alle Blätter eines Plans (Zählerstränge und Folgeblätter). Querverweise erhalten die
 * Blattangabe „S.<Blatt>-<Planquadrat>“ der Gegenstelle auf dem Zielblatt (Pfeil bzw. Stich, an dem
 * die Leitung weitergeht), z.B. „S.3-B1“. Ohne Vorlage bzw. bei einer Vorlage ohne Rahmen nur „S.<Blatt>“.
 */
/** Text eines Querverweises: Zielblatt, Ziel-Komponente und Planquadrat der Gegenstelle */
export type VerweisText = (z: { blatt: number; id: string }, pq: string | undefined) => string
export const standardVerweis: VerweisText = (z, pq) => `S.${z.blatt}${pq ? '-' + pq : ''}`

export function zeichnePlaene(a: Analyse, o: PlanOptionen, startNr = 1, vorlage?: Vorlage, verweisText: VerweisText = standardVerweis): Plan[] {
  const teile = blattTeilung(a, o, startNr)
  const plaene = teile.map((b) => zeichnePlan(b.sicht, { ...o, blatt: b.bezug, verweisPlatzhalter: true }))
  const nachNr = new Map(teile.map((b, i) => [b.bezug?.nr ?? startNr + i, plaene[i]]))
  return plaene.map((p) => {
    const inhalt = p.inhalt.replace(VERWEIS_MUSTER, (_, k: string) => {
      // Gegenstelle auf dem Zielblatt; fehlt sie, das Gerät selbst
      const z = p.verweise![Number(k)]
      const ziel = nachNr.get(z.blatt)
      const pos = ziel?.anker?.get(z.anker) ?? ziel?.orte?.get(z.id)
      const pq = pos && vorlage ? planquadrat(ziel!, o.modus, vorlage, pos.x, pos.y) : undefined
      return verweisText(z, pq)
    })
    return { ...p, inhalt }
  })
}
