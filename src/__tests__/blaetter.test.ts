import { describe, expect, it } from 'vitest'
import { BEISPIEL_YAML } from '../model/beispiel'
import { parseYaml } from '../model/yaml'
import { analysiere } from '../model/analyse'
import { autoLayout } from '../model/ops'
import { blattTeilung, zeichnePlaene } from '../schematic/blaetter'
import { planquadrat, VORLAGEN } from '../schematic/blatt'
import { zeichnePlan, type Plan } from '../schematic/render'
import { modul2, verteilung } from './fixtures'

describe('Blattaufteilung', () => {
  it('ohne zweiten Zähler bleibt es bei einem Blatt', () => {
    const p = parseYaml(BEISPIEL_YAML)
    expect(blattTeilung(analysiere(p), {})).toHaveLength(1)
  })
  it('zweiter Zählerstrang kommt auf Blatt 2, ungezählter Bereich bleibt auf Blatt 1', () => {
    const p = modul2()
    const t = blattTeilung(analysiere(p), {})
    expect(t).toHaveLength(2)
    const ort = t[0].bezug!.ort
    for (const id of ['XD1', 'WD1', 'FA1', 'FC2', 'KE1', 'KE2', 'FC1', 'PG1', 'PAS1']) expect(ort.get(id)?.blatt, id).toBe(1)
    for (const id of ['FC10', 'PG2', 'FB2', 'XD5', 'FC4', 'EG1']) expect(ort.get(id)?.blatt, id).toBe(2)
    expect(t[1].bezug!.zufuehrung).toMatchObject({ bmk: '-WD1', blatt: 1 })
  })
  it('zeichnet Verweise in beide Richtungen', () => {
    const p = modul2()
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const [b1, b2] = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen, pa: p.potentialausgleich, tabelle: true })
      expect(b1.inhalt).toMatch(/>S\.2<\/text>\s*<text[^>]*>-FC10</)
      expect(b1.inhalt).toContain('LMN: -PG2  S.2')
      expect(b1.inhalt).not.toContain('Zähler § 14a')
      expect(b2.inhalt).toContain('von -WD1  S.1')
      expect(b2.inhalt).toContain('LMN: -KE1  S.1')
      expect(b2.inhalt).toContain('Zähler § 14a')
    }
  })
  it('Startnummer verschiebt die Verweise (PDF mit beiden Plänen)', () => {
    const p = modul2()
    const [b3] = zeichnePlaene(analysiere(p), { modus: 'allpolig', farbig: true, netz: p.netz }, 3)
    expect(b3.inhalt).toMatch(/>S\.4<\/text>\s*<text[^>]*>-FC10</)
  })
  it('Editor-Anordnung hält SMGW und Steuerbox vor dem zweiten Zählerstrang', () => {
    const pos = autoLayout(modul2())
    expect(pos.KE1.x).toBeLessThan(pos.FC10.x)
    expect(pos.KE2.x).toBeLessThan(pos.FC10.x)
  })
})

describe('Blattaufteilung – Randfälle', () => {
  it('Unterzähler hinter dem Hauptzähler bleibt auf Blatt 1', () => {
    const p = parseYaml(BEISPIEL_YAML)
    // Kette läuft hinter dem Zähler über XD2 zum Trennschalter weiter, der Unterzähler zweigt an XD2 ab
    p.komponenten.push(
      { id: 'QB1', typ: 'trennschalter', quelle: 'XD2' },
      { id: 'EZ2', typ: 'verbraucher', quelle: 'QB1' },
      { id: 'FC12', typ: 'ls', quelle: 'XD2', pole: 3 },
      { id: 'PG3', typ: 'zaehler', name: 'Unterzähler Wallbox', quelle: 'FC12' },
    )
    expect(blattTeilung(analysiere(p), {})).toHaveLength(1)
  })
  it('Editor nimmt den Kettenzweig mit Zähler als Hauptstrang, auch wenn er nicht zuerst steht', () => {
    const p = modul2()
    // Zweig ohne Zähler vor den Hauptstrang setzen
    p.komponenten.splice(2, 0, { id: 'FC11', typ: 'sls', quelle: 'WD1' }, { id: 'EZ1', typ: 'verbraucher', quelle: 'FC11' })
    const pos = autoLayout(p)
    expect(pos.FC1.x).toBeLessThan(pos.FC11.x)
  })
  it('Verweistext vergrößert die Planbreite, damit nichts abgeschnitten wird', () => {
    const p = modul2()
    const [, b2] = zeichnePlaene(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, daten: p.datenverbindungen, tabelle: false })
    const x = Number(/<text x="([\d.]+)"[^>]*>LMN: -KE1/.exec(b2.inhalt)![1])
    expect(b2.breite).toBeGreaterThan(x + 15)
  })
})

