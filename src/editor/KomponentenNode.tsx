import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import type { Knoten } from '../model/analyse'
import type { TypDef } from '../model/library'
import type { Komponente } from '../model/types'
import { TypIcon } from './TypIcon'

export type KomponentenNodeData = {
  k: Komponente
  def: TypDef
  knoten?: Knoten
  meldung?: 'fehler' | 'warnung'
}
export type KomponentenNodeTyp = Node<KomponentenNodeData, 'komponente'>

export function KomponentenNode({ data, selected }: NodeProps<KomponentenNodeTyp>) {
  const { k, def, knoten, meldung } = data
  const kurz = def.kurz?.(k.params ?? {}) ?? ''
  const leiter = def.hilfs ? '' : def.potential ? 'PE' : knoten ? (knoten.dc ? 'DC' : knoten.pole === 3 ? '3~' : knoten.phase ?? '1~') : ''
  return (
    <div className={`kn ${selected ? 'sel' : ''} ${meldung ?? ''}`} style={{ ['--farbe' as string]: def.farbe }}>
      {!def.wurzel && !def.eigenversorgt && !def.potential && !def.hilfs && (def.zweiEingaenge
        ? <Handle type="target" id="strom-in" position={Position.Top} style={{ left: '30%' }} title="Eingang I (Netz)" />
        : <Handle type="target" id="strom-in" position={Position.Top} />)}
      {def.zweiEingaenge && <Handle type="target" id="strom-in2" position={Position.Top} style={{ left: '70%' }} className="ersatz-handle" title="Eingang II (Ersatzversorgung)" />}
      {def.zweiEingaenge && <span className="kn-eingang" style={{ left: 'calc(30% + 10px)' }}>I</span>}
      {def.zweiEingaenge && <span className="kn-eingang" style={{ left: 'calc(70% + 11px)' }}>II</span>}
      {def.pa && <Handle type="target" id="pa-in" position={Position.Left} className="pa-handle" title="Potentialausgleich (Eingang)" />}
      {def.pa && <Handle type="source" id="pa-out" position={Position.Right} className="pa-handle" title="Potentialausgleich ziehen" />}
      {def.daten && <Handle type="target" id="daten-in" position={Position.Left} className="daten-handle" title="Datenverbindung (Eingang)" />}
      {def.daten && <Handle type="source" id="daten-out" position={Position.Right} className="daten-handle" title="Datenverbindung ziehen" />}
      {/* verdeckte Gegenstücke, damit Hilfsleitungen an der jeweils günstigeren Seite ansetzen können */}
      {def.pa && <Handle type="source" id="pa-out-l" position={Position.Left} className="pa-handle verdeckt" isConnectable={false} />}
      {def.pa && <Handle type="target" id="pa-in-r" position={Position.Right} className="pa-handle verdeckt" isConnectable={false} />}
      {def.daten && <Handle type="source" id="daten-out-l" position={Position.Left} className="daten-handle verdeckt" isConnectable={false} />}
      {def.daten && <Handle type="target" id="daten-in-r" position={Position.Right} className="daten-handle verdeckt" isConnectable={false} />}
      <div className="kn-kopf">
        <TypIcon art={def.icon ?? def.symbol} />
        <span>{def.label}</span>
        {leiter && <span className="kn-leiter">{leiter}</span>}
      </div>
      <div className="kn-rumpf">
        <div className="kn-bmk">{knoten?.bmk ?? k.id}{k.fest && <span className="kn-fest" title="ID festgeschrieben"> 🔒</span>}</div>
        {k.name && <div className="kn-name">{k.name}</div>}
        {kurz.trim() && <div className="kn-kurz">{kurz}</div>}
      </div>
      {def.kinder && <Handle type="source" id="strom-out" position={Position.Bottom} />}
    </div>
  )
}
