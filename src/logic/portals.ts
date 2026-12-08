import type { CityMapModel, Pt } from './cityMap.ts'
import { dist, pointInPolygon } from './cityMap.ts'
import { fromScreen, toScreen, type MapView, type Padding } from './mapView.ts'
import { boxesOverlap, boxPoints, rectToBox, type Box, type ScreenRect } from './screenBox.ts'

// Las 8 entradas como "portadas de la muralla" (Fase 4, Paso 1).
// La Av. España sigue el trazo de la antigua muralla y las avenidas que llegan a ella
// son como sus puertas. Cada entrada se dibuja SIEMPRE igual:
// - una marca de portada sobre la Av. España, justo donde llega la avenida;
// - su nombre por FUERA del óvalo, en la línea de la avenida, alejándose del centro.
// El nombre va derecho (horizontal) para que se lea igual en cualquier giro del mapa.
// Aquí solo hay cuentas (dónde va cada cosa); el dibujo está en components/mapOverlay.tsx.

export interface Portal {
  id: string
  name: string
  /** Dónde va la marca: el cruce de la avenida con la Av. España (metros). */
  at: Pt
  /** Dónde la avenida cruza el borde de afuera del óvalo (metros). */
  gate: Pt
  /** Dirección de la avenida hacia afuera (vector de largo 1, en metros). */
  dir: Pt
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/** Cruce del tramo a→b con el polígono (el primero desde a), o null. */
function crossing(a: Pt, b: Pt, poly: Pt[]): Pt | null {
  let best: number | null = null
  for (let i = 0; i < poly.length; i++) {
    const [p, q] = [poly[i], poly[(i + 1) % poly.length]]
    const den = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x)
    if (Math.abs(den) < 1e-9) continue
    const t = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / den
    const u = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / den
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && (best === null || t < best)) best = t
  }
  return best === null ? null : { x: a.x + (b.x - a.x) * best, y: a.y + (b.y - a.y) * best }
}

const cache = new WeakMap<CityMapModel, Portal[]>()
export function portalsOf(model: CityMapModel): Portal[] {
  const hit = cache.get(model)
  if (hit) return hit
  const portals = model.entries.map((e) => {
    const len = dist(e.from, e.to) || 1
    const dir = { x: (e.to.x - e.from.x) / len, y: (e.to.y - e.from.y) / len }
    return { id: e.id, name: e.name, at: e.from, gate: crossing(e.from, e.to, model.ovalExtent) ?? e.from, dir }
  })
  cache.set(model, portals)
  return portals
}

// ── Tamaños en pantalla ─────────────────────────────────────────
export const portalFont = (scale: number) => clamp(9.5 + scale * 3, 10.5, 13)
const baseMarkRadius = (scale: number) => clamp(5 + scale * 6, 8, 12)

/**
 * Radio de las marcas con cierta cámara. Algunas entradas están muy juntas (Av. Miraflores y
 * Av. El Ejército, Av. Perú y Jr. Unión): con el mapa alejado, las marcas se achican lo justo
 * para no encimarse.
 */
export function portalMarkRadius(model: CityMapModel, view: MapView): number {
  const pts = portalsOf(model).map((p) => toScreen(view, p.at))
  let closest = Infinity
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) closest = Math.min(closest, dist(pts[i], pts[j]))
  // Dos cuadrados de radio r no se tocan si sus centros están a más de 2r (en el peor giro, 2r·1,42).
  return clamp(Math.min(baseMarkRadius(view.scale), closest / 2.9), 4.5, 12)
}

/** Nombre en una o dos líneas (los largos se parten por el espacio más cercano al medio). */
export function portalLines(name: string): string[] {
  if (name.length <= 14 || !name.includes(' ')) return [name]
  const spaces = [...name].flatMap((c, i) => (c === ' ' ? [i] : []))
  const cut = spaces.reduce((b, i) => (Math.abs(i - name.length / 2) < Math.abs(b - name.length / 2) ? i : b))
  return [name.slice(0, cut), name.slice(cut + 1)]
}

/** Medio ancho y medio alto del nombre (texto en negrita, mayúsculas y minúsculas). */
export function portalLabelSize(lines: string[], font: number): { hw: number; hh: number } {
  const longest = Math.max(...lines.map((l) => l.length))
  return { hw: (longest * font * 0.6) / 2 + 2, hh: (lines.length * font * 1.2) / 2 + 1 }
}

// ── Dónde va cada portada en la pantalla ────────────────────────
export interface PortalSpot {
  id: string
  name: string
  lines: string[]
  font: number
  /** Centro de la marca y su radio (píxeles). */
  mark: Pt
  markR: number
  /** Dirección de la avenida hacia afuera, en la pantalla. */
  dir: Pt
  /** Rectángulo del nombre (derecho). */
  label: Box
  /** true si no se encontró un lugar sin chocar (se usa en las pruebas). */
  crowded: boolean
}

/** Caja (derecha) de la marca. */
export const markBox = (s: Pick<PortalSpot, 'mark' | 'markR'>): Box => ({ cx: s.mark.x, cy: s.mark.y, hw: s.markR, hh: s.markR, angle: 0 })

