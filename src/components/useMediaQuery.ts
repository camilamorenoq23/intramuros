import { useSyncExternalStore } from 'react'

// Pregunta al navegador por una "media query" (una condición de la pantalla o
// del sistema, por ejemplo "¿mide al menos 640 px?" o "¿pide reducir el
// movimiento?") y vuelve a dibujar el componente si la respuesta cambia.

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** ¿El sistema pide "reducir el movimiento"? (ajuste de accesibilidad del celular o la compu) */
export const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** ¿La pantalla es ancha (tablet o compu)? Coincide con el prefijo `sm:` de Tailwind. */
export const WIDE_SCREEN = '(min-width: 640px)'
