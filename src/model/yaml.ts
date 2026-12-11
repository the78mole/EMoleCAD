import YAML from 'yaml'
import { TYPEN, poleMitN } from './library'
import { brauchtAdapter, komponentenMap, sortierteBelegung } from './schrank'
import { FELD_VORLAGEN, LEITUNGSTYPEN, NAR_ARTEN, NETZFORMEN, SCHRANK_ARTEN, type Belegung, type Feld, type FeldVorlage, type NarArt, type NpeLage, type Schrank, type SchrankArt, type Datenverbindung, type Komponente, type Leitungstyp, type PaVerbindung, type Projekt, type ParamWert } from './types'

export class YamlFehler extends Error {
  zeile?: number
  constructor(msg: string, zeile?: number) {
    super(msg)
    this.zeile = zeile
  }
}

export function leeresProjekt(): Projekt {
  return { projekt: { titel: 'Neues Projekt' }, netz: { form: 'TN-C-S', spannung: '230/400 V' }, komponenten: [] }
}

function istObjekt(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** Erlaubte Werte für `logo`: Bild als Base64-data:-URL oder https-Adresse */
export const LOGO_DATEN_URL = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/
/** Obergrenze für eingebettete Bilddaten (wie beim Logo in den Einstellungen) */
export const LOGO_MAX_ZEICHEN = 1_500_000
export function istLogoWert(v: string): boolean {
  if (v.startsWith('data:')) return v.length <= LOGO_MAX_ZEICHEN && LOGO_DATEN_URL.test(v)
  try { return new URL(v).protocol === 'https:' && !/\s/.test(v) } catch { return false }
}

/** Erlaubte Werte für `gist`: Web-Adresse ohne Leerzeichen (http nur für die lokale Entwicklung) */
export function istGistWert(v: string): boolean {
  try {
    const u = new URL(v)
    // nur EMoleCAD-Links auf ein Gist (#gist=<hex-id>), keine beliebigen Seiten
    return ['https:', 'http:'].includes(u.protocol) && !/\s/.test(v) && v.length <= GIST_MAX_ZEICHEN && /^#gist=[0-9a-f]{20,40}(&(lesen|bearbeiten))?$/i.test(u.hash)
  } catch { return false }
}
/** Obergrenze für `gist:`, damit der QR-Code (Version ≤ 10) lesbar bleibt */
export const GIST_MAX_ZEICHEN = 200

export function parseYaml(text: string): Projekt {
  const doc = YAML.parseDocument(text, { prettyErrors: false })
  if (doc.errors.length) {
    const e = doc.errors[0]
    throw new YamlFehler(e.message.split('\n')[0], e.linePos?.[0]?.line)
  }
  const roh = doc.toJS() as unknown
  if (roh == null) return leeresProjekt()
  if (!istObjekt(roh)) throw new YamlFehler('Wurzel muss ein Objekt sein (projekt, netz, komponenten)')

  const p = leeresProjekt()
  if (roh.projekt !== undefined) {
    if (!istObjekt(roh.projekt)) throw new YamlFehler('"projekt" muss ein Objekt sein')
    p.projekt = Object.fromEntries(Object.entries(roh.projekt).map(([k, v]) => [k, v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '')]))
  }
  if (roh.netz !== undefined) {
    if (!istObjekt(roh.netz)) throw new YamlFehler('"netz" muss ein Objekt sein')
    const form = String(roh.netz.form ?? 'TN-C-S')
    if (!(NETZFORMEN as string[]).includes(form)) throw new YamlFehler(`Unbekannte Netzform "${form}" (erlaubt: ${NETZFORMEN.join(', ')})`)
    p.netz = { form: form as Projekt['netz']['form'], spannung: roh.netz.spannung ? String(roh.netz.spannung) : undefined }
  }
  if (roh.logo !== undefined && roh.logo !== null && roh.logo !== '') {
    if (typeof roh.logo !== 'string' || !istLogoWert(roh.logo.trim())) throw new YamlFehler('"logo" muss ein Bild als data:-URL (PNG, JPG oder SVG, Base64) oder eine https-Adresse sein')
    p.logo = roh.logo.trim()
  }
  if (roh.gist !== undefined && roh.gist !== null && roh.gist !== '') {
    if (typeof roh.gist !== 'string' || !istGistWert(roh.gist.trim())) throw new YamlFehler('"gist" muss ein EMoleCAD-Link auf ein Gist sein (https://…/#gist=<id>&lesen)')
    p.gist = roh.gist.trim()
  }
  const ks = roh.komponenten ?? []
  if (!Array.isArray(ks)) throw new YamlFehler('"komponenten" muss eine Liste sein')
  p.komponenten = ks.map((k, i) => komponenteAus(k, i))

  if (roh.datenverbindungen !== undefined && roh.datenverbindungen !== null) {
    if (!Array.isArray(roh.datenverbindungen)) throw new YamlFehler('"datenverbindungen" muss eine Liste sein')
    p.datenverbindungen = roh.datenverbindungen.map((d, i): Datenverbindung => {
      if (!istObjekt(d) || !d.von || !d.nach) throw new YamlFehler(`Datenverbindung #${i + 1}: "von" und "nach" sind nötig`)
      const v: Datenverbindung = { von: String(d.von), nach: String(d.nach) }
      if (d.art) v.art = String(d.art)
      if (d.typ !== undefined && d.typ !== null && d.typ !== '' && d.typ !== 'daten') {
        if (!LEITUNGSTYPEN.includes(String(d.typ) as Leitungstyp)) throw new YamlFehler(`Datenverbindung #${i + 1}: typ muss ${LEITUNGSTYPEN.join(', ')} sein`)
        v.typ = String(d.typ) as Leitungstyp
      }
      if (d.kabel) v.kabel = String(d.kabel)
      if (d.klemmeVon !== undefined && d.klemmeVon !== null && d.klemmeVon !== '') v.klemmeVon = String(d.klemmeVon)
      if (d.klemmeNach !== undefined && d.klemmeNach !== null && d.klemmeNach !== '') v.klemmeNach = String(d.klemmeNach)
      return v
    })
  }
  if (roh.potentialausgleich !== undefined && roh.potentialausgleich !== null) {
    if (!Array.isArray(roh.potentialausgleich)) throw new YamlFehler('"potentialausgleich" muss eine Liste sein')
    p.potentialausgleich = roh.potentialausgleich.map((d, i): PaVerbindung => {
      if (!istObjekt(d) || !d.von || !d.nach) throw new YamlFehler(`Potentialausgleich #${i + 1}: "von" und "nach" sind nötig`)
      const v: PaVerbindung = { von: String(d.von), nach: String(d.nach) }
      if (d.querschnitt !== undefined && d.querschnitt !== null && d.querschnitt !== '') v.querschnitt = String(d.querschnitt)
      return v
    }).filter((v, i, alle) => alle.findIndex((w) => (w.von === v.von && w.nach === v.nach) || (w.von === v.nach && w.nach === v.von)) === i) // ungerichtet, Doppelte entfernen
  }
  if (roh.editor !== undefined && istObjekt(roh.editor)) {
    p.editor = {}
    for (const [id, pos] of Object.entries(roh.editor)) {
      if (Array.isArray(pos) && pos.length === 2) p.editor[id] = { x: Number(pos[0]), y: Number(pos[1]) }
      else if (istObjekt(pos)) p.editor[id] = { x: Number(pos.x), y: Number(pos.y) }
    }
  }
  if (roh.schraenke !== undefined && roh.schraenke !== null) {
    if (!Array.isArray(roh.schraenke)) throw new YamlFehler('"schraenke" muss eine Liste sein')
    p.schraenke = roh.schraenke.map((s, i) => schrankAus(s, i))
    const nrn = p.schraenke.map((s) => s.nr)
    const doppelt = nrn.find((n, i) => nrn.indexOf(n) !== i)
    if (doppelt !== undefined) throw new YamlFehler(`Schrank ${doppelt} gibt es doppelt`)
    doppelteEinbauten(p.schraenke)
  }
  return p
}

