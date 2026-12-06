// Rendert ein Projekt-YAML wie die Planansicht mit Folgeblättern (A3, einpolig und allpolig):
// npm run render-blaetter -- projekt.yaml [ausgabeordner] [stromkreise je Blatt]
import { readFileSync, writeFileSync } from 'node:fs'
import { parseYaml } from '../src/model/yaml'
import { analysiere } from '../src/model/analyse'
import { zeichnePlaene } from '../src/schematic/blaetter'
import { erzeugeBlatt, VORLAGEN } from '../src/schematic/blatt'
const [datei, out = '.', max = '16'] = process.argv.slice(2)
const p = parseYaml(readFileSync(datei, 'utf8'))
const a = analysiere(p)
const v = VORLAGEN[0]
for (const modus of ['einpolig', 'allpolig'] as const) {
  const plaene = zeichnePlaene(a, { modus, farbig: true, netz: p.netz, daten: p.datenverbindungen, pa: p.potentialausgleich, schraenke: p.schraenke, tabelle: true, maxAbgaenge: Number(max) }, 1, v)
  plaene.forEach((plan, i) => writeFileSync(`${out}/${modus}-blatt${i + 1}.svg`, erzeugeBlatt(plan, p, modus, v, i + 1, plaene.length, true).svg))
}
