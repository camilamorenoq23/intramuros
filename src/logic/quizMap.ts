import type { CityMapModel } from './cityMap.ts'
import type { MapView } from './mapView.ts'
import { fitWithPortals } from './portals.ts'
import type { ScreenRect } from './screenBox.ts'

// Encuadre del mapa de las preguntas. La cámara SIEMPRE muestra el óvalo completo con
// todas sus portadas. Llevan nombre solo las que importan en la pregunta (la de la
// perspectiva y las que se nombran); las demás van atenuadas, sin nombre.

/** Margen mínimo alrededor de todo (px). */
export const QUIZ_MAP_MARGIN = 6

/** Zonas del mapa de las preguntas donde no van nombres: la brújula y el crédito de OpenStreetMap. */
export function quizReserved(width: number, height: number): ScreenRect[] {
  return [
    { x: width - 56, y: 0, width: 56, height: 56 },
    { x: width - 200, y: height - 22, width: 200, height: 22 },
  ]
}

/**
 * El óvalo completo y sus portadas, girado según la perspectiva de la pregunta.
 * `withAccesses`: si el mapa muestra también los accesos a la Av. España (las lecciones de
 * Aprende sí; las preguntas no, para que el mapa quede más limpio).
 */
export function quizMapView(model: CityMapModel, rotationDeg: number, width: number, height: number, withAccesses = false, named?: ReadonlySet<string>): MapView {
  return fitWithPortals(model, rotationDeg, width, height, QUIZ_MAP_MARGIN, quizReserved(width, height), [], withAccesses, named)
}
