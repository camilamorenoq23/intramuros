import type { LatLon } from '../data/types.ts'

// Proyección local: convierte latitud/longitud en metros sobre un plano.
// Para un área chica como el centro de Trujillo (~2 km), la Tierra se puede
// tratar como plana alrededor de un punto de origen, con error de centímetros.

/** Punto en metros: x hacia el ESTE, y hacia el NORTE. */
export interface Meters {
  x: number
  y: number
}

const METERS_PER_DEGREE_LAT = 110_574 // un grado de latitud ≈ 110,6 km

export interface LocalProjection {
  origin: LatLon
  toMeters: (p: LatLon) => Meters
  toLatLon: (m: Meters) => LatLon
}

export function createLocalProjection(origin: LatLon): LocalProjection {
  // Un grado de longitud mide menos cuanto más lejos del ecuador: se multiplica por cos(latitud).
  const metersPerDegreeLon = 111_320 * Math.cos((origin.lat * Math.PI) / 180)
  return {
    origin,
    toMeters: (p) => ({
      x: (p.lon - origin.lon) * metersPerDegreeLon,
      y: (p.lat - origin.lat) * METERS_PER_DEGREE_LAT,
    }),
    toLatLon: (m) => ({
      lat: origin.lat + m.y / METERS_PER_DEGREE_LAT,
      lon: origin.lon + m.x / metersPerDegreeLon,
    }),
  }
}

/** Distancia en metros entre dos puntos reales (usando la proyección local). */
export function distanceMeters(a: LatLon, b: LatLon): number {
  const proj = createLocalProjection(a)
  const m = proj.toMeters(b)
  return Math.hypot(m.x, m.y)
}

/** Promedio de varios puntos reales. */
export function averageLatLon(points: LatLon[]): LatLon {
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lon: points.reduce((s, p) => s + p.lon, 0) / points.length,
  }
}
