import { BaseEdge, EdgeLabelRenderer, Position, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react'
import { paPunkte } from './paWeg'

export type PaKanteTyp = Edge<{ label?: string; kanal?: number }, 'pa'>

/**
 * Potentialausgleichsleitung: knickt direkt am Anschluss ab und läuft
 * waagerecht unter den dazwischenliegenden Knoten durch.
 */
export function PaKante(props: EdgeProps<PaKanteTyp>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, style, markerEnd, interactionWidth } = props
  const seitlich = (p: Position) => p === Position.Left || p === Position.Right
  let pfad: string, lx: number, ly: number, senkrecht = false
  if (seitlich(sourcePosition) && seitlich(targetPosition)) {
    const r = (p: Position) => (p === Position.Right ? 1 : -1) as 1 | -1
    const pkt = paPunkte({ x: sourceX, y: sourceY, r: r(sourcePosition) }, { x: targetX, y: targetY, r: r(targetPosition) }, data?.kanal ?? -Infinity)
    pfad = pkt.map((q, i) => `${i ? 'L' : 'M'} ${q.x} ${q.y}`).join(' ')
    // Beschriftung am längsten Stück: waagerecht darüber, senkrecht daneben
    let best = { l: -1, x: (sourceX + targetX) / 2, y: (sourceY + targetY) / 2, senkrecht: false }
    for (let i = 1; i < pkt.length; i++) {
      const a = pkt[i - 1], b = pkt[i]
      const l = Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
      if (l > best.l) best = { l, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, senkrecht: Math.abs(a.x - b.x) < 0.5 }
    }
    lx = best.x; ly = best.y; senkrecht = best.senkrecht
  } else {
    // Anschluss oben/unten (Gerät ohne PA-Klemme): klassische Stufenkante
    ;[pfad, lx, ly] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 0, offset: 14 })
  }
  return (
    <>
      <BaseEdge id={id} path={pfad} markerEnd={markerEnd} style={style} interactionWidth={interactionWidth} />
      {data?.label && (
        <EdgeLabelRenderer>
          <div className="pa-label nodrag nopan" style={{ transform: senkrecht ? `translate(4px, -50%) translate(${lx}px, ${ly}px)` : `translate(-50%, -100%) translate(${lx}px, ${ly - 2}px)` }}>
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
