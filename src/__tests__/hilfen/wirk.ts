import type { Plan } from '../../schematic/render'
import { WIRK } from '../../schematic/schaltzeichen'

export interface Strich { x1: number; y1: number; x2: number; y2: number }

/** Alle Wirkverbindungen (fein gestrichelte Linien) eines Plans mit ihren Endpunkten */
export function wirkverbindungen(inhalt: string): Strich[] {
  const re = new RegExp(`<line x1="([-\\d.]+)" y1="([-\\d.]+)" x2="([-\\d.]+)" y2="([-\\d.]+)"[^>]*stroke-dasharray="${WIRK.strich}"`, 'g')
  return [...inhalt.matchAll(re)].map((m) => ({ x1: +m[1], y1: +m[2], x2: +m[3], y2: +m[4] }))
}

/** Waagrechte Wirkverbindungen im Symbolbereich der Komponente `id` (Lage aus plan.orte) */
export function wirkAmGeraet(plan: Plan, id: string): Strich[] {
  const o = plan.orte?.get(id)
  if (!o) throw new Error(`${id} nicht im Plan`)
  return wirkverbindungen(plan.inhalt).filter((s) =>
    Math.abs(s.y1 - s.y2) < 0.01 && Math.abs(s.y1 - o.y) < 7 && Math.min(s.x1, s.x2) > o.x - 16 && Math.max(s.x1, s.x2) < o.x + 12)
}

export const laenge = (s: Strich) => Math.abs(s.x2 - s.x1)

/** Feste Kontakte der geschalteten Pole der Komponente `id`: senkrechte Leiterstücke von 3,5 mm Länge,
 *  die oben im Symbolbereich enden (Ende des festen Kontakts). xs aufsteigend, ya = Kontaktende. */
export function festeKontakte(plan: Plan, id: string): { xs: number[]; ya: number } {
  const o = plan.orte!.get(id)!
  const re = /<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"(?![^>]*stroke-dasharray)/g
  const stuecke = [...plan.inhalt.matchAll(re)].map((m) => ({ x1: +m[1], y1: +m[2], x2: +m[3], y2: +m[4] }))
    .filter((s) => s.x1 === s.x2 && Math.abs(Math.abs(s.y2 - s.y1) - 3.5) < 0.01 && Math.abs(s.x1 - o.x) < 12 && o.y - Math.max(s.y1, s.y2) > 2 && o.y - Math.max(s.y1, s.y2) < 5)
  const xs = [...new Set(stuecke.map((s) => s.x1))].sort((a, b) => a - b)
  return { xs, ya: Math.max(...stuecke.map((s) => Math.max(s.y1, s.y2))) }
}

/** Erwartete Wirkverbindung: von der Mitte des ersten bis zur Mitte des letzten Schaltstücks
 *  (Schaltstück allpolig von (x, ya + 7) nach (x − 2, ya + 0,6)) */
export function erwarteteWirk(k: { xs: number[]; ya: number }): Strich {
  const y = k.ya + 3.8
  return { x1: k.xs[0] - 1, y1: y, x2: k.xs[k.xs.length - 1] - 1, y2: y }
}

/** Linie liegt (richtungsunabhängig) auf den erwarteten Endpunkten */
export function passtZu(s: Strich, e: Strich, tol = 0.05) {
  const [a, b] = s.x1 <= s.x2 ? [[s.x1, s.y1], [s.x2, s.y2]] : [[s.x2, s.y2], [s.x1, s.y1]]
  const ok = [a[0] - e.x1, a[1] - e.y1, b[0] - e.x2, b[1] - e.y2].every((d) => Math.abs(d) <= tol)
  if (!ok) throw new Error(`Wirkverbindung ${JSON.stringify(s)} statt ${JSON.stringify(e)}`)
}
