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
