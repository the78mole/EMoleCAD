// Rendert die Schrankblätter (Frontansicht, Beschriftungsstreifen) eines Projekt-YAML als SVG:
// npm run render-schraenke -- projekt.yaml [ausgabeordner] [vorlage]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseYaml } from '../src/model/yaml'
import { VORLAGEN } from '../src/schematic/blatt'
import { schrankSeiten } from '../src/schematic/schrankBlatt'
const [datei, out = '.', vorlage = 'a3'] = process.argv.slice(2)
const p = parseYaml(readFileSync(datei, 'utf8'))
const v = VORLAGEN.find((x) => x.id === vorlage) ?? VORLAGEN[0]
const seiten = schrankSeiten(p, v)
mkdirSync(out, { recursive: true })
seiten.forEach((s, i) => writeFileSync(`${out}/schrank-blatt${i + 1}.svg`, s(i + 1, seiten.length).svg))
