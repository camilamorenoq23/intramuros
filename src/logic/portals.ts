import type { CityMapModel, Pt } from './cityMap.ts'
import { dist, pointInPolygon } from './cityMap.ts'
import { fromScreen, toScreen, type MapView, type Padding } from './mapView.ts'
import type { PortalType } from './portalType.ts'
import { boxesOverlap, boxPoints, rectToBox, type Box, type ScreenRect } from './screenBox.ts'

// Las portadas de la muralla (Fase 4, Paso 1; desde los Ajustes, 11: entradas, salidas y una doble).
// La Av. España sigue el trazo de la antigua muralla y las avenidas que llegan a ella
// son como sus puertas. Cada entrada se dibuja SIEMPRE igual:
// - una marca de portada sobre la Av. España, justo donde llega la avenida;
// - su nombre por FUERA del óvalo, en la línea de la avenida, alejándose del centro.
// El nombre va derecho (horizontal) para que se lea igual en cualquier giro del mapa.
// Los "accesos a la Av. España" (Fase 4, Paso 2: vías que llegan a ella sin seguir al centro)
// usan el mismo sistema con una marca y una letra más chicas, y ceden el lugar a las portadas.
// Aquí solo hay cuentas (dónde va cada cosa); el dibujo está en components/mapOverlay.tsx.

export interface Portal {
  id: string
  name: string
  /** Portada (entrada, salida o doble) o acceso a la Av. España. */
  kind: 'portal' | 'access'
  /** Dónde va la marca: el cruce de la avenida con la Av. España (metros). */
  at: Pt
  /** Dónde la avenida cruza el borde de afuera del óvalo (metros). */
  gate: Pt
  /** Dirección de la avenida hacia afuera (vector de largo 1, en metros). */
  dir: Pt
  /** Solo portadas: entrada, salida, doble o peatonal. */
  type?: PortalType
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
    return { id: e.id, name: e.name, kind: 'portal' as const, at: e.from, gate: crossing(e.from, e.to, model.ovalExtent) ?? e.from, dir, type: e.type }
  })
  cache.set(model, portals)
  return portals
}

/** Un acceso a menos de esto (metros) de una portada comparte su esquina. */
const SHARED_CORNER = 45
/** Cuánto se corre (metros, por su propia avenida) la marca de un acceso que comparte esquina. */
const SHARED_SHIFT = 80

const accessCache = new WeakMap<CityMapModel, Portal[]>()
/** Los accesos a la Av. España, con la misma forma que las portadas. */
export function accessesOf(model: CityMapModel): Portal[] {
  const hit = accessCache.get(model)
  if (hit) return hit
  const portals = portalsOf(model)
  const list = model.accesses.map((a) => {
    const len = dist(a.from, a.to) || 1
    const dir = { x: (a.to.x - a.from.x) / len, y: (a.to.y - a.from.y) / len }
    // Si el acceso llega a la misma esquina que una portada (Av. Juan Pablo II y Av. Pedro
    // Muñiz), su marca se corre unos metros por su propia avenida, hacia afuera: así no tapa
    // la portada ni obliga a achicar todas las marcas.
    const crowded = portals.some((p) => dist(p.at, a.from) < SHARED_CORNER)
    const at = crowded ? { x: a.from.x + dir.x * SHARED_SHIFT, y: a.from.y + dir.y * SHARED_SHIFT } : a.from
    return { id: a.id, name: a.name, kind: 'access' as const, at, gate: crossing(a.from, a.to, model.ovalExtent) ?? a.from, dir }
  })
  accessCache.set(model, list)
  return list
}

// ── Tamaños en pantalla ─────────────────────────────────────────
export const portalFont = (scale: number) => clamp(9.5 + scale * 3, 10.5, 13)
/** Letra de los accesos: un poco más chica que la de las portadas. */
export const accessFont = (scale: number) => clamp(8 + scale * 3, 9.5, 11.5)
const baseMarkRadius = (scale: number) => clamp(5 + scale * 6, 8, 12)

/**
 * Radio de las marcas con cierta cámara. Algunas entradas están muy juntas (Av. Miraflores y
 * Av. El Ejército, Av. Perú y Jr. Unión): con el mapa alejado, las marcas se achican lo justo
 * para no encimarse.
 */
export function portalMarkRadius(model: CityMapModel, view: MapView, withAccesses = true): number {
  const pts = portalsOf(model).map((p) => toScreen(view, p.at))
  let room = Infinity
  // Dos cuadrados de radio r no se tocan si sus centros están a más de 2r (en el peor giro, 2r·1,42).
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) room = Math.min(room, dist(pts[i], pts[j]) / 2.9)
  // Con un acceso cerca (su marca mide el 60 % de la de una portada): r + 0,6·r, por 1,45.
  if (withAccesses) {
    for (const a of accessesOf(model)) for (const q of pts) room = Math.min(room, dist(toScreen(view, a.at), q) / (1.45 * 1.6))
  }
  return clamp(Math.min(baseMarkRadius(view.scale), room), 3.5, 12)
}

