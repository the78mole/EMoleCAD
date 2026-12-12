import { kettendruckSetzen, statusAbfragen, trennen, useDrucker, verbinden, vorschub, warteAbbrechen } from '../druck/drucker'
import { bluetoothVerfuegbar, usbVerfuegbar } from '../druck/transport'

/** Verbindung zum Brother P-touch (PT-E560BT u. a.): Bluetooth oder USB, Kettendruck, Vorschub & Schnitt */
export function DruckerLeiste() {
  const d = useDrucker()
  const bt = bluetoothVerfuegbar()
  const usb = usbVerfuegbar()
  return (
    <div className="druck-leiste">
      <b>P-touch</b>
      {d.transport ? (
        <>
          <span className="druck-verbunden" title={d.transport.art === 'usb' ? 'über USB' : 'über Bluetooth'}>{d.transport.art === 'usb' ? 'USB' : 'Bluetooth'} verbunden</span>
          <button onClick={() => void statusAbfragen()} disabled={d.beschaeftigt} title="Eingelegtes Band und Fehler abfragen">Band abfragen</button>
          <button onClick={() => void vorschub()} disabled={d.beschaeftigt} title="Letztes Etikett aus dem Kettendruck ausgeben und abschneiden">Vorschub &amp; Schnitt</button>
          {d.beschaeftigt
            ? <button onClick={warteAbbrechen} title="Warten auf den Drucker abbrechen">Abbrechen</button>
            : <button onClick={() => void trennen()}>Trennen</button>}
        </>
      ) : (
        <>
          <button onClick={() => void verbinden('bluetooth')} disabled={!bt || d.beschaeftigt} title={bt ? 'Gekoppelten Drucker über Bluetooth (SPP) wählen – vorher im Betriebssystem koppeln' : 'Web Serial fehlt – nur in Chrome oder Edge'}>Bluetooth verbinden</button>
          <button onClick={() => void verbinden('usb')} disabled={!usb || d.beschaeftigt} title={usb ? 'Drucker über USB-C wählen' : 'WebUSB fehlt – nur in Chrome oder Edge'}>USB verbinden</button>
        </>
      )}
      <label title="Das letzte Etikett bleibt im Gerät und wird erst beim nächsten Druck abgeschnitten – spart rund 25 mm Vorlauf je Auftrag">
        <input type="checkbox" checked={d.kettendruck} onChange={(e) => kettendruckSetzen(e.target.checked)} /> Kettendruck
      </label>
      {!bt && !usb && <span className="druck-meldung fehler">Direktdruck nur in Chrome oder Edge</span>}
      {d.meldung && <span className={`druck-meldung${d.fehler ? ' fehler' : ''}`}>{d.meldung}</span>}
    </div>
  )
}
