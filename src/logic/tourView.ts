import type { CityMapModel } from './cityMap.ts'
import { fitView, toScreen, type MapView } from './mapView.ts'
import type { Tour } from './tour.ts'

// Cámara del mapa del recorrido guiado (Fase 6, Paso B). Sin código visual.

/** Píxeles por metro, como máximo: un tramo corto no llena toda la pantalla. */
export const TOUR_MAX_SCALE = 2.2
/** Margen alrededor del tramo (px). */
const PADDING = { top: 90, bottom: 80, left: 70, right: 70 }
/** Medio lado del espacio que se guarda alrededor de cada marcador (px): ahí no van nombres de calles. */
export const MARKER_CLEARANCE = { me: 22, end: 16 }

/** La vista de un tramo: girada para que avances hacia arriba, con todo el tramo y su llegada a la vista. */
export function tourView(model: CityMapModel, tour: Tour, leg: number, run: number, width: number, height: number): MapView {
  const l = tour.legs[leg]
  const target = model.landmarks.find((x) => x.id === l.to)?.at
  const pts = [...l.runs.flatMap((x) => x.path), ...(target ? [target] : [])]
  const fitted = fitView(pts, l.runs[run].rotation, width, height, PADDING)
  return { ...fitted, scale: Math.min(fitted.scale, TOUR_MAX_SCALE) }
}

/** Dónde quedan en la pantalla el marcador de "estás aquí" (inicio de la calle) y el de llegada. */
export function tourMarkers(view: MapView, tour: Tour, leg: number, run: number) {
  const l = tour.legs[leg]
  return { me: toScreen(view, l.runs[run].path[0]), end: toScreen(view, l.runs.at(-1)!.path.at(-1)!) }
}

/** Los espacios de los dos marcadores, para que ningún nombre de calle quede debajo (punto 5). */
export function tourMarkerRects(view: MapView, tour: Tour, leg: number, run: number) {
  const { me, end } = tourMarkers(view, tour, leg, run)
  const rect = (p: { x: number; y: number }, r: number) => ({ x: p.x - r, y: p.y - r, width: 2 * r, height: 2 * r })
  return [rect(me, MARKER_CLEARANCE.me), rect(end, MARKER_CLEARANCE.end)]
}
