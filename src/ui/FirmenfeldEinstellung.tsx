import { useRef, useState } from 'react'
import { firmenfeldAendern, useFirmenfeld, type Firmenfeld } from '../einstellungen/firmenfeld'
import { LOGO_TYPEN, logoAusDatei, useLogo } from '../einstellungen/logo'

/** Abschnitt in ⚙ Einstellungen: Firmenfeld für Etiketten im Reiter Tools */
export function FirmenfeldEinstellung() {
  const feld = useFirmenfeld()
  const schriftfeldLogo = useLogo()
  const [firma, setFirma] = useState('')
  const [form, setForm] = useState('')
  const [fehler, setFehler] = useState<string>()
  const [laedt, setLaedt] = useState(false)
  const eingabe = useRef<HTMLInputElement>(null)
  /** Feld, in dem gerade getippt wird; nur dieses wird nicht aus dem Speicher überschrieben */
  const [fokus, setFokus] = useState<'firma' | 'form'>()

  // Angezeigt wird der gespeicherte Stand (auch aus anderen Tabs), nur im Feld mit dem Fokus die eigene Eingabe
  const firmaWert = fokus === 'firma' ? firma : feld.firma
  const formWert = fokus === 'form' ? form : feld.form

  /** speichert nur die geänderten Felder; der Speicher führt sie mit dem neuesten Stand zusammen */
  const speichern = (aenderung: Partial<Firmenfeld>) => {
    setFehler(undefined)
    return firmenfeldAendern(aenderung).catch((e: Error) => setFehler(e.message))
  }

  const gewaehlt = async (f: File | undefined) => {
    if (!f) return
    setFehler(undefined)
    setLaedt(true)
    try {
      await speichern({ logo: await logoAusDatei(f) })
    } catch (e) {
      setFehler((e as Error).message)
    } finally {
      setLaedt(false)
      if (eingabe.current) eingabe.current.value = ''
    }
  }

  return (
    <section className="dialog-abschnitt">
      <h3>Firmenfeld für Etiketten</h3>
      <p className="dialog-hinweis">
        Schwarzes Feld rechts an den Etiketten im Reiter Tools: Logo weiß auf schwarz, Firma (bricht nach einem Bindestrich um)
        und Gesellschaftsform hochkant am rechten Rand. Wird nur in diesem Browser gespeichert.
      </p>
      <div className="firmenfeld-logo">
        <div className="logo-vorschau">
          {feld.logo ? <img src={feld.logo.daten} alt="Logo für Etiketten" /> : <span>Kein Logo</span>}
        </div>
        <div className="dialog-knoepfe">
          <input ref={eingabe} type="file" accept={[...LOGO_TYPEN, '.svg', '.png', '.jpg', '.jpeg'].join(',')} hidden onChange={(e) => void gewaehlt(e.target.files?.[0])} />
          <button className="primaer" onClick={() => eingabe.current?.click()} disabled={laedt}>{laedt ? 'Lese…' : feld.logo ? 'Anderes Logo…' : 'Logo wählen…'}</button>
          {schriftfeldLogo && schriftfeldLogo.daten !== feld.logo?.daten && <button disabled={laedt} onClick={() => void speichern({ logo: schriftfeldLogo })}>Logo aus Schriftfeld übernehmen</button>}
          {feld.logo && <button disabled={laedt} onClick={() => void speichern({ logo: undefined })}>Logo entfernen</button>}
        </div>
      </div>
      <label className="firmenfeld-zeile">Firma
        <input value={firmaWert} maxLength={60} placeholder="z. B. Elektro-Glaser" onFocus={() => { setFirma(feld.firma); setFokus('firma') }} onBlur={() => setFokus(undefined)} onChange={(e) => { setFirma(e.target.value); void speichern({ firma: e.target.value }) }} />
      </label>
      <label className="firmenfeld-zeile">Gesellschaftsform (hochkant)
        <input value={formWert} maxLength={20} placeholder="z. B. GmbH" onFocus={() => { setForm(feld.form); setFokus('form') }} onBlur={() => setFokus(undefined)} onChange={(e) => { setForm(e.target.value); void speichern({ form: e.target.value }) }} />
      </label>
      <p className="dialog-hinweis">Alles am Logo, was nicht weiß oder transparent ist, wird im schwarzen Feld ausgespart (also weiß), auch helle Farben.</p>
      {fehler && <div className="dialog-fehler">{fehler}</div>}
    </section>
  )
}
