// Rendert die Dokumentationsmappen aller Schränke eines Projekt-YAML als SVG:
// npm run render-mappen -- projekt.yaml [ausgabeordner] [vorlage]
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { parseYaml } from '../src/model/yaml'
import { VORLAGEN } from '../src/schematic/blatt'
import { alleMappen } from '../src/schematic/mappe'
const [datei, out = '.', vorlage = 'a3'] = process.argv.slice(2)
const p = parseYaml(readFileSync(datei, 'utf8'))
const v = VORLAGEN.find((x) => x.id === vorlage) ?? VORLAGEN[0]
const mappen = alleMappen(p, { vorlage: v, modi: ['einpolig'], farbig: true, tabelle: true, maxAbgaenge: vorlage.startsWith('a4') ? 10 : 16 })
mkdirSync(out, { recursive: true })
for (const f of readdirSync(out)) if (/^mappe\d+-blatt\d+\.svg$/.test(f)) rmSync(`${out}/${f}`)
for (const m of mappen) m.blaetter.forEach((b, i) => writeFileSync(`${out}/mappe${m.schrank.nr}-blatt${i + 1}.svg`, b.svg))
