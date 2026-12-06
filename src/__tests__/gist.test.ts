import { afterEach, describe, expect, it, vi } from 'vitest'
import { geteiltLaden, gistLoeschen, gistsAuflisten, gistAktualisieren, gistAnlegen, gistFragment, gistLaden, gistLinkLesen, istGeteilt, istGistLink, LOGO_DATEI, tokenPruefen, YAML_DATEI } from '../teilen/gist'
import { kodiere } from '../teilen/link'

const ID = '8f3a51c0e2b94d7a9b6f0c1d2e3f4a5b'
const logo = { daten: 'data:image/png;base64,iVBORw0KGgo=', breite: 160, hoehe: 80 }

type Aufruf = { url: string; init?: RequestInit }
function fetchMock(...antworten: Response[]) {
  const aufrufe: Aufruf[] = []
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    aufrufe.push({ url, init })
    const a = antworten.shift()
    if (!a) throw new Error('keine Antwort mehr')
    return a
  }))
  return aufrufe
}
const json = (v: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers })
const kopf = (a: Aufruf) => new Headers(a.init?.headers)
const koerper = (a: Aufruf) => JSON.parse(String(a.init?.body))

afterEach(() => { vi.unstubAllGlobals() })

describe('Gist-Link', () => {
  it('erkennt und liest Gist-Links, ohne Modus gilt „Nur lesen“', () => {
    expect(gistFragment(ID, 'bearbeiten')).toBe(`gist=${ID}&bearbeiten`)
    expect(istGistLink(`#gist=${ID}&lesen`)).toBe(true)
    expect(istGeteilt(`#gist=${ID}`)).toBe(true)
    expect(istGeteilt('#plan=abc')).toBe(true)
    expect(istGeteilt('#anders')).toBe(false)
    expect(gistLinkLesen(`#gist=${ID}&bearbeiten`)).toEqual({ id: ID, modus: 'bearbeiten' })
    expect(gistLinkLesen(`gist=${ID}`)).toEqual({ id: ID, modus: 'lesen' })
  })
  it('kaputte ID gibt verständliche Fehlermeldung', () => {
    expect(() => gistLinkLesen('#gist=../../user')).toThrow(/beschädigt/)
    expect(() => gistLinkLesen('#gist=')).toThrow(/beschädigt/)
  })
})

describe('Gist anlegen und aktualisieren', () => {
  it('legt ein geheimes Gist mit YAML und Logo an', async () => {
    const a = fetchMock(json({ id: ID, html_url: `https://gist.github.com/x/${ID}`, history: [{}] }, 201))
    const s = await gistAnlegen('ghp_test', { titel: 'Haus', yaml: 'a: 1', logo })
    expect(s).toEqual({ id: ID, url: `https://gist.github.com/x/${ID}`, version: 1 })
    expect(a[0].url).toBe('https://api.github.com/gists')
    expect(a[0].init?.method).toBe('POST')
    expect(kopf(a[0]).get('Authorization')).toBe('Bearer ghp_test')
    const b = koerper(a[0])
    expect(b.public).toBe(false)
    expect(b.description).toBe('EMoleCAD: Haus')
    expect(b.files[YAML_DATEI].content).toBe('a: 1')
    expect(JSON.parse(b.files[LOGO_DATEI].content)).toEqual({ d: logo.daten, b: 160, h: 80 })
  })
  it('ohne Logo wird beim Anlegen keine Logo-Datei geschickt', async () => {
    const a = fetchMock(json({ id: ID, html_url: 'u' }, 201))
    await gistAnlegen('t', { titel: 'Haus', yaml: 'a: 1' })
    expect(Object.keys(koerper(a[0]).files)).toEqual([YAML_DATEI])
  })
  it('Aktualisieren ohne Logo löscht die Logo-Datei; gab es keine, wird ohne Löschen wiederholt', async () => {
    const a = fetchMock(json({ message: 'Validation Failed' }, 422), json({ id: ID, html_url: 'u', history: [{}, {}, {}] }))
    const s = await gistAktualisieren('t', ID, { titel: 'Haus', yaml: 'b: 2' })
    expect(s?.version).toBe(3)
    expect(a[0].init?.method).toBe('PATCH')
    expect(koerper(a[0]).files[LOGO_DATEI]).toBeNull()
    expect(koerper(a[1]).files[LOGO_DATEI]).toBeUndefined()
  })
  it('gelöschtes Gist meldet undefined statt Fehler', async () => {
    fetchMock(json({ message: 'Not Found' }, 404))
    expect(await gistAktualisieren('t', ID, { titel: 'Haus', yaml: 'b: 2', logo })).toBeUndefined()
  })
  it('verständliche Fehlermeldungen', async () => {
    fetchMock(json({}, 401))
    await expect(gistAnlegen('t', { titel: 'x', yaml: 'a' })).rejects.toThrow(/ungültig oder abgelaufen/)
    fetchMock(json({}, 403))
    await expect(gistAnlegen('t', { titel: 'x', yaml: 'a' })).rejects.toThrow(/Recht „gist“/)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch') }))
    await expect(gistAnlegen('t', { titel: 'x', yaml: 'a' })).rejects.toThrow(/nicht erreichbar/)
  })
})

