/**
 * Verbindung zum Drucker aus dem Browser (nur Chrome/Edge):
 * - Bluetooth: Web Serial über das SPP-Profil (Drucker vorher im Betriebssystem koppeln)
 * - USB: WebUSB, Druckerklasse (Bulk-Endpunkte)
 * Beide liefern denselben Bytestrom; die Rasterbefehle sind identisch.
 */

export interface Transport {
  art: 'bluetooth' | 'usb'
  /** wird aufgerufen, wenn die Verbindung von selbst abbricht */
  onEnde?: () => void
  name: string
  schreiben(d: Uint8Array): Promise<void>
  /** Genau n Byte lesen; wirft nach `ms` Millisekunden ohne vollständige Antwort */
  lesen(n: number, ms: number): Promise<Uint8Array>
  /** Bereits empfangene, noch nicht gelesene Bytes verwerfen */
  verwerfen(): void
  /** Laufendes Schreiben abbrechen, damit danach wieder geschrieben werden kann (falls möglich) */
  abbrechen?(): Promise<void>
  schliessen(): Promise<void>
}

// Minimale Typen für Web Serial und WebUSB (nicht in lib.dom enthalten)
interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>
  close(): Promise<void>
  readable: ReadableStream<Uint8Array> | null
  writable: WritableStream<Uint8Array> | null
  getInfo(): { bluetoothServiceClassId?: string | number; usbVendorId?: number }
}
interface SerialLike { requestPort(o?: { allowedBluetoothServiceClassIds?: string[]; filters?: { bluetoothServiceClassId?: string }[] }): Promise<SerialPortLike> }
interface UsbEndpointLike { endpointNumber: number; direction: 'in' | 'out'; type: string }
interface UsbAlternateLike { interfaceClass: number; endpoints: UsbEndpointLike[] }
interface UsbInterfaceLike { interfaceNumber: number; alternate: UsbAlternateLike; alternates: UsbAlternateLike[] }
interface UsbDeviceLike {
  productName?: string
  configuration: { interfaces: UsbInterfaceLike[] } | null
  open(): Promise<void>
  close(): Promise<void>
  selectConfiguration(n: number): Promise<void>
  claimInterface(n: number): Promise<void>
  releaseInterface(n: number): Promise<void>
  transferOut(ep: number, d: Uint8Array): Promise<{ status: string }>
  transferIn(ep: number, n: number): Promise<{ status: string; data?: DataView }>
}
interface UsbLike { requestDevice(o: { filters: { vendorId: number }[] }): Promise<UsbDeviceLike> }

const nav = () => navigator as unknown as { serial?: SerialLike; usb?: UsbLike }
export const bluetoothVerfuegbar = () => typeof navigator !== 'undefined' && !!nav().serial
export const usbVerfuegbar = () => typeof navigator !== 'undefined' && !!nav().usb

/** Serial Port Profile */
const SPP = '00001101-0000-1000-8000-00805f9b34fb'
const BROTHER = 0x04f9

/** Empfangspuffer mit Warten auf n Byte */
class Empfang {
  private daten: number[] = []
  private warten?: () => void
  rein(d: Uint8Array) { for (const b of d) this.daten.push(b); this.warten?.() }
  verwerfen() { this.daten = [] }
  async lesen(n: number, ms: number, holen?: () => Promise<void>): Promise<Uint8Array> {
    const ende = Date.now() + ms
    while (this.daten.length < n) {
      const rest = ende - Date.now()
      if (rest <= 0) throw new Error('Drucker antwortet nicht')
      if (holen) await Promise.race([holen(), new Promise((ok) => setTimeout(ok, rest))])
      else await new Promise<void>((ok) => { const t = setTimeout(ok, rest); this.warten = () => { clearTimeout(t); ok() } })
    }
    return Uint8Array.from(this.daten.splice(0, n))
  }
}

