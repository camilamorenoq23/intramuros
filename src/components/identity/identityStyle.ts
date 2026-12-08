import { useEffect, type CSSProperties } from 'react'
import { fontsUrl, type Direction } from './directions.ts'

// Estilos de las direcciones de identidad (para las maquetas de #estilos).

/** Carga las tipografías de Google Fonts mientras la página está abierta. */
export function useDirectionFonts(dirs: Direction[]) {
  const url = fontsUrl(dirs)
  useEffect(() => {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = url
    document.head.appendChild(link)
    return () => link.remove()
  }, [url])
}

export const displayFont = (d: Direction): CSSProperties => ({
  fontFamily: `'${d.display.family}', ${d.display.fallback}`,
  fontWeight: 700,
  textTransform: d.displayUpper ? 'uppercase' : 'none',
  letterSpacing: d.displayUpper ? '0.04em' : '-0.01em',
  lineHeight: 1.1,
})

export const textFont = (d: Direction): CSSProperties => ({ fontFamily: `'${d.text.family}', ${d.text.fallback}` })

/** Esquinas escalonadas (C · Chan Chan): como los muros en gradas. */
const STEPPED = 'polygon(6px 0, calc(100% - 6px) 0, calc(100% - 6px) 3px, 100% 3px, 100% calc(100% - 3px), calc(100% - 6px) calc(100% - 3px), calc(100% - 6px) 100%, 6px 100%, 6px calc(100% - 3px), 0 calc(100% - 3px), 0 3px, 6px 3px)'

export function buttonStyle(d: Direction, kind: 'primary' | 'secondary'): CSSProperties {
  const c = d.colors
  const base: CSSProperties = {
    ...textFont(d),
    minHeight: 48,
    padding: '10px 18px',
    borderRadius: d.radius.button,
    fontWeight: 700,
    fontSize: 16,
    width: '100%',
    clipPath: d.id === 'c' ? STEPPED : undefined,
  }
  if (kind === 'primary') {
    return {
      ...base,
      background: c.primary,
      color: c.onPrimary,
      // A: borde inferior ocre, como la piedra labrada de una portada.
      boxShadow: d.id === 'a' ? `inset 0 -3px 0 ${c.support}` : undefined,
    }
  }
  return { ...base, background: c.surface, color: c.primary, border: `2px solid ${c.primary}` }
}

export function cardStyle(d: Direction): CSSProperties {
  return { background: d.colors.surface, border: `1px solid ${d.colors.line}`, borderRadius: d.radius.card }
}
