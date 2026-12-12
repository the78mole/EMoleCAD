import { describe, expect, it } from 'vitest'
import { typDef } from '../model/library'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'
import { zeichnePlan } from '../schematic/render'
import { EINBAU_TYPEN, teBreite } from '../model/schrank'
import { erwarteteWirk, festeKontakte, laenge, passtZu, wirkAmGeraet } from './hilfen/wirk'

const YAML = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: ls, quelle: XD1, phase: L1 }
  - { id: QA1, typ: stromstoss, quelle: FC1 }
  - { id: EA1, typ: leuchte, quelle: QA1 }
  - { id: FC2, typ: ls, quelle: XD1, pole: 3 }
  - { id: QA2, typ: treppenlicht, quelle: FC2, pole: 3 }
  - { id: XD2, typ: steckdose, quelle: QA2, pole: 3 }
`

describe('Schaltgeräte und Endverbraucher', () => {
  it('Stromstoßschalter und Treppenlichtautomat liegen im Strompfad wie ein LS', () => {
    for (const t of ['stromstoss', 'treppenlicht']) {
      const d = typDef(t)
      expect(d.durchgang).toBe(true)
      expect(d.kinder).toBe(true)
      expect(d.kategorie).toBe('Schalten')
      expect(EINBAU_TYPEN.has(t)).toBe(true)
      expect(teBreite({ id: 'x', typ: t })).toBe(1)
    }
    expect(typDef('leuchte').bmk).toBe('EA')
    expect(typDef('steckdose').bmk).toBe('XD')
  })

  it('zeichnet Antriebe und Verbraucherzeichen einpolig und allpolig', () => {
    const p = parseYaml(YAML)
    const a = analysiere(p)
    expect(a.meldungen.filter((m) => m.stufe === 'fehler')).toEqual([])
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const plan = zeichnePlan(a, { modus, farbig: true, netz: p.netz })
      // Impulszeichen des Stromstoßschalters und Zeitglied t des Treppenlichtautomaten
      expect(plan.inhalt).toMatch(/<path d="M [\d.]+ [\d.]+ H [\d.]+ V/)
      expect(plan.inhalt).toContain('>t</text>')
      expect(plan.inhalt).toContain('-QA1')
    }
    // allpolig, 3-polig: gemeinsame Wirklinie über alle Kontakte (L1 bis L3) plus Antrieb links davon
    const allp = zeichnePlan(a, { modus: 'allpolig', farbig: true, netz: p.netz })
    for (const id of ['FC2', 'QA2']) {
      const kontakte = wirkAmGeraet(allp, id).filter((s) => Math.abs(laenge(s) - 8) < 0.1)
      expect(kontakte, id).toHaveLength(1)
      const k = festeKontakte(allp, id)
      expect(k.xs, id).toHaveLength(3)
      passtZu(kontakte[0], erwarteteWirk(k))
    }
    const qa2 = wirkAmGeraet(allp, 'QA2')
    const kontakt = qa2.find((s) => Math.abs(laenge(s) - 8) < 0.1)!
    const antrieb = qa2.filter((s) => s !== kontakt)
    expect(antrieb).toHaveLength(1)
    expect(Math.max(antrieb[0].x1, antrieb[0].x2)).toBeCloseTo(Math.min(kontakt.x1, kontakt.x2), 1)
  })
})

describe('Übergabepunkte § 14a', () => {
  const Y = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: KE1, typ: steuerbox, quelle: XD1 }
  - { id: FC1, typ: ls, quelle: XD1, pole: 3 }
  - { id: EG1, typ: waermepumpe, quelle: FC1 }
  - { id: XD2, typ: rj45_14a }
  - { id: XD3, typ: uebergabe14a }
datenverbindungen:
  - { von: KE1, nach: XD2 }
  - { von: XD2, nach: EG1 }
  - { von: KE1, nach: XD3 }
`
  it('liegen als Übergabepunkt im Verlauf der Steuerleitung', async () => {
    const { standardDatenart } = await import('../model/ops')
    const p = parseYaml(Y)
    const a = analysiere(p)
    expect(a.hilfs.map((h) => h.k.id)).toEqual(['XD2', 'XD3'])
    expect(a.meldungen.map((m) => m.text).join('\n')).toMatch(/XD3: Klemmleiste hat 1 Verbindung/)
    expect(standardDatenart(p, 'KE1', 'XD2')).toBe('EEBus')
    // ohne Steuerbox im Paar, damit nicht deren Vorgabe greift
    expect(standardDatenart(p, 'XD3', 'EG1')).toBe('Steuersignal')
    expect(standardDatenart(p, 'FC1', 'EG1')).toBeUndefined()
    expect(typDef('rj45_14a').kurz!({})).toBe('14a-EEBus')
    expect(teBreite({ id: 'x', typ: 'rj45_14a' })).toBe(2)
    expect(EINBAU_TYPEN.has('uebergabe14a')).toBe(true)
    const plan = zeichnePlan(a, { modus: 'einpolig', farbig: true, netz: p.netz, daten: p.datenverbindungen })
    expect(plan.inhalt).toContain('14a-EEBus')
    // Modell aus den Standardwerten, auch ohne params im YAML
    const p2 = parseYaml(Y.replace('  - { von: KE1, nach: XD3 }', '  - { von: KE1, nach: XD3 }\n  - { von: XD3, nach: EG1 }'))
    expect(zeichnePlan(analysiere(p2), { modus: 'einpolig', farbig: true, netz: p2.netz, daten: p2.datenverbindungen }).inhalt).toContain('Phoenix TS -14A ENWG')
  })
})

