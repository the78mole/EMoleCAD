import { RangeSetBuilder } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from '@codemirror/view'

/**
 * Lange Base64-Bilddaten (z. B. `logo: data:image/png;base64,…`) im YAML-Editor
 * als kurzen Platzhalter anzeigen. Der Text bleibt unverändert; der Platzhalter
 * verhält sich beim Bearbeiten wie ein einzelnes Zeichen (Zeile löschen/ersetzen geht).
 */
const BILDDATEN = /data:image\/[a-z+]+;base64,([A-Za-z0-9+/=]{48,})/g

class Platzhalter extends WidgetType {
  readonly zeichen: number
  constructor(zeichen: number) { super(); this.zeichen = zeichen }
  eq(o: Platzhalter) { return o.zeichen === this.zeichen }
  toDOM() {
    const s = document.createElement('span')
    s.className = 'cm-bilddaten'
    const kb = (this.zeichen * 3) / 4 / 1024
    s.textContent = `… ${kb < 10 ? kb.toFixed(1).replace('.', ',') : Math.round(kb)} KB Bilddaten …`
    s.title = 'Bilddaten ausgeblendet. Zum Ändern die ganze Zeile ersetzen oder löschen.'
    return s
  }
  ignoreEvent() { return false }
}

function finde(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>()
  const doc = view.state.doc
  let naechste = 0
  for (const { from, to } of view.visibleRanges) {
    // ganze Zeilen prüfen: der sichtbare Bereich schneidet sehr lange Zeilen ab
    for (let pos = Math.max(from, naechste); pos <= to;) {
      const zeile = doc.lineAt(pos)
      for (const m of zeile.text.matchAll(BILDDATEN)) {
        const start = zeile.from + m.index + m[0].length - m[1].length + 8
        const ende = zeile.from + m.index + m[0].length - 4
        b.add(start, ende, Decoration.replace({ widget: new Platzhalter(m[1].length) }))
      }
      naechste = zeile.to + 1
      pos = naechste
    }
  }
  return b.finish()
}

export const bilddatenFalten = ViewPlugin.fromClass(class {
  deko: DecorationSet
  constructor(view: EditorView) { this.deko = finde(view) }
  update(u: ViewUpdate) { if (u.docChanged || u.viewportChanged) this.deko = finde(u.view) }
}, {
  decorations: (p) => p.deko,
  provide: (p) => EditorView.atomicRanges.of((view) => view.plugin(p)?.deko ?? Decoration.none),
})