function ganzzahl(v: unknown, wo: string, min: number, max: number): number {
  const n = Number(v)
  if (!Number.isInteger(n) || n < min || n > max) throw new YamlFehler(`${wo} muss eine ganze Zahl von ${min} bis ${max} sein`)
  return n
}

function schrankAus(s: unknown, i: number): Schrank {
  if (!istObjekt(s)) throw new YamlFehler(`Schrank #${i + 1} muss ein Objekt sein`)
  const nr = s.nr === undefined ? i + 1 : ganzzahl(s.nr, `Schrank #${i + 1}: nr`, 1, 999)
  const wo = `Schrank ${nr}`
  const art = String(s.art ?? 'zaehlerschrank') as SchrankArt
  if (!SCHRANK_ARTEN.includes(art)) throw new YamlFehler(`${wo}: art muss ${SCHRANK_ARTEN.join(' oder ')} sein`)
  const out: Schrank = { nr, art, felder: [] }
  if (s.name !== undefined && s.name !== null && s.name !== '') out.name = String(s.name)
  if (s.te !== undefined && s.te !== null) {
    if (art !== 'verteiler') throw new YamlFehler(`${wo}: te gibt es nur bei Verteilern (Zählerschrank: 12 TE je Reihe)`)
    out.te = ganzzahl(s.te, `${wo}: te`, 1, 48)
  }
  if (s.praefix !== undefined && s.praefix !== null) {
    if (!istObjekt(s.praefix)) throw new YamlFehler(`${wo}: praefix muss ein Objekt sein, z. B. { nar: "0", zaehlerplatz: "0" }`)
    const pr: Schrank['praefix'] = {}
    for (const key of ['nar', 'zaehlerplatz'] as const) {
      const v = s.praefix[key]
      if (v === undefined || v === null) continue
      // als Zahl gelesen gingen führende Nullen verloren (007 → 7)
      if (typeof v !== 'string') throw new YamlFehler(`${wo}: praefix.${key} bitte in Anführungszeichen schreiben, z. B. ${key}: "0"`)
      const t = v
      if (!/^[0-9]{0,3}$/.test(t)) throw new YamlFehler(`${wo}: praefix.${key} darf nur aus bis zu 3 Ziffern bestehen`)
      pr[key] = t
    }
    if (Object.keys(pr).length) out.praefix = pr
  }
  if (s.uv !== undefined && s.uv !== null && s.uv !== '') {
    if (art !== 'verteiler') throw new YamlFehler(`${wo}: uv gibt es nur bei Verteilern (der Zählerschrank enthält den ganzen Plan)`)
    out.uv = String(s.uv)
  }
  if (!Array.isArray(s.felder) || !s.felder.length) throw new YamlFehler(`${wo}: "felder" muss eine Liste mit mindestens einem Feld sein`)
  out.felder = s.felder.map((f, j): Feld => {
    const fw = `${wo}, Feld ${j + 1}`
    if (typeof f === 'string') f = { vorlage: f }
    if (!istObjekt(f)) throw new YamlFehler(`${fw} muss ein Objekt sein`)
    const v = String(f.vorlage ?? '') as FeldVorlage
    if (!FELD_VORLAGEN.includes(v)) throw new YamlFehler(`${fw}: vorlage muss ${FELD_VORLAGEN.join(', ')} sein`)
    if (art === 'verteiler' && v !== 'verteiler') throw new YamlFehler(`${fw}: ein Verteiler hat nur Felder mit vorlage verteiler`)
    const feld: Feld = { vorlage: v }
    const zaehlerfeld = v !== 'verteiler' && v !== 'leer'
    if (f.aar !== undefined && f.aar !== null) {
      if (!zaehlerfeld) throw new YamlFehler(`${fw}: aar gibt es nur bei Zählerfeldern (ehz, dreipunkt, dreipunkt-2)`)
      const a = ganzzahl(f.aar, `${fw}: aar`, 0, 2)
      if (a !== 2) feld.aar = a as 0 | 1
    }
    if (f.aufsatz !== undefined && f.aufsatz !== null && f.aufsatz !== false && f.aufsatz !== 0) {
      if (art !== 'zaehlerschrank') throw new YamlFehler(`${fw}: aufsatz gibt es nur im Zählerschrank`)
      if (f.aufsatz !== true && Number(f.aufsatz) !== 2) throw new YamlFehler(`${fw}: aufsatz hat 2 Reihen (aufsatz: 2)`)
      feld.aufsatz = true
    }
    if (f.nar !== undefined && f.nar !== null) {
      if (!zaehlerfeld) throw new YamlFehler(`${fw}: nar gibt es nur bei Zählerfeldern (ehz, dreipunkt, dreipunkt-2)`)
      const n = String(f.nar) as NarArt
      if (!NAR_ARTEN.includes(n)) throw new YamlFehler(`${fw}: nar muss ${NAR_ARTEN.join(', ')} sein`)
      if (n !== 'sammelschiene') feld.nar = n
    }
    if (f.apz !== undefined && f.apz !== null) {
      if (typeof f.apz !== 'boolean') throw new YamlFehler(`${fw}: apz muss true oder false sein`)
      if (f.apz && (art !== 'zaehlerschrank' || v !== 'verteiler')) throw new YamlFehler(`${fw}: apz gibt es nur im Verteilerfeld eines Zählerschranks`)
      if (f.apz) feld.apz = true
    }
    if (f.bloecke !== undefined && f.bloecke !== null) {
      if (v === 'leer') throw new YamlFehler(`${fw}: bloecke gibt es nur bei Verteilerfeldern und (statt aar) bei Zählerfeldern`)
      if (zaehlerfeld && f.aar !== undefined && f.aar !== null) throw new YamlFehler(`${fw}: entweder aar oder bloecke (Verteilerblöcke statt AAR), nicht beides`)
      if (!Array.isArray(f.bloecke) || !f.bloecke.length) throw new YamlFehler(`${fw}: bloecke muss eine Liste sein`)
      feld.bloecke = f.bloecke.map((b, k) => {
        if (!istObjekt(b)) throw new YamlFehler(`${fw}, Block ${k + 1} muss ein Objekt sein`)
        const reihen = ganzzahl(b.reihen ?? 1, `${fw}, Block ${k + 1}: reihen`, 1, 12)
        if (b.leer !== undefined && b.leer !== null && typeof b.leer !== 'boolean') throw new YamlFehler(`${fw}, Block ${k + 1}: leer muss true oder false sein`)
        // leerer Block: nur Höhe (reihen), keine N/PE-Leiste
        if (b.leer) return { reihen, npe: 'keine', leer: true }
        const npe = String(b.npe ?? 'oben') as NpeLage
        if (!['oben', 'unten', 'keine'].includes(npe)) throw new YamlFehler(`${fw}, Block ${k + 1}: npe muss oben, unten oder keine sein`)
        return { reihen, npe }
      })
    } else if (v === 'verteiler') feld.bloecke = [{ reihen: 4, npe: 'oben' }]
    return feld
  })
  if (s.belegung !== undefined && s.belegung !== null) {
    if (!Array.isArray(s.belegung)) throw new YamlFehler(`${wo}: belegung muss eine Liste sein`)
    out.belegung = s.belegung.map((e, j): Belegung => {
      const ew = `${wo}, Belegung #${j + 1}`
      if (!istObjekt(e)) throw new YamlFehler(`${ew} muss ein Objekt sein`)
      const ort = String(e.ort ?? '').replace(/\s+/g, '')
      if (!/^\d+:\d+:\d+$/.test(ort)) throw new YamlFehler(`${ew}: ort muss "Segment:Zeile:Teilung" sein, z. B. "1:3:5"`)
      const b: Belegung = { ort }
      if (e.id !== undefined && e.id !== null && e.id !== '') b.id = String(e.id)
      else {
        b.text = String(e.text ?? 'Reserve')
        b.breite = ganzzahl(e.breite ?? 1, `${ew}: breite`, 1, 48)
      }
      if (e.mm !== undefined && e.mm !== null) {
        const mm = Number(e.mm)
        if (!Number.isFinite(mm) || mm < 0) throw new YamlFehler(`${ew}: mm muss eine Zahl ab 0 sein`)
        b.mm = mm
      }
      // adapter wird aus Gerät und Ort abgeleitet und beim Lesen ignoriert
      return b
    })
    // Ob Ort und Gerät zum Schrank bzw. Plan passen, meldet die Analyse (Warnung), damit Umbenennen im YAML nicht blockiert
  }
  return out
}

