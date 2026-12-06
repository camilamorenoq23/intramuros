import type { Intersection, Segment, Street } from '../../data/types.ts'
import type { Pt } from '../cityMap.ts'
import { orderedSegments } from '../explore.ts'
import type { QuizContext } from './types.ts'

// Consultas al grafo que usan los generadores de preguntas.
// Todas leen los datos tal como están (calles, esquinas, cuadras, lugares, entradas).

export const RING = 'av-espana'

export function streetById(ctx: QuizContext, id: string): Street {
  const s = ctx.data.streets.find((x) => x.id === id)
  if (!s) throw new Error(`No existe la calle ${id}`)
  return s
}

export const nameOf = (ctx: QuizContext, id: string) => streetById(ctx, id).name

/** Nombre dentro de una frase: "la Av. España", "el Jr. Unión", "Pizarro". */
export function inPhrase(name: string): string {
  if (/^av\./i.test(name)) return `la ${name}`
  if (/^jr\./i.test(name)) return `el ${name}`
  return name
}

/** Calles de un eje ordenadas (horizontales de arriba hacia abajo y verticales de izquierda a derecha, en la vista clásica). */
export function streetsOfAxis(ctx: QuizContext, axis: 'horizontal' | 'vertical'): Street[] {
  return ctx.data.streets.filter((s) => s.axis === axis).sort((a, b) => a.order - b.order)
}

/** Esquinas de una calle en orden, de una punta a la otra (en calles de un sentido, en el sentido del tránsito). */
export function streetPath(ctx: QuizContext, streetId: string): string[] {
  const legs = orderedSegments(streetId, ctx.data.segments)
  return legs.flatMap((s, i) => (i === 0 ? [s.from, s.to] : [s.to]))
}

export function corner(ctx: QuizContext, id: string): Intersection {
  const c = ctx.data.intersections.find((x) => x.id === id)
  if (!c) throw new Error(`No existe la esquina ${id}`)
  return c
}

/** Calles que cruzan a esta en la esquina (sin la propia). */
export const crossStreetsAt = (ctx: QuizContext, cornerId: string, streetId: string) =>
  corner(ctx, cornerId).streets.filter((id) => id !== streetId)

/** Nombre de lo que se cruza en una esquina, para una frase: "Junín", "la Av. España". */
export const crossLabel = (ctx: QuizContext, cornerId: string, streetId: string) =>
  crossStreetsAt(ctx, cornerId, streetId).map((id) => inPhrase(nameOf(ctx, id))).join(' / ')

/** Esquinas donde se encuentran dos calles. */
export const cornersOf = (ctx: QuizContext, a: string, b: string) =>
  ctx.data.intersections.filter((c) => c.streets.includes(a) && c.streets.includes(b)).map((c) => c.id)

/** Esquinas de adentro del óvalo (ninguna de sus calles es la Av. España). */
export const interiorCorners = (ctx: QuizContext) => ctx.data.intersections.filter((c) => !c.streets.includes(RING))

/** La cuadra que une dos esquinas vecinas. */
export function segmentBetween(ctx: QuizContext, a: string, b: string): Segment | undefined {
  return ctx.data.segments.find((s) => (s.from === a && s.to === b) || (s.from === b && s.to === a))
}

/** ¿Se puede ir en auto por esta cuadra saliendo desde la esquina "from"? */
export function canDriveFrom(seg: Segment, from: string): boolean {
  if (seg.flow === 'pedestrian') return false
  return seg.flow === 'twoway' || seg.from === from
}

/** Esquinas de la manzana de un lugar (las de su cuadrilátero en el grafo). */
export function landmarkCorners(ctx: QuizContext, landmarkId: string): string[] {
  return ctx.model.landmarks.find((l) => l.id === landmarkId)?.cornerIds ?? []
}

/** Posición en metros de una esquina o de un lugar. */
export const cornerAt = (ctx: QuizContext, id: string): Pt => ctx.model.corners.find((c) => c.id === id)!.at
export const landmarkAt = (ctx: QuizContext, id: string): Pt => ctx.model.landmarks.find((l) => l.id === id)!.at

// ── Entradas: "a tu izquierda / a tu derecha" ─────────────────────

