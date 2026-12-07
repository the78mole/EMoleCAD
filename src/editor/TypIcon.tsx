import type { SymbolArt } from '../model/library'

/** Kleine Piktogramme für Bibliothek und Knoten */
export function TypIcon({ art, groesse = 18 }: { art: SymbolArt; groesse?: number }) {
  const s = { stroke: 'currentColor', strokeWidth: 1.4, fill: 'none', strokeLinecap: 'round' as const }
  let inhalt
  switch (art) {
    case 'klemme':
      inhalt = <><line x1="10" y1="1" x2="10" y2="19" {...s} /><rect x="4" y="6" width="12" height="8" {...s} /><circle cx="10" cy="10" r="2.2" {...s} fill="#fff" /></>
      break
    case 'hak':
    case 'sicherung':
      inhalt = <><line x1="10" y1="1" x2="10" y2="19" {...s} /><rect x="7" y="5" width="6" height="10" {...s} /></>
      break
    case 'zaehler':
      inhalt = <><rect x="2" y="4" width="16" height="12" {...s} /><text x="10" y="13" fontSize="6.5" textAnchor="middle" fill="currentColor" fontWeight="bold">kWh</text></>
      break
    case 'sls': case 'ls': case 'trenner':
      inhalt = <><line x1="10" y1="1" x2="10" y2="6" {...s} /><line x1="10" y1="14" x2="10" y2="19" {...s} /><line x1="10" y1="14" x2="5" y2="6" {...s} />{art !== 'trenner' && <><line x1="8" y1="4" x2="12" y2="8" {...s} /><line x1="8" y1="8" x2="12" y2="4" {...s} /></>}{art === 'trenner' && <circle cx="10" cy="5" r="1.4" {...s} />}</>
      break
    case 'umschalter':
      inhalt = <><line x1="6" y1="1" x2="6" y2="7" {...s} /><path d="M 18 3 H 13 V 7" {...s} /><line x1="8" y1="15" x2="8" y2="19" {...s} /><line x1="8" y1="15" x2="10" y2="6" {...s} /></>
      break
    case 'generator':
      inhalt = <><circle cx="10" cy="10" r="7.5" {...s} /><text x="10" y="11.5" fontSize="7" textAnchor="middle" fill="currentColor" fontWeight="bold">G</text><text x="10" y="17" fontSize="6" textAnchor="middle" fill="currentColor">~</text></>
      break
    case 'rcd': case 'rcbo':
      inhalt = <><line x1="10" y1="1" x2="10" y2="5" {...s} /><line x1="10" y1="11" x2="10" y2="19" {...s} /><line x1="10" y1="11" x2="5" y2="5" {...s} /><ellipse cx="10" cy="15" rx="5" ry="2" {...s} /></>
      break
    case 'spd':
      inhalt = <><rect x="7" y="3" width="6" height="11" {...s} /><line x1="5" y1="13" x2="15" y2="4" {...s} /><line x1="5" y1="17" x2="15" y2="17" {...s} /><line x1="7.5" y1="19" x2="12.5" y2="19" {...s} /></>
      break
    case 'wechselrichter': case 'pvgen':
      inhalt = <><rect x="2" y="2" width="16" height="16" {...s} /><line x1="2" y1="18" x2="18" y2="2" {...s} /><text x="4" y="8" fontSize="6" fill="currentColor">{art === 'pvgen' ? 'PV' : '='}</text><text x="16" y="16" fontSize="6" textAnchor="end" fill="currentColor">{art === 'pvgen' ? '=' : '~'}</text></>
      break
    case 'speicher':
      inhalt = <><rect x="2" y="4" width="16" height="12" {...s} /><line x1="6" y1="9" x2="14" y2="9" {...s} /><line x1="8" y1="12" x2="12" y2="12" {...s} strokeWidth={2.2} /></>
      break
    case 'pas':
      inhalt = <><rect x="2" y="7" width="16" height="4" {...s} /><line x1="10" y1="11" x2="10" y2="14" {...s} /><line x1="5" y1="14" x2="15" y2="14" {...s} /><line x1="7" y1="16.5" x2="13" y2="16.5" {...s} /><line x1="9" y1="19" x2="11" y2="19" {...s} /></>
      break
    case 'wandler':
      inhalt = <><line x1="10" y1="1" x2="10" y2="19" {...s} /><circle cx="10" cy="10" r="4.5" {...s} /><line x1="13" y1="7" x2="17" y2="4" {...s} /></>
      break
    case 'schuetz':
      inhalt = <><line x1="10" y1="1" x2="10" y2="6" {...s} /><line x1="10" y1="14" x2="10" y2="19" {...s} /><line x1="10" y1="14" x2="5" y2="6" {...s} /><path d="M 8.3 4.5 A 1.7 1.7 0 0 0 11.7 4.5" {...s} /><rect x="1" y="8.5" width="3" height="3" {...s} /></>
      break
    case 'stromstoss': case 'treppenlicht':
      inhalt = <><line x1="12" y1="1" x2="12" y2="6" {...s} /><line x1="12" y1="14" x2="12" y2="19" {...s} /><line x1="12" y1="14" x2="7" y2="6" {...s} /><line x1="5" y1="10" x2="9.5" y2="10" {...s} strokeDasharray="1.5 1" /><rect x="0.8" y="7.5" width="4.4" height="5" {...s} />{art === 'stromstoss' ? <path d="M 1.6 11.5 H 2.4 V 8.6 H 3.6 V 11.5 H 4.4" {...s} strokeWidth={0.9} /> : <text x="3" y="11.6" fontSize="4.5" textAnchor="middle" fill="currentColor">t</text>}</>
      break
    case 'trafo':
      inhalt = <><line x1="10" y1="1" x2="10" y2="4" {...s} /><circle cx="10" cy="7.5" r="3.8" {...s} /><circle cx="10" cy="12.5" r="3.8" {...s} /><line x1="10" y1="16.3" x2="10" y2="19" {...s} /></>
      break
    case 'steckdose':
      inhalt = <><line x1="10" y1="1" x2="10" y2="8" {...s} /><line x1="4" y1="8" x2="16" y2="8" {...s} /><path d="M 5 15 A 5 5 0 0 1 15 15" {...s} /></>
      break
    case 'leuchte':
      inhalt = <><line x1="10" y1="1" x2="10" y2="10" {...s} /><line x1="5" y1="5" x2="15" y2="15" {...s} /><line x1="5" y1="15" x2="15" y2="5" {...s} /></>
      break
    case 'messumformer':
      inhalt = <><rect x="2" y="2" width="16" height="16" {...s} /><line x1="2" y1="18" x2="18" y2="2" {...s} /><text x="3.5" y="8" fontSize="5" fill="currentColor">U,I</text><text x="17" y="16" fontSize="5" textAnchor="end" fill="currentColor">mA</text></>
      break
    case 'rj45':
      inhalt = <><rect x="1.5" y="5" width="17" height="10" {...s} /><path d="M 4 13 V 8 H 5.5 V 7 H 7.5 V 8 H 9 V 13 Z" {...s} strokeWidth={1} /><path d="M 11 13 V 8 H 12.5 V 7 H 14.5 V 8 H 16 V 13 Z" {...s} strokeWidth={1} /></>
      break
    case 'klemmleiste':
      inhalt = <><rect x="3" y="7" width="14" height="6" {...s} /><circle cx="6.5" cy="10" r="1.3" {...s} /><circle cx="10" cy="10" r="1.3" {...s} /><circle cx="13.5" cy="10" r="1.3" {...s} /></>
      break
    case 'verteiler':
      inhalt = <><rect x="2" y="3" width="16" height="14" {...s} strokeDasharray="2 1.5" /><text x="10" y="13" fontSize="6.5" textAnchor="middle" fill="currentColor" fontWeight="bold">UV</text></>
      break
    default: {
      const t = { wallbox: 'EV', waermepumpe: 'WP', steuerbox: 'SB', smgw: 'GW', fernwirk: 'FW' }[art as string]
      inhalt = <><rect x="2" y="3" width="16" height="14" {...s} />{t ? <text x="10" y="13" fontSize="6.5" textAnchor="middle" fill="currentColor" fontWeight="bold">{t}</text> : <><line x1="6" y1="6" x2="14" y2="14" {...s} /><line x1="6" y1="14" x2="14" y2="6" {...s} /></>}</>
    }
  }
  return <svg width={groesse} height={groesse} viewBox="0 0 20 20" className="typ-icon">{inhalt}</svg>
}
