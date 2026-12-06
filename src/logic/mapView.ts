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

/** Márgenes en píxeles: la parte de la pantalla tapada (por ejemplo, por un panel). */
export interface Padding {
  top: number
  right: number
  bottom: number
  left: number
}

const toPadding = (p: number | Padding): Padding =>
  typeof p === 'number' ? { top: p, right: p, bottom: p, left: p } : p

/** Gira un vector de pantalla de vuelta al plano (giro inverso). */
function unrotate(v: Pt, rotationDeg: number): Pt {
  const r = (-rotationDeg * Math.PI) / 180
  return { x: v.x * Math.cos(r) - v.y * Math.sin(r), y: v.x * Math.sin(r) + v.y * Math.cos(r) }
}

/**
 * Mueve el centro de la cámara para que `target` (metros) quede en el centro del
 * espacio libre (la pantalla menos los márgenes), no en el centro de la pantalla.
 */
function centerInFreeArea(target: Pt, view: Omit<MapView, 'center'>, pad: Padding): Pt {
  const shift = { x: (pad.left - pad.right) / 2, y: (pad.top - pad.bottom) / 2 }
  const back = unrotate({ x: shift.x / view.scale, y: shift.y / view.scale }, view.rotationDeg)
  return { x: target.x - back.x, y: target.y - back.y }
}

/** Encuadra todos los puntos en el espacio libre de la pantalla. */
export function fitView(points: Pt[], rotationDeg: number, width: number, height: number, padding: number | Padding): MapView {
  const pad = toPadding(padding)
  const base: MapView = { rotationDeg, center: { x: 0, y: 0 }, scale: 1, width: 0, height: 0 }
  const rotated = points.map((p) => toScreen(base, p))
  const [minX, maxX] = [Math.min(...rotated.map((p) => p.x)), Math.max(...rotated.map((p) => p.x))]
  const [minY, maxY] = [Math.min(...rotated.map((p) => p.y)), Math.max(...rotated.map((p) => p.y))]
  const scale = Math.min(
    (width - pad.left - pad.right) / (maxX - minX),
    (height - pad.top - pad.bottom) / (maxY - minY),
  )
  // El centro del recuadro girado, devuelto al plano.
  const middle = unrotate({ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }, rotationDeg)
  const view = { rotationDeg, scale, width, height }
  return { ...view, center: centerInFreeArea(middle, view, pad) }
}

/** Acerca a un punto, mostrando al menos `radius` metros alrededor, en el espacio libre. */
export function focusView(
  center: Pt,
  radius: number,
  rotationDeg: number,
  width: number,
  height: number,
  padding: number | Padding = 0,
): MapView {
  const pad = toPadding(padding)
  const scale = Math.min(width - pad.left - pad.right, height - pad.top - pad.bottom) / (2 * radius)
  const view = { rotationDeg, scale, width, height }
  return { ...view, center: centerInFreeArea(center, view, pad) }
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

// ── Movimientos de la cámara (gestos) ─────────────────────────────

/** Punto de la pantalla → punto del plano (metros). Lo contrario de toScreen. */
export function fromScreen(view: MapView, p: Pt): Pt {
  const v = unrotate({ x: (p.x - view.width / 2) / view.scale, y: (p.y - view.height / 2) / view.scale }, view.rotationDeg)
  return { x: view.center.x + v.x, y: view.center.y + v.y }
}

/**
 * Matriz que lleva metros a píxeles (para el atributo SVG transform="matrix(...)").
 * Así el fondo del mapa se dibuja UNA vez en metros y solo cambia esta matriz al moverlo.
 */
export function worldMatrix(view: MapView): [number, number, number, number, number, number] {
  const r = (view.rotationDeg * Math.PI) / 180
  const [cos, sin, s] = [Math.cos(r), Math.sin(r), view.scale]
  const { x: cx, y: cy } = view.center
  return [
    s * cos, s * sin, -s * sin, s * cos,
    view.width / 2 - s * (cos * cx - sin * cy),
    view.height / 2 - s * (sin * cx + cos * cy),
  ]
}

/**
 * Cómo se mueve en pantalla lo que se dibujó con la cámara "from" si ahora la
 * cámara es "to" (para mover los textos ya dibujados mientras el dedo se mueve).
 */
export function screenMatrix(from: MapView, to: MapView): [number, number, number, number, number, number] {
  const [a, b, c, d, e, f] = worldMatrix(to)
  // Inversa de worldMatrix(from): pantalla → metros.
  const [A, B, C, D, E, F] = worldMatrix(from)
  const det = A * D - B * C
  const [ia, ib, ic, id] = [D / det, -B / det, -C / det, A / det]
  const ie = -(ia * E + ic * F)
  const iff = -(ib * E + id * F)
  return [
    a * ia + c * ib, b * ia + d * ib,
    a * ic + c * id, b * ic + d * id,
    a * ie + c * iff + e, b * ie + d * iff + f,
  ]
}

/** Mueve la cámara para que el mapa siga al dedo (dx, dy en píxeles). */
export function panBy(view: MapView, dx: number, dy: number): MapView {
  const v = unrotate({ x: dx / view.scale, y: dy / view.scale }, view.rotationDeg)
  return { ...view, center: { x: view.center.x - v.x, y: view.center.y - v.y } }
}

/** Acerca o aleja manteniendo quieto el punto de la pantalla "at" (donde está el dedo o el mouse). */
export function zoomAt(view: MapView, at: Pt, factor: number): MapView {
  const fixed = fromScreen(view, at)
  const next = { ...view, scale: view.scale * factor }
  const moved = toScreen(next, fixed)
  return panBy(next, at.x - moved.x, at.y - moved.y)
}

/** Gira la cámara manteniendo quieto el punto de la pantalla "at". */
export function rotateAt(view: MapView, at: Pt, deltaDeg: number): MapView {
  const fixed = fromScreen(view, at)
  const next = { ...view, rotationDeg: view.rotationDeg + deltaDeg }
  const moved = toScreen(next, fixed)
  return panBy(next, at.x - moved.x, at.y - moved.y)
}

/** Límites para no perderse: acercamiento mínimo y máximo, y una caja (en metros) para el centro. */
export interface ViewLimits {
  minScale: number
  maxScale: number
  box: { minX: number; minY: number; maxX: number; maxY: number }
}

export function clampView(view: MapView, limits: ViewLimits): MapView {
  const scale = Math.min(limits.maxScale, Math.max(limits.minScale, view.scale))
  const { box } = limits
  return {
    ...view,
    scale,
    center: {
      x: Math.min(box.maxX, Math.max(box.minX, view.center.x)),
      y: Math.min(box.maxY, Math.max(box.minY, view.center.y)),
    },
  }
}

/** Diferencia de ángulos por el camino más corto, en (-180, 180]. */
export function angleDelta(from: number, to: number): number {
  const d = (((to - from) % 360) + 540) % 360 - 180
  return d === -180 ? 180 : d
}

/** Cámara intermedia entre a y b (t de 0 a 1), para las animaciones. */
export function lerpView(a: MapView, b: MapView, t: number): MapView {
  return {
    ...b,
    rotationDeg: a.rotationDeg + angleDelta(a.rotationDeg, b.rotationDeg) * t,
    scale: a.scale * Math.pow(b.scale / a.scale, t),
    center: { x: a.center.x + (b.center.x - a.center.x) * t, y: a.center.y + (b.center.y - a.center.y) * t },
  }
}