export interface EntryFrame {
  entryId: string
  entryName: string
  /** Calle por la que sigues al entrar. */
  streetId: string
  /** Esquina de la Av. España donde entras. */
  origin: Pt
  /** Hacia dónde miras (de afuera hacia el centro). */
  heading: Pt
}

/**
 * Cómo miras al entrar: desde la esquina de la Av. España, A LO LARGO de la calle por la
 * que sigues (hasta su otra punta). Ojo: no se usa la dirección de la avenida de afuera,
 * porque algunas llegan torcidas (la Av. Moche no está alineada con D. de Almagro).
 */
export function entryFrame(ctx: QuizContext, entryId: string): EntryFrame {
  const entry = ctx.data.entries.find((e) => e.id === entryId)!
  const streetId = entry.continuationOf!
  let path = streetPath(ctx, streetId)
  if (path[0] !== entry.intersectionId) path = [...path].reverse()
  const [origin, far] = [cornerAt(ctx, path[0]), cornerAt(ctx, path.at(-1)!)]
  return {
    entryId,
    entryName: entry.name,
    streetId,
    origin,
    heading: { x: far.x - origin.x, y: far.y - origin.y },
  }
}

/**
 * De qué lado de una calle queda la manzana de un lugar, solo con los datos:
 * "lower" = del lado de las calles con número de orden menor (arriba o a la izquierda en
 * la vista clásica), "higher" = del otro lado. null si su manzana no deja claro el lado.
 */
export function blockSide(ctx: QuizContext, landmarkId: string, streetId: string): 'lower' | 'higher' | null {
  const s = streetById(ctx, streetId)
  const l = ctx.data.landmarks.find((x) => x.id === landmarkId)!
  const orders = l.streets.map((id) => streetById(ctx, id)).filter((x) => x.axis === s.axis).map((x) => x.order)
  if (orders.length === 0) return null
  if (Math.max(...orders) <= s.order && Math.min(...orders) < s.order) return 'lower'
  if (Math.min(...orders) >= s.order && Math.max(...orders) > s.order) return 'higher'
  return null
}

/** Al entrar por este lado del óvalo, ¿tu izquierda es el lado de los números de orden menores? */
export const leftIsLower = (side: 'top' | 'bottom' | 'left' | 'right') => side === 'bottom' || side === 'left'

/**
 * Distancia lateral (metros) de un punto a la línea por la que avanzas:
 * positiva = a tu derecha, negativa = a tu izquierda (en el plano, la "y" crece hacia el sur).
 */
export function lateral(frame: EntryFrame, p: Pt): number {
  const { origin: o, heading: h } = frame
  const len = Math.hypot(h.x, h.y) || 1
  return (h.x * (p.y - o.y) - h.y * (p.x - o.x)) / len
}

/** Cuánto avanzaste (metros) en la dirección en que miras. */
export function ahead(frame: EntryFrame, p: Pt): number {
  const { origin: o, heading: h } = frame
  const len = Math.hypot(h.x, h.y) || 1
  return (h.x * (p.x - o.x) + h.y * (p.y - o.y)) / len
}

// ── Lugares dentro de una frase ───────────────────────────────────

/** Artículo de un lugar según cómo empieza su nombre (las marcas van sin artículo: "Plaza Vea", "Zarzar"). */
function placeArticle(name: string): 'el' | 'la' | 'los' | '' {
  if (/^(Iglesia|Catedral|Plazuela|Municipalidad|Plaza de )/.test(name)) return 'la'
  if (/^(Colegio|Hospital|Teatro|Museo|Banco|Hotel|Club|Coliseo|Mercado|Chifa)\b/.test(name)) return 'el'
  if (/^Bomberos\b/.test(name)) return 'los'
  return ''
}

/** "la Catedral de Trujillo", "el Hospital Belén", "Plaza Vea". */
export function placeInPhrase(name: string): string {
  const article = placeArticle(name)
  return article ? `${article} ${name}` : name
}

/** "de la Catedral de Trujillo", "del Hospital Belén", "de Plaza Vea". */
export function ofPlace(name: string): string {
  const article = placeArticle(name)
  if (article === 'el') return `del ${name}`
  return article ? `de ${article} ${name}` : `de ${name}`
}

/** Primera letra en mayúscula. */
export const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1)
