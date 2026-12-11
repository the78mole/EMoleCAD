import { describe, expect, it } from 'vitest'
import { analysiere } from '../model/analyse'
import { parseYaml } from '../model/yaml'
import { FARBE_14A, zeichnePlan } from '../schematic/render'

// §14a-Übergabepunkte (Übergabeklemmleiste, EEBus-Kupplung) hinter der Steuerbox im ungezählten Bereich
const Y = `
netz: { form: TN-C-S }
komponenten:
  - { id: XD1, typ: hausanschluss }
  - { id: WD1, typ: sammelschiene, quelle: XD1 }
  - { id: FC2, typ: ls, quelle: WD1, phase: L1 }
  - { id: KE1, typ: smgw, quelle: FC2 }
  - { id: KE2, typ: steuerbox, quelle: FC2 }
  - { id: XD8, typ: uebergabe14a }
  - { id: XD9, typ: rj45_14a }
  - { id: FC1, typ: sls, quelle: WD1 }
  - { id: PG1, typ: zaehler, quelle: FC1 }
  - { id: XD2, typ: hlak, quelle: PG1 }
  - { id: FC3, typ: ls, quelle: XD2, pole: 3 }
  - { id: EG1, typ: waermepumpe, quelle: FC3 }
  - { id: FC4, typ: ls, quelle: XD2, pole: 3 }
  - { id: XD7, typ: wallbox, quelle: FC4 }
  - { id: FC5, typ: ls, quelle: XD2, phase: L2 }
  - { id: EA1, typ: leuchte, quelle: FC5 }
datenverbindungen:
  - { von: KE2, nach: KE1, art: CLS }
  - { von: KE2, nach: XD8, art: Steuersignal }
  - { von: XD8, nach: EG1, art: Steuersignal }
  - { von: KE2, nach: XD9, art: EEBus }
  - { von: XD9, nach: XD7, art: EEBus }
`

/** y-Lage (Grundlinie) eines Textes im Plan */
function textY(inhalt: string, text: string): number {
  const m = inhalt.match(new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"[^>]*>${text}</text>`))
  if (!m) throw new Error(`${text} fehlt`)
  return Number(m[1])
}

describe('§14a-Übergabepunkte', () => {
  for (const modus of ['einpolig', 'allpolig'] as const) {
    it(`stehen neben der Steuerbox (${modus})`, () => {
      const p = parseYaml(Y)
      const plan = zeichnePlan(analysiere(p), { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen })
      const sb = textY(plan.inhalt, '-KE2')
      for (const k of ['-XD8', '-XD9']) expect(Math.abs(textY(plan.inhalt, k) - sb)).toBeLessThan(10)
    })
  }

  it('Steuerleitungen nach § 14a sind orange, CLS zum SMGW nicht', () => {
    const p = parseYaml(Y)
    const plan = zeichnePlan(analysiere(p), { modus: 'einpolig', farbig: true, netz: p.netz, daten: p.datenverbindungen })
    // jede Beschriftung der Leitungsart einzeln prüfen
    const farben = (art: string) => [...plan.inhalt.matchAll(new RegExp(`<text [^>]*fill="([^"]+)"[^>]*>${art}</text>`, 'g'))].map((m) => m[1])
    for (const art of ['Steuersignal', 'EEBus']) {
      expect(farben(art).length).toBeGreaterThan(0)
      expect(farben(art).every((f) => f === FARBE_14A)).toBe(true)
    }
    expect(farben('CLS').length).toBeGreaterThan(0)
    expect(farben('CLS')).not.toContain(FARBE_14A)
    // CLS bleibt lila, auch wenn sie (ungewöhnlich) über einen 14a-Übergabepunkt läuft
    const p2 = parseYaml(Y.replace('  - { von: KE2, nach: KE1, art: CLS }', '  - { id: XD10, typ: rj45_14a }\n  - { von: KE2, nach: XD10, art: CLS }\n  - { von: XD10, nach: KE1, art: CLS }').replace('datenverbindungen:\n  - { id: XD10, typ: rj45_14a }', '  - { id: XD10, typ: rj45_14a }\ndatenverbindungen:'))
    const plan2 = zeichnePlan(analysiere(p2), { modus: 'einpolig', farbig: true, netz: p2.netz, daten: p2.datenverbindungen })
    const cls2 = [...plan2.inhalt.matchAll(new RegExp(`<text [^>]*fill="([^"]+)"[^>]*>CLS</text>`, 'g'))].map((m) => m[1])
    expect(plan2.inhalt).toContain('-XD10')
    expect(cls2.length).toBeGreaterThan(0)
    expect(cls2).not.toContain(FARBE_14A)
    // allpolig schwarz-weiß bleibt schwarz
    const sw = zeichnePlan(analysiere(p), { modus: 'allpolig', farbig: false, netz: p.netz, daten: p.datenverbindungen })
    expect(sw.inhalt).not.toContain(FARBE_14A)
  })
})
