import type { CityMapModel } from './cityMap.ts'
import { TAB_HEIGHT, TAB_WIDTH } from './exploreLayout.ts'
import type { MapView } from './mapView.ts'
import { fitWithPortals } from './portals.ts'
import type { ScreenRect } from './screenBox.ts'

// Encuadre del mapa de las preguntas. La cámara SIEMPRE muestra el óvalo completo con
// todas sus portadas. Llevan nombre solo las que importan en la pregunta (la de la
// perspectiva y las que se nombran); las demás van atenuadas, sin nombre.

/** Margen mínimo alrededor de todo (px). */
export const QUIZ_MAP_MARGIN = 6

/**
 * Zonas del mapa de las preguntas donde no van nombres: la brújula y el crédito de OpenStreetMap
 * y, en la compu (`leftTab`), la pestaña del panel, en el borde izquierdo a media altura.
 */
export function quizReserved(width: number, height: number, leftTab = false): ScreenRect[] {
  const r = [
    { x: width - 56, y: 0, width: 56, height: 56 },
    { x: width - 200, y: height - 22, width: 200, height: 22 },
  ]
  if (leftTab) r.push({ x: 0, y: height / 2 - TAB_HEIGHT / 2 - 4, width: TAB_WIDTH + 8, height: TAB_HEIGHT + 8 })
  return r
}

/**
 * El óvalo completo y sus portadas, girado según la perspectiva de la pregunta.
 * `withAccesses`: si el mapa muestra también los accesos a la Av. España (las lecciones de
 * Aprende sí; las preguntas no, para que el mapa quede más limpio).
 */
export function quizMapView(
  model: CityMapModel, rotationDeg: number, width: number, height: number, withAccesses = false, named?: ReadonlySet<string>, leftTab = false,
  /** En Aprender: arriba va el botón de perspectiva (el óvalo empieza debajo). */
  controls = false,
): MapView {
  const m = QUIZ_MAP_MARGIN
  const padding = leftTab || controls ? { top: controls ? 56 : m, right: m, bottom: controls ? 16 : m, left: leftTab ? TAB_WIDTH + m : m } : m
  return fitWithPortals(model, rotationDeg, width, height, padding, quizReserved(width, height, leftTab), [], withAccesses, named)
}