/**
 * Radio de las marcas de los accesos: más chicas que las portadas (60 %) y, si alguna queda
 * muy cerca de otra marca, lo justo para no encimarse.
 */
export function accessMarkRadius(model: CityMapModel, view: MapView): number {
  const portalR = portalMarkRadius(model, view)
  const acc = accessesOf(model).map((p) => toScreen(view, p.at))
  const others = portalsOf(model).map((p) => toScreen(view, p.at))
  let room = Infinity
  for (let i = 0; i < acc.length; i++) {
    for (let j = i + 1; j < acc.length; j++) room = Math.min(room, dist(acc[i], acc[j]) / 2.9)
    // Entre un acceso (radio r) y una portada (radio R): centros a más de (r + R)·1,42.
    for (const o of others) room = Math.min(room, dist(acc[i], o) / 1.45 - portalR)
  }
  return clamp(Math.min(portalR * 0.6, room), 3.5, 8)
}

/**
 * Señal de entrada / salida / doble de cada portada (Fase 4, Ajustes): un círculo chico pegado
 * a la marca, sobre la avenida, del lado de afuera. Su radio y su distancia al centro de la marca.
 */
export const portalSignRadius = (markR: number) => Math.max(4, markR * 0.62)
export const portalSignOffset = (markR: number) => markR + portalSignRadius(markR) * 0.4
/** Centro de la señal, en la pantalla (mark y dir ya en la pantalla). */
export const portalSignAt = (mark: Pt, dir: Pt, markR: number): Pt => ({
  x: mark.x + dir.x * portalSignOffset(markR),
  y: mark.y + dir.y * portalSignOffset(markR),
})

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

/** Pantallas más angostas que esto (px) son "de celular". */
export const NARROW_SCREEN = 600

/**
 * ¿Llevan nombre los accesos con esta cámara? (Ajustes 2, Paso 1.) En la compu, siempre.
 * En el celular, con el óvalo completo hay demasiados puntos: solo las portadas llevan
 * nombre, y los de los accesos aparecen al acercar (cuando el óvalo ya es 1,3 veces más
 * ancho que la pantalla). Sus marcas se ven siempre.
 */
export function accessNamesVisible(model: CityMapModel, view: MapView): boolean {
  if (view.width >= NARROW_SCREEN) return true
  const xs = model.ovalExtent.map((q) => toScreen(view, q).x)
  return Math.max(...xs) - Math.min(...xs) >= view.width * 1.3
}

/**
 * Los accesos que se dibujan con esta cámara: con el mapa muy alejado, un acceso pegado a una
 * portada (o a otro acceso) no se dibuja, para no encimar las marcas; aparece al acercarse.
 */
export function visibleAccesses(model: CityMapModel, view: MapView): Portal[] {
  const [portalR, accessR] = [portalMarkRadius(model, view), accessMarkRadius(model, view)]
  const taken: Box[] = portalsOf(model).flatMap((p) => portalBoxes(view, p, portalR))
  const out: Portal[] = []
  for (const a of accessesOf(model)) {
    const box = markBox({ mark: toScreen(view, a.at), markR: accessR })
    if (taken.some((t) => boxesOverlap(t, box))) continue
    taken.push(box)
    out.push(a)
  }
  return out
}

