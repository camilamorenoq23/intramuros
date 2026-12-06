import type { Pt } from './cityMap.ts'

// "Cámara" del mapa: qué parte se ve, con qué giro y con qué acercamiento.
// Convierte metros del plano (norte arriba) en píxeles de la pantalla.

export interface MapView {
  /** Giro en grados, sentido horario: dónde queda el norte (0 = arriba, 135 = abajo-derecha). */
  rotationDeg: number
  /** Punto del plano (metros) que queda en el centro de la pantalla. */
  center: Pt
  /** Píxeles por metro. */
  scale: number
  width: number
  height: number
}

export function toScreen(view: MapView, p: Pt): Pt {
  const r = (view.rotationDeg * Math.PI) / 180
  const [dx, dy] = [p.x - view.center.x, p.y - view.center.y]
  return {
    x: view.width / 2 + (dx * Math.cos(r) - dy * Math.sin(r)) * view.scale,
    y: view.height / 2 + (dx * Math.sin(r) + dy * Math.cos(r)) * view.scale,
  }
}

/** Encuadra todos los puntos en la pantalla, con un margen en píxeles. */
export function fitView(points: Pt[], rotationDeg: number, width: number, height: number, padding: number): MapView {
  const base: MapView = { rotationDeg, center: { x: 0, y: 0 }, scale: 1, width: 0, height: 0 }
  const rotated = points.map((p) => toScreen(base, p))
  const [minX, maxX] = [Math.min(...rotated.map((p) => p.x)), Math.max(...rotated.map((p) => p.x))]
  const [minY, maxY] = [Math.min(...rotated.map((p) => p.y)), Math.max(...rotated.map((p) => p.y))]
  const scale = Math.min((width - 2 * padding) / (maxX - minX), (height - 2 * padding) / (maxY - minY))
  // El centro del recuadro girado, devuelto al plano (giro inverso).
  const r = (-rotationDeg * Math.PI) / 180
  const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2]
  const center = { x: cx * Math.cos(r) - cy * Math.sin(r), y: cx * Math.sin(r) + cy * Math.cos(r) }
  return { rotationDeg, center, scale, width, height }
}

/** Acerca a un punto, mostrando al menos `radius` metros alrededor. */
export function focusView(center: Pt, radius: number, rotationDeg: number, width: number, height: number): MapView {
  return { rotationDeg, center, scale: Math.min(width, height) / (2 * radius), width, height }
}

/**
 * Ángulo de un texto que sigue la dirección (dx, dy) de pantalla, ajustado para
 * que nunca quede de cabeza: queda en [-90°, 90°). Los textos verticales se leen
 * de abajo hacia arriba, como en la imagen de referencia.
 */
export function readableAngle(dx: number, dy: number): number {
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI
  if (deg >= 90) deg -= 180
  if (deg < -90) deg += 180
  return deg
}