describe('Klingeltrafo und Schaltschranksteckdose', () => {
  const Y = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: FC1, typ: ls, quelle: XD1, phase: L1 }
  - { id: TA1, typ: klingeltrafo, quelle: FC1 }
  - { id: FC2, typ: ls, quelle: XD1, phase: L2 }
  - { id: XD2, typ: schranksteckdose, quelle: FC2 }
`
  it('Kennbuchstaben, Einbau und Breite', () => {
    expect(typDef('klingeltrafo').bmk).toBe('TA')
    expect(typDef('schranksteckdose').bmk).toBe('XD')
    expect(EINBAU_TYPEN.has('klingeltrafo')).toBe(true)
    expect(EINBAU_TYPEN.has('schranksteckdose')).toBe(true)
    expect(teBreite({ id: 'x', typ: 'klingeltrafo' })).toBe(2)
    expect(teBreite({ id: 'x', typ: 'schranksteckdose' })).toBe(2.5)
    // eigene Breite: halbe TE bleiben erhalten
    expect(teBreite({ id: 'x', typ: 'schranksteckdose', params: { te: '2,5' } })).toBe(2.5)
    expect(teBreite({ id: 'x', typ: 'ls', params: { te: 1.2 } })).toBe(1)
    expect(typDef('klingeltrafo').kurz!({ sekundaer: '8/12 V', leistung: 8 })).toBe('8/12 V~, 8 VA')
  })

  it('zeichnet Trafo (zwei Kreise) und Steckdose einpolig und allpolig', () => {
    const p = parseYaml(Y)
    const a = analysiere(p)
    expect(a.meldungen.filter((m) => m.stufe === 'fehler')).toEqual([])
    for (const modus of ['einpolig', 'allpolig'] as const) {
      const plan = zeichnePlan(a, { modus, farbig: true, netz: p.netz })
      expect(plan.inhalt).toContain('-TA1')
      expect(plan.inhalt).toContain('-XD2')
      // zwei Wicklungen: gleiche x-Lage, senkrecht gegeneinander versetzt
      const kreise = [...plan.inhalt.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="2.6"/g)].map((m) => [Number(m[1]), Number(m[2])])
      expect(kreise).toHaveLength(2)
      expect(kreise[0][0]).toBeCloseTo(kreise[1][0], 3)
      expect(Math.abs(kreise[0][1] - kreise[1][1])).toBeGreaterThan(2)
      // Steckdosenzeichen (Halbkreis)
      expect(plan.inhalt).toMatch(/A 3 3 0 0 1/)
    }
  })
})