/** Ubica una sola portada: el nombre se aleja por la avenida hasta no chocar con nada de `avoid`. */
export function placePortal(model: CityMapModel, view: MapView, p: Portal, name: string, oval: Pt[], avoid: Box[]): PortalSpot {
  const mark = toScreen(view, p.at)
  const tip = toScreen(view, { x: p.at.x + p.dir.x, y: p.at.y + p.dir.y })
  const l = dist(mark, tip) || 1
  const dir = { x: (tip.x - mark.x) / l, y: (tip.y - mark.y) / l }
  const markR = portalMarkRadius(model, view)
  const font = portalFont(view.scale)
  const lines = portalLines(name)
  const { hw, hh } = portalLabelSize(lines, font)
  // Cuánto mide el rectángulo en la dirección de la avenida (desde su centro hasta su borde).
  const along = Math.abs(dir.x) * hw + Math.abs(dir.y) * hh
  // (La marca es un cuadrado: su punta en diagonal llega a 1,42 veces su radio.)
  const start = Math.max(dist(mark, toScreen(view, p.gate)), markR * 1.42) + 2
  const at = (k: number): Box => {
    const s = start + k * 5 + along
    return { cx: mark.x + dir.x * s, cy: mark.y + dir.y * s, hw, hh, angle: 0 }
  }
  const free = (b: Box) => !boxPoints(b).some((q) => pointInPolygon(q, oval)) && !avoid.some((o) => boxesOverlap(o, b))
  for (let k = 0; k <= 12; k++) {
    const label = at(k)
    if (free(label)) return { id: p.id, name, lines, font, mark, markR, dir, label, crowded: false }
  }
  return { id: p.id, name, lines, font, mark, markR, dir, label: at(0), crowded: true }
}

/** Las 8 portadas: primero todas las marcas, después los nombres (cada uno esquiva lo ya puesto). */
export function placePortals(model: CityMapModel, view: MapView): PortalSpot[] {
  const portals = portalsOf(model)
  const oval = model.ovalExtent.map((q) => toScreen(view, q))
  const markR = portalMarkRadius(model, view)
  const marks = portals.map((p) => markBox({ mark: toScreen(view, p.at), markR }))
  const placed: Box[] = []
  return portals.map((p) => {
    const spot = placePortal(model, view, p, p.name, oval, [...marks, ...placed])
    placed.push(spot.label)
    return spot
  })
}

// ── Cámara que encuadra el óvalo CON sus 8 portadas ─────────────
const toPadding = (p: number | Padding): Padding => (typeof p === 'number' ? { top: p, right: p, bottom: p, left: p } : p)

/**
 * Encuadra el óvalo completo y los nombres de las 8 portadas en el espacio libre
 * (la pantalla menos `padding`), sin tapar las zonas `reserved` (brújula, botones…).
 * Como los nombres miden lo mismo en píxeles a cualquier acercamiento, se busca el
 * acercamiento más grande en el que todo cabe (búsqueda por mitades).
 */
export function fitWithPortals(
  model: CityMapModel,
  rotationDeg: number,
  width: number,
  height: number,
  padding: number | Padding,
  reserved: ScreenRect[] = [],
  extra: Pt[] = [],
): MapView {
  const pad = toPadding(padding)
  const [freeW, freeH] = [width - pad.left - pad.right, height - pad.top - pad.bottom]
  const freeCenter = { x: pad.left + freeW / 2, y: pad.top + freeH / 2 }
  const middle = model.ovalExtent.reduce((s, q) => ({ x: s.x + q.x / model.ovalExtent.length, y: s.y + q.y / model.ovalExtent.length }), { x: 0, y: 0 })

  // Recuadro de todo (óvalo, puntos extra, marcas y nombres) con cierto acercamiento.
  const frame = (scale: number) => {
    const view: MapView = { rotationDeg, center: middle, scale, width, height }
    const spots = placePortals(model, view)
    const pts = [...model.ovalExtent, ...extra].map((q) => toScreen(view, q))
    const boxes = spots.flatMap((s) => [s.label, markBox(s)])
    const xs = [...pts.map((q) => q.x), ...boxes.flatMap((b) => [b.cx - b.hw, b.cx + b.hw])]
    const ys = [...pts.map((q) => q.y), ...boxes.flatMap((b) => [b.cy - b.hh, b.cy + b.hh])]
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
    // Se mueve la cámara para que ese recuadro quede en el centro del espacio libre.
    const shift = { x: (box.x0 + box.x1) / 2 - freeCenter.x, y: (box.y0 + box.y1) / 2 - freeCenter.y }
    const centered: MapView = { ...view, center: fromScreen(view, { x: width / 2 + shift.x, y: height / 2 + shift.y }) }
    return { fits: box.x1 - box.x0 <= freeW && box.y1 - box.y0 <= freeH, view: centered }
  }
  const covers = (view: MapView) => {
    const spots = placePortals(model, view)
    const zones = reserved.map(rectToBox)
    return spots.some((s) => zones.some((z) => boxesOverlap(z, s.label) || boxesOverlap(z, markBox(s))))
  }

  // El acercamiento al que el óvalo solo (sin nombres) llenaría el espacio: el máximo posible.
  const probe: MapView = { rotationDeg, center: middle, scale: 1, width, height }
  const ps = model.ovalExtent.map((q) => toScreen(probe, q))
  const spanX = Math.max(...ps.map((q) => q.x)) - Math.min(...ps.map((q) => q.x))
  const spanY = Math.max(...ps.map((q) => q.y)) - Math.min(...ps.map((q) => q.y))
  let hi = Math.min(freeW / spanX, freeH / spanY)
  let lo = hi * 0.2
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2
    if (frame(mid).fits) lo = mid
    else hi = mid
  }
  let result = frame(lo).view
  // Si algún nombre queda bajo un botón, se aleja un poco más.
  for (let i = 0; i < 15 && covers(result); i++) result = frame(result.scale * 0.96).view
  return result
}