/** Ein Gerät darf nur einmal eingebaut sein (über alle Schränke) */
function doppelteEinbauten(schraenke: Schrank[]) {
  const gesehen = new Map<string, string>()
  for (const s of schraenke) for (const e of s.belegung ?? []) {
    if (!e.id) continue
    const hier = `${s.nr}-${e.ort}`
    const vorher = gesehen.get(e.id)
    if (vorher) throw new YamlFehler(`${e.id} ist doppelt eingebaut (${vorher} und ${hier})`)
    gesehen.set(e.id, hier)
  }
}

function komponenteAus(k: unknown, i: number): Komponente {
  if (!istObjekt(k)) throw new YamlFehler(`Komponente #${i + 1} muss ein Objekt sein`)
  if (k.id === undefined || k.id === null || k.id === '') throw new YamlFehler(`Komponente #${i + 1}: "id" fehlt`)
  if (!k.typ) throw new YamlFehler(`Komponente "${k.id}": "typ" fehlt`)
  const out: Komponente = { id: String(k.id), typ: String(k.typ) }
  if (k.name !== undefined) out.name = String(k.name)
  if (k.quelle !== undefined && k.quelle !== null && k.quelle !== '') out.quelle = String(k.quelle)
  if (k.ersatzquelle !== undefined && k.ersatzquelle !== null && k.ersatzquelle !== '') out.ersatzquelle = String(k.ersatzquelle)
  if (k.pole !== undefined) {
    const pole = Number(k.pole)
    if (pole !== 1 && pole !== 2 && pole !== 3 && pole !== 4) throw new YamlFehler(`Komponente "${k.id}": pole muss 1, 2, 3 oder 4 sein`)
    // FI/FI-LS schalten N immer mit: ältere Dateien mit 1/3-polig -> 2/4-polig
    out.pole = poleMitN(out.typ, pole)
  }
  if (k.voreilend !== undefined) {
    if (typeof k.voreilend !== 'boolean') throw new YamlFehler(`Komponente "${k.id}": voreilend muss true oder false sein`)
    if (k.voreilend) out.voreilend = true
  }
  if (k.fest !== undefined) {
    if (k.fest === 'aussparen') out.fest = 'aussparen'
    else if (typeof k.fest !== 'boolean') throw new YamlFehler(`Komponente "${k.id}": fest muss true, false oder aussparen sein`)
    else if (k.fest) out.fest = true
  }
  if (k.phase !== undefined) {
    const ph = String(k.phase).toUpperCase()
    if (!['L1', 'L2', 'L3'].includes(ph)) throw new YamlFehler(`Komponente "${k.id}": phase muss L1, L2 oder L3 sein`)
    out.phase = ph as Komponente['phase']
  }
  if (k.kabel !== undefined) {
    if (typeof k.kabel === 'string') out.kabel = { typ: k.kabel }
    else if (istObjekt(k.kabel)) {
      out.kabel = {}
      if (k.kabel.typ) out.kabel.typ = String(k.kabel.typ)
      if (k.kabel.querschnitt) out.kabel.querschnitt = String(k.kabel.querschnitt)
      if (k.kabel.laenge !== undefined) out.kabel.laenge = Number(k.kabel.laenge)
    }
  }
  if (k.produkt !== undefined) {
    if (!istObjekt(k.produkt)) throw new YamlFehler(`Komponente "${k.id}": produkt muss ein Objekt mit hersteller/artikel sein`)
    const pr: Komponente['produkt'] = {}
    if (k.produkt.hersteller !== undefined && k.produkt.hersteller !== '') pr.hersteller = String(k.produkt.hersteller)
    if (k.produkt.artikel !== undefined && k.produkt.artikel !== '') pr.artikel = String(k.produkt.artikel)
    if (Object.keys(pr).length) out.produkt = pr
  }
  if (k.params !== undefined) {
    if (!istObjekt(k.params)) throw new YamlFehler(`Komponente "${k.id}": params muss ein Objekt sein`)
    out.params = {}
    for (const [pk, pv] of Object.entries(k.params)) {
      if (pv === null || pv === undefined) continue
      out.params[pk] = (typeof pv === 'object' ? String(pv) : pv) as ParamWert
    }
    // Ja/Nein-Parameter als echte Booleans (auch in Anführungszeichen geschriebenes "false")
    for (const pd of TYPEN[out.typ]?.params ?? []) {
      if (pd.art !== 'bool' || !(pd.key in out.params)) continue
      const v = out.params[pd.key]
      if (typeof v === 'boolean') continue
      const t = String(v).trim().toLowerCase()
      if (['true', 'ja', '1'].includes(t)) out.params[pd.key] = true
      else if (['false', 'nein', '0', ''].includes(t)) out.params[pd.key] = false
      else throw new YamlFehler(`Komponente "${k.id}": ${pd.key} muss true oder false sein`)
    }
    // ältere Dateien: Lasttrennschalter mit params.allpolig -> 4-polig (bzw. 2-polig) voreilend
    if (out.typ === 'trennschalter' && 'allpolig' in out.params) {
      const v = String(out.params.allpolig).trim().toLowerCase()
      if (![['true', 'ja', '1'], ['false', 'nein', '0', '']].flat().includes(v))
        throw new YamlFehler(`Komponente "${k.id}": allpolig muss true oder false sein`)
      delete out.params.allpolig
      if (['true', 'ja', '1'].includes(v)) {
        out.pole = out.pole === 1 || out.pole === 2 ? 2 : 4
        out.voreilend = true
      }
    }
    if (!Object.keys(out.params).length) delete out.params
    // ältere Dateien: Wechselrichter/SMGW hatten „hersteller“ als Typangabe
    if (out.params && ['wechselrichter', 'smgw'].includes(out.typ) && 'hersteller' in out.params && !('modell' in out.params)) {
      out.params.modell = out.params.hersteller
      delete out.params.hersteller
    }
  }
  return out
}