describe('Token prüfen', () => {
  it('liest Konto und Gist-Recht', async () => {
    fetchMock(json({ login: 'the78mole' }, 200, { 'x-oauth-scopes': 'gist, read:user' }))
    expect(await tokenPruefen('t')).toEqual({ login: 'the78mole', gistRecht: true })
    fetchMock(json({ login: 'x' }, 200, { 'x-oauth-scopes': 'repo' }))
    expect((await tokenPruefen('t')).gistRecht).toBe(false)
    fetchMock(json({ login: 'x' }))
    expect((await tokenPruefen('t')).gistRecht).toBeUndefined()
  })
})

describe('Gist laden', () => {
  it('lädt YAML und Logo ohne Token', async () => {
    const a = fetchMock(json({ id: ID, files: { [YAML_DATEI]: { content: 'a: 1', size: 4 }, [LOGO_DATEI]: { content: JSON.stringify({ d: logo.daten, b: 160, h: 80 }) } } }))
    expect(await gistLaden({ id: ID, modus: 'bearbeiten' })).toEqual({ modus: 'bearbeiten', yaml: 'a: 1', logo })
    expect(a[0].url).toBe(`https://api.github.com/gists/${ID}`)
    expect(kopf(a[0]).get('Authorization')).toBeNull()
  })
  it('gekürzte Datei wird roh nachgeladen, nur von gist.githubusercontent.com', async () => {
    const a = fetchMock(json({ files: { [YAML_DATEI]: { content: 'a:', truncated: true, raw_url: 'https://gist.githubusercontent.com/x/raw/emolecad.yaml' } } }), new Response('a: lang'))
    expect((await gistLaden({ id: ID, modus: 'lesen' })).yaml).toBe('a: lang')
    expect(a[1].url).toBe('https://gist.githubusercontent.com/x/raw/emolecad.yaml')
    fetchMock(json({ files: { [YAML_DATEI]: { truncated: true, raw_url: 'https://boese.example/x' } } }))
    await expect(gistLaden({ id: ID, modus: 'lesen' })).rejects.toThrow(/Unerwartete/)
  })
  it('verwirft unsicheres Logo, öffnet den Plan aber trotzdem', async () => {
    fetchMock(json({ files: { [YAML_DATEI]: { content: 'a: 1' }, [LOGO_DATEI]: { content: JSON.stringify({ d: 'javascript:alert(1)', b: 1, h: 1 }) } } }))
    expect((await gistLaden({ id: ID, modus: 'lesen' })).logo).toBeUndefined()
  })
  it('fremdes Gist und gelöschtes Gist geben verständliche Fehler', async () => {
    fetchMock(json({ files: { 'notiz.txt': { content: 'x' } } }))
    await expect(gistLaden({ id: ID, modus: 'lesen' })).rejects.toThrow(/keinen EMoleCAD-Plan/)
    fetchMock(json({}, 404))
    await expect(gistLaden({ id: ID, modus: 'lesen' })).rejects.toThrow(/gelöscht/)
  })
  it('ungültiges eigenes Token verhindert das Öffnen nicht', async () => {
    const a = fetchMock(json({}, 401), json({ files: { [YAML_DATEI]: { content: 'a: 1' } } }))
    expect((await gistLaden({ id: ID, modus: 'lesen' }, 'alt')).yaml).toBe('a: 1')
    expect(kopf(a[1]).get('Authorization')).toBeNull()
  })
  it('geteiltLaden unterscheidet Gist-Link und Link mit Plan', async () => {
    expect((await geteiltLaden('#' + await kodiere({ modus: 'lesen', yaml: 'x: 1' }))).yaml).toBe('x: 1')
    fetchMock(json({ files: { [YAML_DATEI]: { content: 'y: 2' } } }))
    expect(await geteiltLaden(`#gist=${ID}&bearbeiten`)).toEqual({ modus: 'bearbeiten', yaml: 'y: 2' })
  })
})

