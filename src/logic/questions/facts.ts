import type { ImageSide, Intersection, Segment, Street } from '../../data/types.ts'
import type { Pt } from '../cityMap.ts'
import { orderedSegments } from '../explore.ts'
import type { PerspectiveId } from '../perspective.ts'
import { pick } from './random.ts'
import type { QuizContext, Rng } from './types.ts'

export { joinAnd } from '../describe.ts'
export { leftIsLower } from '../perspective.ts'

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
  if (/^calle /i.test(name)) return `la ${name}`
  return name
}

// ── Lados del óvalo (no cambian al girar el mapa) ────────────────
// Regla de la app: nunca "arriba/abajo/izquierda/derecha" sin decir desde qué entrada.
// Para sentidos y orden se nombran los lados del óvalo.

/** Nombre de cada lado del óvalo: "el lado de Larco", "el lado de El Recreo"… */
export const SIDE_NAME: Record<ImageSide, string> = { top: 'Larco', bottom: 'El Recreo', left: 'Atahualpa', right: 'Mansiche' }

/** Cómo se nombra lo que está "más cerca" de cada lado: "la Av. Larco", "El Recreo"… */
export const SIDE_PLACE: Record<ImageSide, string> = { top: 'la Av. Larco', bottom: 'El Recreo', left: 'el lado de Atahualpa', right: 'la Av. Mansiche' }
// Ese lado se llama "el lado de Atahualpa" (decisión de Camila, Fase 7, Paso A): por el Jr. Atahualpa,
// una de sus portadas. La Av. Moche es solo un acceso y se ve únicamente en Explorar.
/** "a la Av. Larco", "al lado de Atahualpa". */
export const nearTo = (side: ImageSide) => `a ${SIDE_PLACE[side]}`.replace(/^a el /, 'al ')
/** "de la Av. Larco", "del lado de Atahualpa". */
export const nearOf = (side: ImageSide) => `de ${SIDE_PLACE[side]}`.replace(/^de el /, 'del ')

/**
 * Entre qué lados se ORDENAN las calles de un eje: [lado de los números de orden menores,
 * lado de los mayores]. Las horizontales se suceden de Larco a El Recreo; las verticales,
 * de Atahualpa a Mansiche.
 */
export const AXIS_ENDS: Record<'horizontal' | 'vertical', [ImageSide, ImageSide]> = { horizontal: ['top', 'bottom'], vertical: ['left', 'right'] }

/** Hacia qué lado del óvalo va el tránsito de una calle de un solo sentido. */
export const DIRECTION_SIDE = { up: 'top', down: 'bottom', left: 'left', right: 'right' } as const satisfies Record<string, ImageSide>

/** "hacia el lado de Mansiche". */
export const towardSide = (side: ImageSide) => `hacia el lado de ${SIDE_NAME[side]}`

/**
 * Una entrada al azar para mirar el mapa de una pregunta. Si se pasa un eje, se eligen
 * entradas desde donde esas calles se ven de frente, una al lado de la otra (para
 * ordenar verticales conviene entrar por Larco o por el lado de El Recreo).
 */
export function quizPerspective(ctx: QuizContext, rng: Rng, across?: 'horizontal' | 'vertical'): PerspectiveId {
  const sides: ImageSide[] = across === 'vertical' ? ['top', 'bottom'] : across === 'horizontal' ? ['left', 'right'] : ['top', 'bottom', 'left', 'right']
  return `entry:${pick(rng, ctx.data.entries.filter((e) => sides.includes(e.side))).id}`
}

/** Qué significa "a tu izquierda" (se explica una sola vez, junto al enunciado). */
export const LEFT_HINT = (street: string) =>
  `"A tu izquierda" es del lado izquierdo de la calle por la que avanzas (${street}), mirando hacia el centro.`

/** Calles de un eje ordenadas por su número de orden (de Larco a El Recreo, o de Atahualpa a Mansiche). */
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

/** Manzana (id de model.blocks) de un lugar, si está dentro de una. */
export function landmarkBlock(ctx: QuizContext, landmarkId: string): string | undefined {
  const ids = landmarkCorners(ctx, landmarkId).join()
  return ids ? ctx.model.blocks.find((b) => b.cornerIds.join() === ids)?.id : undefined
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
 * "lower" = del lado de las calles con número de orden menor (hacia Larco o hacia Atahualpa),
 * "higher" = del otro lado. null si su manzana no deja claro el lado.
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

/** Artículo de un lugar según cómo empieza su nombre (las marcas van sin artículo: "BCP", "Portal F"). */
function placeArticle(name: string): 'el' | 'la' | 'las' | '' {
  if (/^(Iglesia|Catedral|Plazuela|Municipalidad|Plaza de |Casa |Corte |Universidad )/.test(name)) return 'la'
  if (/^(Colegio|Hospital|Teatro|Museo|Banco|Hotel|Club|Coliseo|Mercado|Paseo|Palacio|Paraninfo|Local|Supermercado)\b/.test(name)) return 'el'
  if (/^Galerías\b/.test(name)) return 'las'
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