const LOGO_KOMMENTAR = '# Logo im Schriftfeld (Bilddaten oder https-Adresse einer Bilddatei)'
const GIST_KOMMENTAR = '# Geteilter Plan (GitHub Gist), erscheint in der Mappe als QR-Code'

export function toYaml(p: Projekt): string {
  const roh: Record<string, unknown> = {
    projekt: p.projekt,
    netz: p.netz.spannung ? p.netz : { form: p.netz.form },
    komponenten: p.komponenten.map((k) => {
      const o: Record<string, unknown> = { id: k.id, typ: k.typ }
      if (k.fest) o.fest = k.fest
      if (k.name) o.name = k.name
      if (k.quelle) o.quelle = k.quelle
      if (k.ersatzquelle) o.ersatzquelle = k.ersatzquelle
      if (k.pole) o.pole = k.pole
      if (k.voreilend) o.voreilend = true
      if (k.phase) o.phase = k.phase
      if (k.kabel && Object.keys(k.kabel).length) o.kabel = k.kabel
      if (k.produkt && Object.keys(k.produkt).length) o.produkt = k.produkt
      if (k.params && Object.keys(k.params).length) o.params = k.params
      return o
    }),
  }
  if (p.datenverbindungen?.length) roh.datenverbindungen = p.datenverbindungen.map((d) => {
    const o: Record<string, string> = { von: d.von, nach: d.nach }
    if (d.typ && d.typ !== 'daten') o.typ = d.typ
    if (d.art) o.art = d.art
    if (d.klemmeVon) o.klemmeVon = d.klemmeVon
    if (d.klemmeNach) o.klemmeNach = d.klemmeNach
    if (d.kabel) o.kabel = d.kabel
    return o
  })
  if (p.potentialausgleich?.length) roh.potentialausgleich = p.potentialausgleich.map((d) => (d.querschnitt ? { von: d.von, nach: d.nach, querschnitt: d.querschnitt } : { von: d.von, nach: d.nach }))
  const doc = new YAML.Document(roh)
  // kompakte Darstellung für Parameter und Kabel
  YAML.visit(doc, {
    Pair(_, pair) {
      const key = (pair.key as YAML.Scalar)?.value
      if ((key === 'params' || key === 'kabel' || key === 'produkt') && YAML.isMap(pair.value)) pair.value.flow = true
      if ((key === 'datenverbindungen' || key === 'potentialausgleich') && YAML.isSeq(pair.value)) pair.value.items.forEach((it) => { if (YAML.isMap(it)) it.flow = true })
    },
  })
  let out = doc.toString({ lineWidth: 0 })
  if (p.editor && Object.keys(p.editor).length) {
    const ed = new YAML.Document({ editor: Object.fromEntries(Object.entries(p.editor).map(([id, v]) => [id, [Math.round(v.x), Math.round(v.y)]])) })
    YAML.visit(ed, { Seq(_, s) { s.flow = true } })
    out += '\n# Positionen im grafischen Editor\n' + ed.toString()
  }
  if (p.schraenke?.length) out += '\n# Zähler- und Verteilerschränke: ort = "Segment:Zeile:Teilung"\n' + schraenkeYaml(p)
  if (p.gist) out += `\n${GIST_KOMMENTAR}\n` + new YAML.Document({ gist: p.gist }).toString({ lineWidth: 0 })
  if (p.logo) out += `\n${LOGO_KOMMENTAR}\n` + new YAML.Document({ logo: p.logo }).toString({ lineWidth: 0 })
  return out
}