describe('Grenzen', () => {
  it('zu großer Plan wird gar nicht erst hochgeladen', async () => {
    const a = fetchMock()
    await expect(gistAnlegen('t', { titel: 'x', yaml: 'a'.repeat(5 * 1024 * 1024 + 1) })).rejects.toThrow(/zu groß/)
    expect(a).toHaveLength(0)
  })
  it('hängende Verbindung endet mit verständlicher Meldung', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('timeout', 'TimeoutError') }))
    await expect(gistLaden({ id: ID, modus: 'lesen' })).rejects.toThrow(/antwortet nicht/)
  })
})

describe('Eigene Gists auflisten', () => {
  const g = (id: string, zeit: string, files: Record<string, object>, description = 'EMoleCAD: Haus ' + id.slice(0, 2)) =>
    ({ id, description, updated_at: zeit, html_url: 'https://gist.github.com/x/' + id, files })
  it('nur EMoleCAD-Pläne, neueste zuerst, über mehrere Seiten', async () => {
    const seite1 = Array.from({ length: 100 }, (_, i) => g(`${String(i).padStart(2, '0')}${ID.slice(2)}`, `2026-01-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`, { 'notiz.txt': {} }))
    seite1[5] = g('aa' + ID.slice(2), '2026-03-01T10:00:00Z', { [YAML_DATEI]: {} })
    const a = fetchMock(json(seite1), json([g('bb' + ID.slice(2), '2026-12-06T10:00:00Z', { [YAML_DATEI]: {}, [LOGO_DATEI]: {} }), g('cc' + ID.slice(2), '2026-05-01T10:00:00Z', { [YAML_DATEI]: {} }, '')]))
    const l = await gistsAuflisten('t')
    expect(l.map((x) => x.id.slice(0, 2))).toEqual(['bb', 'cc', 'aa'])
    expect(l[0]).toMatchObject({ titel: 'Haus bb', mitLogo: true })
    expect(l[1].titel).toBe('Unbenannter Plan')
    expect(a.map((x) => x.url)).toEqual(['https://api.github.com/gists?per_page=100&page=1', 'https://api.github.com/gists?per_page=100&page=2'])
    expect(kopf(a[0]).get('Authorization')).toBe('Bearer t')
  })
  it('Löschen; schon gelöscht gilt als erledigt', async () => {
    const a = fetchMock(new Response(null, { status: 204 }), json({}, 404))
    await gistLoeschen('t', ID)
    await gistLoeschen('t', ID)
    expect(a[0].init?.method).toBe('DELETE')
    fetchMock(json({}, 401))
    await expect(gistLoeschen('t', ID)).rejects.toThrow(/ungültig/)
  })
})
