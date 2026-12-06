import { useState } from 'react'

/** Kleiner Knopf neben einem Linkfeld; zeigt ✓, solange der kopierte Text noch aktuell ist. */
export function KopierKnopf({ text, onFehler, titel = 'Link kopieren' }: { text?: string; onFehler(m: string): void; titel?: string }) {
  const [kopiert, setKopiert] = useState<string>()
  const kopieren = async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setKopiert(text)
    } catch {
      onFehler('Kopieren nicht erlaubt. Bitte den Link markieren und mit Strg+C kopieren.')
    }
  }
  const fertig = !!text && kopiert === text
  return (
    <button className={`kopier-knopf ${fertig ? 'kopiert' : ''}`} onClick={() => void kopieren()} disabled={!text} title={fertig ? 'Kopiert' : titel} aria-label={fertig ? 'Kopiert' : titel}>
      {fertig ? '✓' : (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path fill="currentColor" d="M0 6.75C0 5.78.78 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .14.11.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z" />
          <path fill="currentColor" d="M5 1.75C5 .78 5.78 0 6.75 0h7.5C15.22 0 16 .78 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .14.11.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z" />
        </svg>
      )}
    </button>
  )
}