function schraenkeYaml(p: Projekt): string {
  const ks = komponentenMap(p)
  const roh = p.schraenke!.map((s) => {
    const o: Record<string, unknown> = { nr: s.nr }
    if (s.name) o.name = s.name
    o.art = s.art
    if (s.art === 'verteiler' && s.te !== undefined) o.te = s.te
    if (s.praefix && Object.keys(s.praefix).length) o.praefix = s.praefix
    if (s.art === 'verteiler' && s.uv) o.uv = s.uv
    o.felder = s.felder.map((f) => {
      const x: Record<string, unknown> = { vorlage: f.vorlage }
      if (f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && (f.aar === 0 || f.aar === 1)) x.aar = f.aar
      if (f.aufsatz && s.art === 'zaehlerschrank') x.aufsatz = 2
      if (f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && f.nar && f.nar !== 'sammelschiene') x.nar = f.nar
      if (f.vorlage !== 'verteiler' && f.vorlage !== 'leer' && f.bloecke?.length) {
        delete x.aar
        x.bloecke = f.bloecke.map((b) => (b.leer ? { reihen: b.reihen, leer: true } : { reihen: b.reihen, npe: b.npe }))
      }
      if (f.vorlage === 'verteiler') {
        if (f.apz && s.art === 'zaehlerschrank') x.apz = true
        x.bloecke = (f.bloecke ?? []).map((b) => (b.leer ? { reihen: b.reihen, leer: true } : { reihen: b.reihen, npe: b.npe }))
      }
      return x
    })
    if (s.belegung?.length) o.belegung = sortierteBelegung(s).map((e) => {
      const x: Record<string, unknown> = { ort: e.ort }
      if (e.id) x.id = e.id
      else { x.breite = e.breite ?? 1; x.text = e.text ?? 'Reserve' }
      if (e.mm !== undefined) x.mm = e.mm
      if (brauchtAdapter(s, e, ks)) x.adapter = true
      return x
    })
    return o
  })
  const doc = new YAML.Document({ schraenke: roh })
  YAML.visit(doc, {
    Pair(_, pair) {
      const key = (pair.key as YAML.Scalar)?.value
      if ((key === 'belegung' || key === 'bloecke') && YAML.isSeq(pair.value)) pair.value.items.forEach((it) => { if (YAML.isMap(it)) it.flow = true })
      if (key === 'felder' && YAML.isSeq(pair.value)) pair.value.items.forEach((it) => { if (YAML.isMap(it) && !it.has('bloecke')) it.flow = true })
      if (key === 'ort' && YAML.isScalar(pair.value)) pair.value.type = 'QUOTE_DOUBLE'
    },
  })
  return doc.toString({ lineWidth: 0 })
}

