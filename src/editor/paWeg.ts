/** Rechteck eines Knotens im Node-Editor */
export interface Box { x: number; y: number; w: number; h: number }

/** Abstand des Knicks vom Anschluss */
export const STUMMEL = 14
/** Abstand der Leitung unter den Knoten, die sie unterquert */
export const UNTER = 22

/**
 * Höhe, auf der eine Potentialausgleichsleitung waagerecht läuft: knapp unter allen Knoten,
 * die zwischen den beiden Knicken liegen (die beiden Endknoten selbst ausgenommen).
 * Ohne Hindernis bleibt sie auf Höhe des tieferen Anschlusses.
 */
export function kanalHoehe(xa: number, xb: number, ya: number, yb: number, hindernisse: Box[]): number {
  const lo = Math.min(xa, xb), hi = Math.max(xa, xb)
  let y = Math.max(ya, yb)
  for (const b of hindernisse) if (b.x < hi && b.x + b.w > lo) y = Math.max(y, b.y + b.h + UNTER)
  return y
}

/** Seite eines seitlichen Anschlusses: -1 links, +1 rechts */
export type Richtung = -1 | 1

/**
 * Orthogonaler Weg einer PA-Leitung zwischen zwei seitlichen Anschlüssen.
 * Der Knick sitzt direkt am Anschluss (nach {@link STUMMEL}), nicht in der Mitte.
 * Zeigen beide Anschlüsse zueinander, läuft die Leitung auf Höhe `kanal` (unter den Knoten);
 * zeigen beide zur selben Seite, geht sie außen herum (kürzester Bogen).
 */
export function paPunkte(
  s: { x: number; y: number; r: Richtung },
  t: { x: number; y: number; r: Richtung },
  kanal: number,
): { x: number; y: number }[] {
  if (s.r === t.r) {
    const x = s.r > 0 ? Math.max(s.x, t.x) + STUMMEL : Math.min(s.x, t.x) - STUMMEL
    return vereinfachen([{ x: s.x, y: s.y }, { x, y: s.y }, { x, y: t.y }, { x: t.x, y: t.y }])
  }
  let xs = s.x + s.r * STUMMEL, xt = t.x + t.r * STUMMEL
  // Spalt zwischen den Knoten zu schmal für zwei Stummel: in seiner Mitte knicken, nie im Gegenknoten
  if ((xt - xs) * s.r < 0) xs = xt = (s.x + t.x) / 2
  const y = Math.max(kanal, s.y, t.y)
  return vereinfachen([{ x: s.x, y: s.y }, { x: xs, y: s.y }, { x: xs, y }, { x: xt, y }, { x: xt, y: t.y }, { x: t.x, y: t.y }])
}

/** Entfernt doppelte Punkte und Zwischenpunkte auf einer Geraden */
function vereinfachen(p: { x: number; y: number }[]) {
  const r: { x: number; y: number }[] = []
  for (const q of p) {
    const a = r[r.length - 1]
    if (a && Math.abs(a.x - q.x) < 0.5 && Math.abs(a.y - q.y) < 0.5) continue
    const b = r[r.length - 2]
    if (a && b && ((Math.abs(b.x - a.x) < 0.5 && Math.abs(a.x - q.x) < 0.5) || (Math.abs(b.y - a.y) < 0.5 && Math.abs(a.y - q.y) < 0.5))) r.pop()
    r.push(q)
  }
  return r
}