describe('Verweis-Stiche', () => {
  it('mehrere Verweise an einem Gerät liegen auf verschiedenen Höhen', () => {
    const p = modul2()
    p.datenverbindungen!.push({ von: 'KE2', nach: 'EG1', art: 'Steuersignal' }, { von: 'KE2', nach: 'XD5', art: 'Steuersignal' })
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const [b1] = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen })
      const ys = [...b1.inhalt.matchAll(/<text x="[\d.]+" y="([\d.]+)"[^>]*>Steuersignal: /g)].map((m) => Number(m[1]))
      expect(ys).toHaveLength(2)
      expect(Math.abs(ys[0] - ys[1])).toBeGreaterThan(2)
    }
  })
})

describe('Folgeblätter', () => {
  /** Endverbraucher je Blatt */
  const verbraucher = (t: ReturnType<typeof blattTeilung>) =>
    t.map((b) => [...b.bezug!.ort].filter(([id, o]) => id.startsWith('EV') && o.blatt === b.bezug!.nr).length)

  it('ohne Grenze bleibt alles auf einem Blatt', () => {
    expect(blattTeilung(analysiere(verteilung([6, 6, 6, 6])), { maxAbgaenge: 0 })).toHaveLength(1)
    expect(blattTeilung(analysiere(verteilung([6, 6, 6, 6])), {})).toHaveLength(1)
  })
  it('bricht an ganzen FI-Gruppen um und hält die Grenze ein', () => {
    const t = blattTeilung(analysiere(verteilung([4, 4, 4, 4, 4])), { maxAbgaenge: 10 })
    expect(t.length).toBeGreaterThan(1)
    const ort = t[0].bezug!.ort
    for (let g = 1; g <= 5; g++) {
      // alle Stromkreise eines FI auf dem Blatt des FI
      const fi = ort.get(`FB${g}`)!.blatt
      for (let i = (g - 1) * 4 + 1; i <= g * 4; i++) expect(ort.get(`EV${i}`)!.blatt, `EV${i}`).toBe(fi)
    }
    // Einspeisung und ungezählter Bereich bleiben auf Blatt 1
    for (const id of ['XD1', 'FC1', 'PG1', 'QB1', 'FA1']) expect(ort.get(id)!.blatt, id).toBe(1)
    verbraucher(t).forEach((n) => expect(n).toBeLessThanOrEqual(10))
    expect(verbraucher(t).reduce((a, b) => a + b)).toBe(20)
    for (const b of t.slice(1)) {
      expect(b.bezug!.fortsetzung).toBe('QB1')
      expect(b.bezug!.zufuehrung).toMatchObject({ bmk: '-QB1', blatt: 1, leiter: '3/N/PE' })
    }
  })
  it('bricht innerhalb eines FI um, der allein nicht auf ein Blatt passt', () => {
    const t = blattTeilung(analysiere(verteilung([2, 14])), { maxAbgaenge: 6 })
    verbraucher(t).forEach((n) => expect(n).toBeLessThanOrEqual(6))
    expect(verbraucher(t).reduce((a, b) => a + b)).toBe(16)
    const ort = t[0].bezug!.ort
    const fi = ort.get('FB2')!.blatt
    const weiter = t.filter((b) => b.bezug!.fortsetzung === 'FB2')
    expect(weiter.length).toBeGreaterThan(0)
    for (const b of weiter) expect(b.bezug!.zufuehrung).toMatchObject({ bmk: '-FB2', blatt: fi })
  })
  it('zeichnet Verweis und Fortsetzung in beiden Plänen, jedes Gerät nur einmal', () => {
    const p = verteilung([4, 4, 4, 4, 4])
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const b = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, maxAbgaenge: 10 })
      expect(b.length).toBeGreaterThan(1)
      expect(b[0].inhalt).toMatch(/>S\.2<\/text>\s*<text[^>]*>-FB\d+( \.\.\. -FB\d+)?</)
      for (const s of b.slice(1)) {
        expect(s.inhalt).toContain('von -QB1  S.1')
        // der Trennschalter selbst wird auf dem Folgeblatt nicht noch einmal gezeichnet
        expect(s.inhalt).not.toMatch(/>-QB1</)
      }
      for (let i = 1; i <= 20; i++) expect(b.filter((s) => s.inhalt.includes(`>-EV${i}<`)).length, `EV${i}`).toBe(1)
    }
  })
  it('Folgeblätter eines zweiten Zählerstrangs folgen dessen Blatt', () => {
    const p = modul2()
    for (let i = 0; i < 12; i++) p.komponenten.push({ id: `FX${i}`, typ: 'ls', quelle: 'FB1', pole: 1 }, { id: `EX${i}`, typ: 'verbraucher', quelle: `FX${i}` })
    const t = blattTeilung(analysiere(p), { maxAbgaenge: 8 })
    const ort = t[0].bezug!.ort
    // Zählerstrang Modul 2 steht direkt hinter den Folgeblättern des Hauptstrangs
    expect(ort.get('PG2')!.blatt).toBe(t.length)
    expect(t[t.length - 1].bezug!.zufuehrung).toMatchObject({ bmk: '-WD1', blatt: 1 })
  })
})