/**
 * `logo` im YAML-Text setzen oder entfernen (undefined), ohne den übrigen Text neu zu formatieren.
 * Wirft bei kaputtem YAML.
 */
export function yamlLogoSetzen(text: string, wert: string | undefined): string {
  const doc = YAML.parseDocument(text)
  if (doc.errors.length) throw new YamlFehler(doc.errors[0].message.split('\n')[0], doc.errors[0].linePos?.[0]?.line)
  if (!wert) {
    if (!doc.has('logo')) return text
    doc.delete('logo')
    return doc.toString({ lineWidth: 0 })
  }
  if (doc.has('logo')) {
    doc.set('logo', wert)
    return doc.toString({ lineWidth: 0 })
  }
  // neu ans Ende anhängen; der Rest bleibt Zeichen für Zeichen erhalten
  const zeile = new YAML.Document({ logo: wert }).toString({ lineWidth: 0 })
  return `${text.replace(/\s*$/, '')}\n\n${LOGO_KOMMENTAR}\n${zeile}`
}

/**
 * `gist` im YAML-Text setzen oder entfernen (undefined), ohne den übrigen Text neu zu formatieren.
 * Neu kommt der Eintrag vor das Logo (dessen Bilddaten lang sind), sonst ans Ende. Wirft bei kaputtem YAML.
 */