// ── Dónde va cada portada en la pantalla ────────────────────────
export interface PortalSpot {
  id: string
  name: string
  kind: Portal['kind']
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

/** Cajas de la marca de una portada y de su señal de entrada / salida, en la pantalla. */
export function portalBoxes(view: MapView, p: Portal, markR: number): Box[] {
  const mark = toScreen(view, p.at)
  const tip = toScreen(view, { x: p.at.x + p.dir.x, y: p.at.y + p.dir.y })
  const l = dist(mark, tip) || 1
  const sign = portalSignAt(mark, { x: (tip.x - mark.x) / l, y: (tip.y - mark.y) / l }, markR)
  return [markBox({ mark, markR }), markBox({ mark: sign, markR: portalSignRadius(markR) })]
}

/** Ubica una sola portada: el nombre se aleja por la avenida hasta no chocar con nada de `avoid`. */
export function placePortal(model: CityMapModel, view: MapView, p: Portal, name: string, oval: Pt[], avoid: Box[], withAccesses = true): PortalSpot {
  const mark = toScreen(view, p.at)
  const tip = toScreen(view, { x: p.at.x + p.dir.x, y: p.at.y + p.dir.y })
  const l = dist(mark, tip) || 1
  const dir = { x: (tip.x - mark.x) / l, y: (tip.y - mark.y) / l }
  const access = p.kind === 'access'
  const markR = access ? accessMarkRadius(model, view) : portalMarkRadius(model, view, withAccesses)
  const font = access ? accessFont(view.scale) : portalFont(view.scale)
  const lines = portalLines(name)
  const { hw, hh } = portalLabelSize(lines, font)
  // Cuánto mide el rectángulo en la dirección de la avenida (desde su centro hasta su borde).
  const along = Math.abs(dir.x) * hw + Math.abs(dir.y) * hh
  // (La marca es un cuadrado: su punta en diagonal llega a 1,42 veces su radio.)
  // Las portadas llevan además su señal de entrada / salida, sobre la avenida: el nombre empieza después.
  const markEnd = access ? markR * 1.42 : portalSignOffset(markR) + portalSignRadius(markR) * 1.42
  const start = Math.max(dist(mark, toScreen(view, p.gate)), markEnd) + 2
  const at = (k: number): Box => {
    const s = start + k * 5 + along
    return { cx: mark.x + dir.x * s, cy: mark.y + dir.y * s, hw, hh, angle: 0 }
  }
  const free = (b: Box) => !boxPoints(b).some((q) => pointInPolygon(q, oval)) && !avoid.some((o) => boxesOverlap(o, b))
  const spot = (label: Box, crowded: boolean): PortalSpot => ({ id: p.id, name, kind: p.kind, lines, font, mark, markR, dir, label, crowded })
  for (let k = 0; k <= (access ? 20 : 12); k++) {
    const label = at(k)
    if (free(label)) return spot(label, false)
  }
  // Los accesos, si la avenida está ocupada, prueban también un poco hacia los costados
  // (sin alejarse más de 35° de la línea de la avenida).
  if (access) {
    const side = { x: -dir.y, y: dir.x }
    for (let k = 0; k <= 16; k++) {
      for (const sign of [1, -1]) {
        for (const off of [0.35, 0.7]) {
          const base = at(k)
          const s = start + k * 5 + along
          const label = { ...base, cx: base.cx + side.x * sign * off * s, cy: base.cy + side.y * sign * off * s }
          if (free(label)) return spot(label, false)
        }
      }
    }
  }
  return spot(at(0), true)
}

/**
 * Las portadas y los accesos: primero todas las marcas, después los nombres (cada uno
 * esquiva lo ya puesto). Las portadas van primero: los accesos se acomodan alrededor.
 */
export function placePortals(model: CityMapModel, view: MapView, withAccesses = true, named?: ReadonlySet<string>): PortalSpot[] {
  const gates = [...portalsOf(model), ...(withAccesses ? visibleAccesses(model, view) : [])]
  const oval = model.ovalExtent.map((q) => toScreen(view, q))
  const [portalR, accessR] = [portalMarkRadius(model, view, withAccesses), accessMarkRadius(model, view)]
  const marks = gates.flatMap((p) => (p.kind === 'access' ? [markBox({ mark: toScreen(view, p.at), markR: accessR })] : portalBoxes(view, p, portalR)))
  const placed: Box[] = []
  // Las marcas de todas se reservan; los nombres, solo los de `named` (si viene).
  // Los accesos, solo si sus nombres se ven con esta cámara (en el celular, al acercar).
  const accessNames = accessNamesVisible(model, view)
  return gates.filter((p) => (!named || named.has(p.id)) && (p.kind !== 'access' || accessNames)).map((p) => {
    const spot = placePortal(model, view, p, p.name, oval, [...marks, ...placed], withAccesses)
    placed.push(spot.label)
    return spot
  })
}

// ── Cámara que encuadra el óvalo CON sus portadas (y sus accesos) ──
const toPadding = (p: number | Padding): Padding => (typeof p === 'number' ? { top: p, right: p, bottom: p, left: p } : p)

/**
 * Encuadra el óvalo completo y los nombres de las portadas en el espacio libre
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
  /** ¿También caben los nombres de los accesos a la Av. España? (Sí en Explorar; no en las preguntas.) */
  withAccesses = true,
  /** Si viene, solo esas portadas y accesos llevan nombre (los demás, solo la marca). */
  named?: ReadonlySet<string>,
): MapView {
  const pad = toPadding(padding)
  const [freeW, freeH] = [width - pad.left - pad.right, height - pad.top - pad.bottom]
  const freeCenter = { x: pad.left + freeW / 2, y: pad.top + freeH / 2 }
  const middle = model.ovalExtent.reduce((s, q) => ({ x: s.x + q.x / model.ovalExtent.length, y: s.y + q.y / model.ovalExtent.length }), { x: 0, y: 0 })

  // Recuadro de todo (óvalo, puntos extra, marcas y nombres) con cierto acercamiento.
  const frame = (scale: number) => {
    const view: MapView = { rotationDeg, center: middle, scale, width, height }
    const spots = placePortals(model, view, withAccesses, named)
    const pts = [...model.ovalExtent, ...extra, ...portalsOf(model).map((p) => p.at)].map((q) => toScreen(view, q))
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
    const spots = placePortals(model, view, withAccesses, named)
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
  // Los nombres de los accesos no pueden achicar mucho el óvalo: si obligan a alejar el mapa
  // más de un 15 %, se encuadra solo con las portadas (y el acceso que no quepa va sin nombre).
  if (withAccesses) {
    const portalsOnly = fitWithPortals(model, rotationDeg, width, height, padding, reserved, extra, false, named)
    if (result.scale < portalsOnly.scale * 0.8) return portalsOnly
  }
  return result
}