describe('Folgeblätter – Hilfsleitungen', () => {
  it('Potentialausgleich zu einem Gerät auf dem Folgeblatt bekommt dort einen Verweis auf die Schiene', () => {
    const p = verteilung([4, 4, 4, 4, 4])
    p.komponenten.push({ id: 'PAS1', typ: 'pas' })
    p.potentialausgleich = [{ von: 'PAS1', nach: 'EV20', querschnitt: '6' }]
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const b = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, pa: p.potentialausgleich, maxAbgaenge: 10 })
      const blatt = b.findIndex((s) => s.inhalt.includes('>-EV20<'))
      expect(blatt).toBeGreaterThan(0)
      expect(b[blatt].inhalt).toContain('-PAS1  S.1')
      expect(b[0].inhalt).toContain(`-EV20  S.${blatt + 1}`)
    }
  })
})

describe('Querverweise mit Planquadrat', () => {
  const a3 = VORLAGEN.find((v) => v.id === 'a3')!
  it('Verweis zeigt auf das Planquadrat der Gegenstelle, nicht auf das Gerät', () => {
    const p = verteilung([4, 4, 4, 4, 4])
    p.komponenten.push({ id: 'PAS1', typ: 'pas' })
    p.potentialausgleich = [{ von: 'PAS1', nach: 'EV20', querschnitt: '6' }]
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const b = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, pa: p.potentialausgleich, maxAbgaenge: 10 }, 1, a3)
      const ref = (s: Plan, i: number) => {
        // Planquadrat der Gegenstelle unabhängig nachrechnen
        const z = s.verweise![i]
        const ziel = b[z.blatt - 1]
        const pos = ziel.anker!.get(z.anker)!
        expect(pos, `${modus} ${z.anker}`).toBeDefined()
        return `S.${z.blatt}-${planquadrat(ziel, modus, a3, pos.x, pos.y)}`
      }
      // Abgangspfeile auf Blatt 1 zeigen auf die Zuführung des Folgeblatts, diese zurück auf den Pfeil
      expect(b[0].verweise!.map((z) => z.anker)).toEqual(['#zu', '#zu', '#pa:0'])
      expect(b[1].verweise!.map((z) => z.anker)).toEqual(['#ab:2'])
      expect(b[2].verweise!.map((z) => z.anker)).toEqual(['#pa:0', '#ab:3']) // Zuführung wird nach der PA-Schiene gezeichnet
      // Zielblätter unabhängig festgelegt: Folgeblätter 2 und 3, EV20 auf Blatt 3, Rückverweise auf Blatt 1
      const seiten = (s: Plan) => [...s.inhalt.matchAll(/S\.(\d+)-[A-Z]\d+</g)].map((m) => Number(m[1]))
      expect(seiten(b[0])).toEqual([2, 3, 3])
      expect(seiten(b[1])).toEqual([1])
      expect(seiten(b[2])).toEqual([1, 1])
      const texte = (s: Plan) => [...s.inhalt.matchAll(/(S\.\d+-[A-Z]\d+)</g)].map((m) => m[1])
      b.forEach((s) => expect(texte(s), modus).toEqual(s.verweise!.map((_, i) => ref(s, i))))
      // Zuführungspfeil des Folgeblatts liegt unten links (Spalte 1), nicht beim FI oben
      expect(texte(b[0])[0]).toMatch(/^S\.2-[C-D]1$/)
      expect(texte(b[1])[0]).toMatch(/^S\.1-C\d$/)
      for (const s of b) {
        // keine Platzhalter und keine Zeichen außerhalb Latin-1 (PDF-Export)
        expect(s.inhalt).not.toContain('\u0001')
        expect([...s.inhalt].every((c) => c.charCodeAt(0) <= 0xff)).toBe(true)
      }
    }
  })
  it('Datenverbindung über Blattgrenzen: beide Stiche verweisen aufeinander', () => {
    const p = modul2()
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const [b1, b2] = zeichnePlaene(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen }, 1, a3)
      const d1 = b1.verweise!.find((z) => z.anker.startsWith('#daten'))!
      const d2 = b2.verweise!.find((z) => z.anker.startsWith('#daten'))!
      expect(d1.anker).toBe(d2.anker)
      expect(b1.anker!.has(d1.anker) && b2.anker!.has(d2.anker)).toBe(true)
    }
  })
  it('ohne zeichnePlaene steht nur die Seite, keine Platzhalter', () => {
    const p = verteilung([4, 4, 4, 4, 4])
    const t = blattTeilung(analysiere(p), { maxAbgaenge: 10 })
    const plan = zeichnePlan(t[0].sicht, { modus: 'einpolig', farbig: true, netz: p.netz, blatt: t[0].bezug })
    expect(plan.inhalt).not.toContain('\u0001')
    expect(plan.inhalt).toContain('>S.2<')
  })
  it('Planquadrat folgt der Lage auf dem Blatt', () => {
    const plan = { breite: 380, hoehe: 200 }
    // A3: Rahmen ab x=20, y=10, 8 Spalten zu 48,75 mm, 6 Zeilen zu 46,2 mm; Zeichenfläche ab (25, 15), Maßstab 1
    expect(planquadrat(plan, 'einpolig', a3, 0, 0)).toBe('A1')
    expect(planquadrat(plan, 'einpolig', a3, 60, 70)).toBe('B2')
    expect(planquadrat(plan, 'einpolig', a3, 375, 195)).toBe('E8')
    expect(planquadrat(plan, 'einpolig', VORLAGEN.find((v) => v.id === 'frei')!, 60, 70)).toBeUndefined()
  })
})

