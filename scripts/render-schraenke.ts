// Rendert die Schrankblätter (Frontansicht, Beschriftungsstreifen) eines Projekt-YAML als SVG:
// npm run render-schraenke -- projekt.yaml [ausgabeordner] [vorlage]
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { parseYaml } from '../src/model/yaml'
import { VORLAGEN } from '../src/schematic/blatt'
import { schrankSeiten } from '../src/schematic/schrankBlatt'
const [datei, out = '.', vorlage = 'a3'] = process.argv.slice(2)
const p = parseYaml(readFileSync(datei, 'utf8'))
const v = VORLAGEN.find((x) => x.id === vorlage) ?? VORLAGEN[0]
const seiten = schrankSeiten(p, v)
mkdirSync(out, { recursive: true })
// Blätter eines früheren Laufs entfernen, damit keine veralteten Seiten stehen bleiben
for (const f of readdirSync(out)) if (/^schrank-blatt\d+\.svg$/.test(f)) rmSync(`${out}/${f}`)
seiten.forEach((s, i) => writeFileSync(`${out}/schrank-blatt${i + 1}.svg`, s(i + 1, seiten.length).svg))
