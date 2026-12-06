import type { BlattLogo } from '../schematic/blatt'

/**
 * Teilen-Link ohne Server: Das Projekt-YAML (und optional ein verkleinertes Logo)
 * wird als JSON mit deflate komprimiert, base64url-kodiert und hinter das `#`
 * der Adresse geschrieben. Der Teil nach `#` wird vom Browser nie an einen
 * Server geschickt; der Plan liegt also nur im Link selbst.
 *
 * „Nur lesen“ ist eine Ansichtsart, kein Schutz: Wer den Link hat, hat auch das YAML.
 */
export type TeilModus = 'lesen' | 'bearbeiten'

export interface GeteilterPlan {
  modus: TeilModus
  yaml: string
  /** Logo für das Schriftfeld; hat beim Empfänger für diesen Plan Vorrang vor seinem eigenen */
  logo?: BlattLogo
}

/** Präfix im Fragment: `#plan=<daten>` */
export const PRAEFIX = 'plan='
/** Ab dieser Linklänge kürzen manche Messenger und Mailprogramme oder machen ihn nicht klickbar */
export const LINK_WARNUNG = 12000
/** Darüber wird statt des Links der Datei-Export empfohlen */
export const LINK_ZU_LANG = 64000
/** Schutz gegen „Zip-Bomben“: mehr wird beim Entpacken nicht gelesen */
const MAX_ENTPACKT = 5 * 1024 * 1024

interface Nutzlast {
  v: 1
  m: 'l' | 'b'
  y: string
  l?: { d: string; b: number; h: number }
}

const LOGO_DATEN = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/

async function stromLesen(s: ReadableStream<Uint8Array>, max = Infinity): Promise<Uint8Array> {
  const teile: Uint8Array[] = []
  let laenge = 0
  const leser = s.getReader()
  for (;;) {
    const { done, value } = await leser.read()
    if (done) break
    laenge += value.length
    if (laenge > max) {
      await leser.cancel()
      throw new Error('Der geteilte Plan ist zu groß.')
    }
    teile.push(value)
  }
  const out = new Uint8Array(laenge)
  let pos = 0
  for (const t of teile) { out.set(t, pos); pos += t.length }
  return out
}

async function packen(text: string): Promise<Uint8Array> {
  const s = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  return stromLesen(s)
}

async function entpacken(daten: Uint8Array): Promise<string> {
  const s = new Blob([daten as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new TextDecoder().decode(await stromLesen(s, MAX_ENTPACKT))
}

function base64url(b: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function vonBase64url(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

/** Fragment (ohne `#`) für den Plan erzeugen */
export async function kodiere(p: GeteilterPlan): Promise<string> {
  const n: Nutzlast = { v: 1, m: p.modus === 'lesen' ? 'l' : 'b', y: p.yaml }
  if (p.logo) n.l = { d: p.logo.daten, b: p.logo.breite, h: p.logo.hoehe }
  return PRAEFIX + base64url(await packen(JSON.stringify(n)))
}

/** Ist das ein Teilen-Fragment? (`#` davor ist erlaubt) */
export const istTeilLink = (hash: string) => hash.replace(/^#/, '').startsWith(PRAEFIX)

/** Fragment lesen und prüfen. Wirft mit verständlicher Meldung, wenn der Link kaputt ist. */
export async function dekodiere(hash: string): Promise<GeteilterPlan> {
  const roh = hash.replace(/^#/, '')
  if (!roh.startsWith(PRAEFIX)) throw new Error('Das ist kein EMoleCAD-Teilen-Link.')
  let n: Nutzlast
  try {
    n = JSON.parse(await entpacken(vonBase64url(roh.slice(PRAEFIX.length))))
  } catch (e) {
    if ((e as Error).message.includes('zu groß')) throw e
    throw new Error('Der Link ist unvollständig oder beschädigt. Vielleicht wurde er beim Kopieren abgeschnitten?')
  }
  if (!n || n.v !== 1 || typeof n.y !== 'string' || (n.m !== 'l' && n.m !== 'b')) {
    throw new Error('Der Link stammt von einer unbekannten EMoleCAD-Version.')
  }
  const p: GeteilterPlan = { modus: n.m === 'l' ? 'lesen' : 'bearbeiten', yaml: n.y }
  const l = n.l
  if (l && typeof l.d === 'string' && LOGO_DATEN.test(l.d) && l.b > 0 && l.h > 0 && Number.isFinite(l.b) && Number.isFinite(l.h)) {
    p.logo = { daten: l.d, breite: l.b, hoehe: l.h }
  }
  return p
}

/**
 * Basisadresse für den Link. Aus einer lokal geöffneten Datei (file://, z. B. molecad.html)
 * kann der Empfänger nichts öffnen; dann wird die öffentliche Seite verwendet.
 */
export function basisAdresse(loc: Pick<Location, 'protocol' | 'origin' | 'pathname' | 'search'> = location): string {
  if (loc.protocol === 'file:' || loc.protocol === 'blob:') return 'https://the78mole.github.io/EMoleCAD/'
  return loc.origin + loc.pathname + loc.search
}