describe('Unterverteilung auf eigenem Blatt', () => {
  const mitUv = (eigenesBlatt?: boolean) => {
    const p = parseYaml(BEISPIEL_YAML)
    p.komponenten.push(
      { id: 'FC20', typ: 'ls', quelle: 'XD2', pole: 3 },
      { id: 'UC1', typ: 'unterverteilung', name: 'UV Garage', quelle: 'FC20', params: eigenesBlatt === undefined ? { ort: 'Garage' } : { ort: 'Garage', eigenesBlatt } },
      { id: 'FB20', typ: 'rcd', quelle: 'UC1' },
      { id: 'FC21', typ: 'ls', quelle: 'FB20', phase: 'L1' },
      { id: 'XD20', typ: 'steckdose', quelle: 'FC21' },
      { id: 'FC22', typ: 'ls', quelle: 'FB20', phase: 'L2' },
      { id: 'EA20', typ: 'leuchte', quelle: 'FC22' },
    )
    return p
  }
  it('nur der Teil unterhalb der UV kommt auf ein eigenes Blatt (Standard)', () => {
    const t = blattTeilung(analysiere(mitUv()), {})
    expect(t).toHaveLength(2)
    const ort = t[0].bezug!.ort
    for (const id of ['FC20', 'UC1', 'FB1', 'FC5']) expect(ort.get(id)?.blatt, id).toBe(1)
    for (const id of ['FB20', 'FC21', 'XD20', 'EA20']) expect(ort.get(id)?.blatt, id).toBe(2)
    expect(t[1].bezug!.zufuehrung).toMatchObject({ bmk: '-UC1', blatt: 1, name: 'UV Garage' })
    expect(t[1].bezug!.fortsetzung).toBe('UC1')
  })
  it('zeichnet Verweise zwischen UV und ihrem Blatt', () => {
    const p = mitUv()
    const [b1, b2] = zeichnePlaene(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, tabelle: true })
    expect(b1.inhalt).toMatch(/>S\.2<\/text>\s*<text[^>]*>-FB20</)
    expect(b1.inhalt).not.toContain('-FC21')
    expect(b2.inhalt).toContain('von -UC1  S.1')
    expect(b2.inhalt).toContain('UV Garage')
  })
  it('mit eigenesBlatt: false bleibt die UV auf dem Blatt', () => {
    expect(blattTeilung(analysiere(mitUv(false)), {})).toHaveLength(1)
  })
  it('UV ohne Abgänge bekommt kein Blatt', () => {
    const p = parseYaml(BEISPIEL_YAML)
    p.komponenten.push({ id: 'UC1', typ: 'unterverteilung', quelle: 'XD2' })
    expect(blattTeilung(analysiere(p), {})).toHaveLength(1)
  })
  it('verschachtelte UV bekommt ihr eigenes Blatt hinter dem der äußeren', () => {
    const p = mitUv()
    p.komponenten.push(
      { id: 'UC2', typ: 'unterverteilung', name: 'UV Werkstatt', quelle: 'FB20' },
      { id: 'FC30', typ: 'ls', quelle: 'UC2' },
      { id: 'EA30', typ: 'leuchte', quelle: 'FC30' },
    )
    const t = blattTeilung(analysiere(p), {})
    expect(t).toHaveLength(3)
    const ort = t[0].bezug!.ort
    expect(ort.get('UC2')?.blatt).toBe(2)
    expect(ort.get('FC30')?.blatt).toBe(3)
    expect(t[2].bezug!.zufuehrung).toMatchObject({ bmk: '-UC2', blatt: 2 })
  })
  it('zählt die UV beim Umbrechen nur als einen Verweis', () => {
    // Blatt 1: 3 Spalten ungezählter Bereich + 9 Stromkreise + 1 Verweis der UV = 12
    const mit = blattTeilung(analysiere(mitUv()), { maxAbgaenge: 12 })
    expect(mit).toHaveLength(2)
    expect(mit[0].bezug!.ort.get('UC1')?.blatt).toBe(1)
    // Ohne eigenes Blatt stehen beide UV-Stromkreise auf Blatt 1 → 13 Spalten, Umbruch nötig
    expect(blattTeilung(analysiere(mitUv(false)), { maxAbgaenge: 12 }).length).toBeGreaterThan(1)
  })
  it('UV auf einem Folgeblatt: Zuführung verweist auf das Folgeblatt', () => {
    const t = blattTeilung(analysiere(mitUv()), { maxAbgaenge: 11 })
    expect(t).toHaveLength(3)
    expect(t[0].bezug!.ort.get('UC1')?.blatt).toBe(2)
    expect(t[2].bezug!.zufuehrung).toMatchObject({ bmk: '-UC1', blatt: 2 })
  })
  it('UV als Kopf der Einspeisekette: Abgänge bleiben beim Umbruch auf dem UV-Blatt', () => {
    const p = parseYaml(BEISPIEL_YAML)
    // alles hinter dem HLAK hängt an einer UV
    p.komponenten.push({ id: 'UC9', typ: 'unterverteilung', name: 'UV Haus', quelle: 'XD2' })
    for (const k of p.komponenten) if (k.quelle === 'XD2' && k.id !== 'UC9') k.quelle = 'UC9'
    const t = blattTeilung(analysiere(p), { maxAbgaenge: 4 })
    // jedes Gerät steht auf genau einem Blatt (Verweise und Fortsetzungen nicht mitgezählt)
    const gezeichnet = new Map<string, number>()
    for (const b of t) {
      const gehe = (n: { k: { id: string }; kinder: unknown[] }) => {
        const id = n.k.id
        if (!b.bezug!.verweis?.has(id) && b.bezug!.fortsetzung !== id) gezeichnet.set(id, (gezeichnet.get(id) ?? 0) + 1)
        ;(n.kinder as typeof n[]).forEach(gehe)
      }
      b.sicht.wurzeln.forEach(gehe)
    }
    for (const [id, anz] of gezeichnet) expect(anz, id).toBe(1)
    const ort = t[0].bezug!.ort
    expect(ort.get('UC9')?.blatt).toBe(1)
    expect(ort.get('FB1')?.blatt).toBe(2)
    expect(t[1].bezug!.zufuehrung).toMatchObject({ bmk: '-UC9', blatt: 1, name: 'UV Haus' })
    expect(t[1].bezug!.fortsetzung).toBe('UC9')
  })
  it('langer UV-Name verbreitert das Blatt', () => {
    const kurz = mitUv(), lang = mitUv()
    lang.komponenten.find((k) => k.id === 'UC1')!.name = 'Unterverteilung Garage mit Werkstatt, Gartenhaus, Carport, Poolpumpe und Außenbeleuchtung im hinteren Gartenbereich links'
    const breite = (p: typeof kurz) => zeichnePlaene(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz })[1].breite
    expect(breite(lang)).toBeGreaterThan(breite(kurz))
  })
})
