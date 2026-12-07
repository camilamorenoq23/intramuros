import type { CityMapModel } from './cityMap.ts'
import { fitView, type MapView } from './mapView.ts'

// Encuadre del mapa de las preguntas (Fase 3). Se deja un margen alrededor del óvalo
// para que los nombres de las entradas quepan en el borde SIN quedar encima del óvalo.

/** Margen alrededor del óvalo: lo justo para una etiqueta del borde (24 px) y su separación. */
export const QUIZ_MAP_MARGIN = 34

/** El óvalo completo, girado según la perspectiva de la pregunta. */
export function quizMapView(model: CityMapModel, rotationDeg: number, width: number, height: number): MapView {
  return fitView(model.ovalExtent, rotationDeg, width, height, QUIZ_MAP_MARGIN)
}

/** Zonas del mapa de las preguntas donde no van nombres: la brújula y el crédito de OpenStreetMap. */
export function quizReserved(width: number, height: number) {
  return [
    { x: width - 60, y: 0, width: 60, height: 60 },
    { x: width - 200, y: height - 22, width: 200, height: 22 },
  ]
}