export function yamlGistSetzen(text: string, wert: string | undefined): string {
  const doc = YAML.parseDocument(text)
  if (doc.errors.length) throw new YamlFehler(doc.errors[0].message.split('\n')[0], doc.errors[0].linePos?.[0]?.line)
  if (!wert) {
    if (!doc.has('gist')) return text
    doc.delete('gist')
    return doc.toString({ lineWidth: 0 })
  }
  if (doc.has('gist')) {
    if (doc.get('gist') === wert) return text
    // einzeilig: nur die Zeile ersetzen, der übrige Text bleibt Zeichen für Zeichen erhalten
    const zeile = /^gist:[ \t]*\S[^\n]*$/m
    if (zeile.test(text)) return text.replace(zeile, new YAML.Document({ gist: wert }).toString({ lineWidth: 0 }).trimEnd())
    doc.set('gist', wert)
    return doc.toString({ lineWidth: 0 })
  }
  const block = `${GIST_KOMMENTAR}\n${new YAML.Document({ gist: wert }).toString({ lineWidth: 0 })}`
  // vor das Logo (Kommentar oder Schlüssel am Zeilenanfang)
  const m = /^(# Logo im Schriftfeld.*\n)?logo:/m.exec(text)
  if (m) return `${text.slice(0, m.index)}${block}\n\n${text.slice(m.index)}`
  return `${text.replace(/\s*$/, '')}\n\n${block}`
}
