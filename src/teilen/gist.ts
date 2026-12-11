import type { BlattLogo } from '../schematic/blatt'
import { basisAdresse, dekodiere, istTeilLink, type GeteilterPlan, type TeilModus } from './link'

/**
 * Teilen über GitHub Gist: Der Plan liegt als geheimes (nicht gelistetes) Gist
 * unter dem Konto des Teilenden, der Link enthält nur die Gist-ID:
 * `#gist=<id>&lesen` bzw. `#gist=<id>&bearbeiten`.
 *
 * Anlegen und Aktualisieren brauchen ein Token mit Gist-Recht. Der Empfänger
 * lädt ohne Token über die öffentliche GitHub-API (ca. 60 Abrufe/Stunde je Anschluss).
 */
export const API = 'https://api.github.com'
export const GIST_PRAEFIX = 'gist='
/** Dateinamen im Gist */
export const YAML_DATEI = 'emolecad.yaml'
export const LOGO_DATEI = 'emolecad-logo.json'
/** Kennung in der Gist-Beschreibung, die EMoleCAD beim Teilen setzt */
export const BESCHREIBUNG_PRAEFIX = 'EMoleCAD: '
/** größer wird ein Gist-Plan nicht geladen */
export const MAX_GROESSE = 5 * 1024 * 1024
/** so lange wird auf GitHub gewartet */
const ZEITLIMIT = 20_000
const ID = /^[0-9a-f]{20,40}$/i
const LOGO_DATEN = /^data:image\/(png|jpeg|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/

export interface GistLink { id: string; modus: TeilModus }

export const istGistLink = (hash: string) => hash.replace(/^#/, '').startsWith(GIST_PRAEFIX)

/** `gist=<id>&lesen` auswerten; ohne Modus gilt „Nur lesen“ */
export function gistLinkLesen(hash: string): GistLink {
  const [kopf, ...rest] = hash.replace(/^#/, '').split('&')
  const id = kopf.slice(GIST_PRAEFIX.length)
  if (!kopf.startsWith(GIST_PRAEFIX) || !ID.test(id)) throw new Error('Der Gist-Link ist unvollständig oder beschädigt.')
  return { id, modus: rest.includes('bearbeiten') ? 'bearbeiten' : 'lesen' }
}

export const gistFragment = (id: string, modus: TeilModus) => `${GIST_PRAEFIX}${id}&${modus}`

/** Link „Nur lesen“ auf ein Gist, wie er im YAML (`gist:`) und als QR-Code in der Mappe steht */
export const gistLeseLink = (id: string, basis = basisAdresse()) => `${basis}#${gistFragment(id, 'lesen')}`

/** Gist-ID aus einem gespeicherten Link (`gist:` im YAML); undefined, wenn es kein Gist-Link ist */
export function gistIdAusLink(link: string | undefined): string | undefined {
  if (!link) return undefined
  try { return gistLinkLesen(new URL(link).hash).id } catch { return undefined }
}

/** Teilen-Link oder Gist-Link in der Adresse? */
export const istGeteilt = (hash: string) => istTeilLink(hash) || istGistLink(hash)

function kopfzeilen(token?: string): HeadersInit {
  const h: Record<string, string> = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
  if (token) h.Authorization = `Bearer ${token}`
  return h
}

async function anfrage(pfad: string, init: RequestInit & { token?: string } = {}): Promise<Response> {
  const { token, ...rest } = init
  try {
    return await fetch(API + pfad, { ...rest, signal: AbortSignal.timeout(ZEITLIMIT), headers: { ...kopfzeilen(token), ...(rest.body ? { 'Content-Type': 'application/json' } : {}) } })
  } catch (e) {
    throw new Error(zeitText(e))
  }
}

const zeitText = (e: unknown) => (e as Error)?.name === 'TimeoutError'
  ? 'GitHub antwortet nicht. Bitte später erneut versuchen.'
  : 'GitHub ist nicht erreichbar. Bist du online?'

/** Was der Empfänger nicht laden würde, gar nicht erst hochladen */
function groessePruefen(yaml: string) {
  if (new TextEncoder().encode(yaml).length > MAX_GROESSE) throw new Error('Der Plan ist zu groß zum Teilen (über 5 MB).')
}

function fehlerText(r: Response, was: string): string {
  if (r.status === 401) return 'Das Token ist ungültig oder abgelaufen. Bitte in den Einstellungen (⚙) ein neues hinterlegen.'
  if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') return 'GitHub lässt gerade keine weiteren Abrufe zu (Limit pro Stunde erreicht). Bitte später erneut versuchen.'
  if (r.status === 403) return 'Das Token darf keine Gists anlegen. Bitte ein Token mit Recht „gist“ hinterlegen.'
  if (r.status === 404) return `${was}: Das Gist gibt es nicht (mehr). Vielleicht wurde es gelöscht.`
  return `${was}: GitHub meldet Fehler ${r.status}.`
}

export interface TokenInfo { login: string; /** nur bei klassischen Tokens bekannt */ gistRecht?: boolean }

/** Token prüfen: gültig, zu welchem Konto, und (bei klassischen Tokens) mit Gist-Recht? */
export async function tokenPruefen(token: string): Promise<TokenInfo> {
  const r = await anfrage('/user', { token })
  if (!r.ok) throw new Error(fehlerText(r, 'Token prüfen'))
  const u = (await r.json()) as { login?: unknown }
  if (typeof u.login !== 'string') throw new Error('Unerwartete Antwort von GitHub.')
  const scopes = r.headers.get('x-oauth-scopes')
  return { login: u.login, gistRecht: scopes == null ? undefined : scopes.split(',').map((s) => s.trim()).includes('gist') }
}

export interface GistStand { id: string; url: string; version: number }

interface GistAntwort {
  id: string
  html_url: string
  history?: unknown[]
  files?: Record<string, { content?: string; truncated?: boolean; raw_url?: string; size?: number } | null>
}

/** Dateien fürs Gist; `logoLoeschen` entfernt eine vorhandene Logo-Datei beim Aktualisieren */
function inhalt(p: { yaml: string; logo?: BlattLogo }, logoLoeschen = false) {
  const files: Record<string, { content: string } | null> = { [YAML_DATEI]: { content: p.yaml } }
  if (p.logo) files[LOGO_DATEI] = { content: JSON.stringify({ d: p.logo.daten, b: p.logo.breite, h: p.logo.hoehe }) }
  else if (logoLoeschen) files[LOGO_DATEI] = null
  return files
}

const stand = (g: GistAntwort): GistStand => ({ id: g.id, url: g.html_url, version: g.history?.length || 1 })

/** Plan als neues geheimes Gist anlegen */
export async function gistAnlegen(token: string, p: { titel: string; yaml: string; logo?: BlattLogo }): Promise<GistStand> {
  groessePruefen(p.yaml)
  const r = await anfrage('/gists', {
    token,
    method: 'POST',
    body: JSON.stringify({ description: BESCHREIBUNG_PRAEFIX + p.titel, public: false, files: inhalt(p) }),
  })
  if (!r.ok) throw new Error(fehlerText(r, 'Gist anlegen'))
  return stand((await r.json()) as GistAntwort)
}

/** Bestehendes Gist mit dem aktuellen Plan überschreiben (GitHub hebt die alte Fassung auf).
 *  Liefert undefined, wenn es das Gist nicht mehr gibt oder es einem anderen Konto gehört. */
export async function gistAktualisieren(token: string, id: string, p: { titel: string; yaml: string; logo?: BlattLogo }): Promise<GistStand | undefined> {
  groessePruefen(p.yaml)
  const senden = (logoLoeschen: boolean) => anfrage(`/gists/${encodeURIComponent(id)}`, {
    token,
    method: 'PATCH',
    body: JSON.stringify({ description: BESCHREIBUNG_PRAEFIX + p.titel, files: inhalt(p, logoLoeschen) }),
  })
  let r = await senden(!p.logo)
  // Ohne Logo wird eine evtl. vorhandene Logo-Datei gelöscht; gab es keine, lehnt GitHub das ab (422)
  if (r.status === 422 && !p.logo) r = await senden(false)
  if (r.status === 404) return undefined
  if (!r.ok) throw new Error(fehlerText(r, 'Gist aktualisieren'))
  return stand((await r.json()) as GistAntwort)
}

async function dateiText(f: { content?: string; truncated?: boolean; raw_url?: string; size?: number }): Promise<string> {
  if ((f.size ?? 0) > MAX_GROESSE) throw new Error('Der geteilte Plan ist zu groß.')
  if (!f.truncated && typeof f.content === 'string') return f.content
  // große Dateien kürzt die API; dann die Rohfassung holen
  if (!f.raw_url || !/^https:\/\/gist\.githubusercontent\.com\//.test(f.raw_url)) throw new Error('Unerwartete Antwort von GitHub.')
  let r: Response
  try { r = await fetch(f.raw_url, { signal: AbortSignal.timeout(ZEITLIMIT) }) } catch (e) { throw new Error(zeitText(e)) }
  if (!r.ok) throw new Error(`Gist laden: GitHub meldet Fehler ${r.status}.`)
  return r.text()
}

/** Gist laden (ohne Token möglich). Wirft mit verständlicher Meldung. */
export async function gistLaden(link: GistLink, token?: string): Promise<GeteilterPlan> {
  let r = await anfrage(`/gists/${encodeURIComponent(link.id)}`, { token })
  // ein ungültiges eigenes Token soll das Öffnen fremder Links nicht verhindern
  if (r.status === 401 && token) r = await anfrage(`/gists/${encodeURIComponent(link.id)}`)
  if (!r.ok) throw new Error(fehlerText(r, 'Gist laden'))
  const g = (await r.json()) as GistAntwort
  const y = g.files?.[YAML_DATEI]
  if (!y) throw new Error('Dieses Gist enthält keinen EMoleCAD-Plan.')
  const p: GeteilterPlan = { modus: link.modus, yaml: await dateiText(y) }
  const lf = g.files?.[LOGO_DATEI]
  if (lf) {
    try {
      const l = JSON.parse(await dateiText(lf)) as { d?: unknown; b?: unknown; h?: unknown }
      if (typeof l.d === 'string' && LOGO_DATEN.test(l.d) && typeof l.b === 'number' && typeof l.h === 'number' && l.b > 0 && l.h > 0 && Number.isFinite(l.b) && Number.isFinite(l.h)) {
        p.logo = { daten: l.d, breite: l.b, hoehe: l.h }
      }
    } catch { /* kaputtes Logo: Plan trotzdem öffnen */ }
  }
  return p
}

/** Geteilten Plan aus der Adresse holen, egal ob Link mit Plan oder Gist-Link */
export function geteiltLaden(hash: string, token?: string): Promise<GeteilterPlan> {
  return istGistLink(hash) ? gistLaden(gistLinkLesen(hash), token) : dekodiere(hash)
}

/** mehr Seiten (à 100 Gists) werden nicht abgefragt */
const MAX_SEITEN = 30

export interface GistEintrag {
  id: string
  titel: string
  /** ISO-Zeitpunkt der letzten Änderung */
  geaendert: string
  url: string
  mitLogo: boolean
}

interface ListenAntwort {
  id?: unknown
  description?: unknown
  updated_at?: unknown
  html_url?: unknown
  files?: Record<string, unknown>
}

/** Die EMoleCAD-Pläne unter dem eigenen Konto (auch geheime), neueste zuerst.
 *  Erkannt an der Datei `emolecad.yaml`; der Titel kommt aus der Beschreibung. */
export async function gistsAuflisten(token: string): Promise<GistEintrag[]> {
  const liste: GistEintrag[] = []
  for (let seite = 1; seite <= MAX_SEITEN; seite++) {
    const r = await anfrage(`/gists?per_page=100&page=${seite}`, { token })
    if (!r.ok) throw new Error(fehlerText(r, 'Gists auflisten'))
    const teil = (await r.json()) as ListenAntwort[]
    if (!Array.isArray(teil)) throw new Error('Unerwartete Antwort von GitHub.')
    for (const g of teil) {
      if (!g || typeof g.id !== 'string' || !ID.test(g.id) || !g.files || !Object.hasOwn(g.files, YAML_DATEI)) continue
      const b = typeof g.description === 'string' ? g.description : ''
      liste.push({
        id: g.id,
        titel: (b.startsWith(BESCHREIBUNG_PRAEFIX) ? b.slice(BESCHREIBUNG_PRAEFIX.length) : b).trim() || 'Unbenannter Plan',
        geaendert: typeof g.updated_at === 'string' ? g.updated_at : '',
        url: typeof g.html_url === 'string' ? g.html_url : `https://gist.github.com/${g.id}`,
        mitLogo: Object.hasOwn(g.files, LOGO_DATEI),
      })
    }
    if (teil.length < 100) break
  }
  // ISO-Zeitpunkte lassen sich als Text vergleichen
  return liste.sort((a, b) => (a.geaendert < b.geaendert ? 1 : a.geaendert > b.geaendert ? -1 : 0))
}

/** Gist endgültig löschen (ein schon gelöschtes gilt als erledigt) */
export async function gistLoeschen(token: string, id: string): Promise<void> {
  const r = await anfrage(`/gists/${encodeURIComponent(id)}`, { token, method: 'DELETE' })
  if (r.status === 404 || r.ok) return
  throw new Error(fehlerText(r, 'Gist löschen'))
}