/** Bluetooth über Web Serial: Chrome zeigt gekoppelte Geräte mit SPP zur Auswahl */
export async function verbindeBluetooth(): Promise<Transport> {
  const serial = nav().serial
  if (!serial) throw new Error('Web Serial fehlt – bitte Chrome oder Edge verwenden')
  const port = await serial.requestPort({ allowedBluetoothServiceClassIds: [SPP] })
  await port.open({ baudRate: 115200 })
  const empfang = new Empfang()
  const reader = port.readable?.getReader()
  let offen = true
  const halter: { t?: Transport } = {}
  void (async () => {
    try {
      while (offen && reader) {
        const { value, done } = await reader.read()
        if (done) break
        if (value?.length) empfang.rein(value)
        else await new Promise((ok) => setTimeout(ok, 20)) // leere Stücke: nicht im Kreis drehen
      }
    } catch { /* Verbindung weg */ }
    if (offen) halter.t?.onEnde?.()
  })()
  const info = port.getInfo()
  /** Writer des laufenden Schreibens; abort() gibt die Sperre frei, Web Serial legt danach einen neuen Datenstrom an */
  let schreiber: WritableStreamDefaultWriter<Uint8Array> | undefined
  const t: Transport = {
    art: 'bluetooth',
    name: info.bluetoothServiceClassId ? 'Bluetooth' : 'serielle Schnittstelle',
    async schreiben(d) {
      const w = port.writable?.getWriter()
      if (!w) throw new Error('Schnittstelle nicht beschreibbar')
      schreiber = w
      try {
        // in Stücken, damit lange Aufträge den Bluetooth-Puffer nicht überfahren
        for (let i = 0; i < d.length; i += 512) await w.write(d.subarray(i, i + 512))
      } finally {
        if (schreiber === w) { schreiber = undefined; w.releaseLock() }
      }
    },
    async abbrechen() {
      const w = schreiber
      if (!w) return
      schreiber = undefined
      await w.abort().catch(() => undefined)
      try { w.releaseLock() } catch { /* schon frei */ }
    },
    lesen: (n, ms) => empfang.lesen(n, ms),
    verwerfen: () => empfang.verwerfen(),
    async schliessen() {
      offen = false
      try { await reader?.cancel() } catch { /* egal */ }
      reader?.releaseLock()
      await port.close()
    },
  }
  halter.t = t
  return t
}

/** USB über WebUSB (Druckerklasse 7) */
export async function verbindeUsb(): Promise<Transport> {
  const usb = nav().usb
  if (!usb) throw new Error('WebUSB fehlt – bitte Chrome oder Edge verwenden')
  const dev = await usb.requestDevice({ filters: [{ vendorId: BROTHER }] })
  await dev.open()
  let belegt: number | undefined
  const aufraeumen = async () => {
    if (belegt !== undefined) await dev.releaseInterface(belegt).catch(() => undefined)
    await dev.close().catch(() => undefined)
  }
  let intf: UsbInterfaceLike | undefined
  let aus: UsbEndpointLike | undefined
  let ein: UsbEndpointLike | undefined
  try {
    if (!dev.configuration) await dev.selectConfiguration(1)
    intf = dev.configuration?.interfaces.find((i) => i.alternates.some((a) => a.interfaceClass === 7)) ?? dev.configuration?.interfaces[0]
    if (!intf) throw new Error('Keine Druckerschnittstelle gefunden')
    try {
      await dev.claimInterface(intf.interfaceNumber)
      belegt = intf.interfaceNumber
    } catch (e) {
      throw new Error(`USB-Schnittstelle belegt (${(e as Error).message}). Unter Windows blockiert der Brother-Treiber den Zugriff, unter Linux ggf. das Modul usblp.`)
    }
    const alt = intf.alternates.find((a) => a.interfaceClass === 7) ?? intf.alternate
    aus = alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk')
    ein = alt.endpoints.find((e) => e.direction === 'in' && e.type === 'bulk')
    if (!aus || !ein) throw new Error('USB-Endpunkte des Druckers nicht gefunden')
  } catch (e) {
    await aufraeumen()
    throw e
  }
  const epAus = aus.endpointNumber
  const epEin = ein.endpointNumber
  const empfang = new Empfang()
  // nie zwei transferIn gleichzeitig: eine laufende Abfrage wird weiterverwendet
  let laufend: Promise<void> | undefined
  const holen = () => (laufend ??= (async () => {
    const r = await dev.transferIn(epEin, 64)
    if (r.data && r.data.byteLength) empfang.rein(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength))
    else await new Promise((ok) => setTimeout(ok, 100))
  })().finally(() => { laufend = undefined }))
  return {
    art: 'usb',
    name: dev.productName || 'USB',
    async schreiben(d) {
      for (let i = 0; i < d.length; i += 16384) await dev.transferOut(epAus, d.slice(i, i + 16384))
    },
    lesen: (n, ms) => empfang.lesen(n, ms, holen),
    verwerfen: () => empfang.verwerfen(),
    schliessen: aufraeumen,
  }
}
