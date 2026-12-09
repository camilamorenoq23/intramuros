import { useId, type ReactNode } from 'react'
import { portalArchPath } from '../mapOverlay.tsx'
import { THEME_COLORS as C } from './theme.ts'

// Piezas de la identidad "Ciudad amurallada": el logotipo (el arco de una portada y el nombre),
// la banda almenada (la muralla), la barra de arriba y el óvalo dibujado de la portada de la app.

/** El arco de la portada, el mismo del mapa. */
export function ArchMark({ size, fill = C.wall, arch = C.ochre }: { size: number; fill?: string; arch?: string }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} aria-hidden="true" className="shrink-0">
      <rect x={-10} y={-10} width={20} height={20} rx={3} fill={fill} />
      <path d={portalArchPath(10)} fill="none" stroke={arch} strokeWidth={2} strokeLinecap="round" />
    </svg>
  )
}

/** Logotipo "Intramuros". `inverse` = sobre la banda oscura de la muralla. */
export function Wordmark({ size = 28, inverse = false }: { size?: number; inverse?: boolean }) {
  const id = useId()
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-2.5">
        <ArchMark size={size * 1.1} fill={inverse ? C.onWall : C.wall} arch={inverse ? C.wall : C.ochre} />
        <span className="font-display font-bold" style={{ fontSize: size, lineHeight: 1.1, letterSpacing: '0.09em', color: inverse ? C.onWall : C.ink }}>
          Intramuros
        </span>
      </span>
      {/* Una línea almenada bajo el nombre: la muralla. */}
      <svg height={6} className="mt-1 w-full" aria-hidden="true" preserveAspectRatio="none">
        <defs>
          <pattern id={id} width={12} height={6} patternUnits="userSpaceOnUse">
            <rect x={0} y={0} width={7} height={6} fill={inverse ? C.ochre : C.wall} />
          </pattern>
        </defs>
        <rect width="100%" height={6} fill={`url(#${id})`} />
      </svg>
    </span>
  )
}

/** Banda almenada bajo la barra de arriba: las almenas de la muralla. */
export function Band() {
  const id = useId()
  return (
    <svg height={8} className="block w-full shrink-0" aria-hidden="true">
      <defs>
        <pattern id={id} width={20} height={8} patternUnits="userSpaceOnUse">
          <rect x={0} y={0} width={12} height={8} fill={C.wall} />
        </pattern>
      </defs>
      <rect width="100%" height={8} fill={`url(#${id})`} />
    </svg>
  )
}

/**
 * Barra de arriba de cada pantalla: el color de la muralla con las almenas debajo.
 * `onBack` muestra el botón para volver (← o ✕); `title` va en Cinzel (es un título grande).
 */
export function TopBar({ title, onBack, backLabel = 'Volver a la portada', backIcon = '←', children }: {
  title?: string
  onBack?: () => void
  backLabel?: string
  backIcon?: string
  children?: ReactNode
}) {
  return (
    <div className="relative z-40 shrink-0">
      <header className="flex min-h-[52px] items-center gap-2 bg-wall px-2 py-1.5 text-on-wall">
        {onBack && (
          <button
            type="button" onClick={onBack} aria-label={backLabel} title={backLabel}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xl font-semibold hover:bg-white/10"
          >
            {backIcon}
          </button>
        )}
        {title && <h1 className="title-display shrink-0 text-[19px]">{title}</h1>}
        {children}
      </header>
      <Band />
    </div>
  )
}
