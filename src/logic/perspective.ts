import type { CityMapModel, Pt } from './cityMap.ts'
import type { Segment } from '../data/types.ts'
import { orderedSegments, positionAlong, type ExploreData } from './explore.ts'
import { portalType, type PortalType } from './portalType.ts'

// Perspectivas del mapa: desde dónde se mira y, por lo tanto, qué es
// "izquierda" y qué es "derecha".
//
// Recordatorio de coordenadas: en el plano, x crece hacia el este e y hacia el
// SUR (como una pantalla con el norte arriba). Girar el mapa "rotationDeg" grados
// en sentido horario es lo que hace la cámara (ver mapView.ts).

/**
 * "Norte arriba", una entrada ("entry:av-peru") o un giro libre. Los accesos a la Av. España
 * también son perspectivas ("entry:av-28-de-julio"): llegar por ellos hacia el centro.
 */
export type PerspectiveId = 'north' | `entry:${string}` | 'free'

/** Perspectiva de la primera visita y a la que vuelve la brújula. */
export const DEFAULT_PERSPECTIVE: PerspectiveId = 'north'

/**
 * Lee una perspectiva guardada o de un enlace. Los nombres viejos ("classic", "image",
 * "clasica", "imagen": la antigua "Vista clásica") llevan a "Norte arriba".
 */
export function parsePerspective(value: string | undefined): PerspectiveId | undefined {
  if (!value) return undefined
  if (value === 'north' || value === 'norte' || value === 'free') return value === 'norte' ? 'north' : value
  if (['classic', 'image', 'clasica', 'imagen'].includes(value)) return 'north'
  const id = value.startsWith('entry:') ? value.slice(6) : value
  return `entry:${RENAMED_ENTRIES[id] ?? id}`
}

/** Ids viejos de portadas que cambiaron de nombre (enlaces y preferencias guardadas siguen sirviendo). */
const RENAMED_ENTRIES: Record<string, string> = {
  'calle-tupac-yupanqui': 'av-tupac-yupanqui',
  'calle-huayna-capac': 'av-huayna-capac',
  'calle-salaverry': 'jr-salaverry',
  'calle-agricultura': 'av-agricultura',
}

/** Ángulo en [0, 360). */
export const normalizeDeg = (deg: number) => ((deg % 360) + 360) % 360

/**
 * Giro para "entrar" por una avenida: la avenida queda ABAJO de la pantalla y el
 * centro hacia arriba, como si caminaras hacia el centro.
 * Se busca el giro que hace que la dirección "hacia afuera" apunte hacia abajo (90°).
 */
export function entryRotation(entry: { from: Pt; to: Pt }): number {
  const outward = Math.atan2(entry.to.y - entry.from.y, entry.to.x - entry.from.x) * (180 / Math.PI)
  return normalizeDeg(90 - outward)
}

export function perspectiveRotation(id: PerspectiveId, model: CityMapModel, freeRotation = 0): number {
  if (id === 'north') return 0
  if (id === 'free') return normalizeDeg(freeRotation)
  const key = id.slice('entry:'.length)
  const entry = model.entries.find((e) => e.id === key) ?? model.accesses.find((a) => a.id === key)
  return entry ? entryRotation(entry) : 0
}

/**
 * Cómo está girado el mapa, en palabras y sin "arriba" ni "derecha" (que cambian al
 * girar): "Norte arriba", "Como si entraras por Av. Perú" o "Giro libre".
 */
export function rotationText(rotationDeg: number, model: CityMapModel, entries: { id: string; name: string }[]): string {
  const off = (a: number, b: number) => Math.abs(((normalizeDeg(a - b) + 180) % 360) - 180)
  if (off(rotationDeg, 0) < 8) return 'Norte arriba'
  let best: { name: string; d: number; access: boolean } | null = null
  for (const e of [...model.entries, ...model.accesses]) {
    const d = off(rotationDeg, entryRotation(e))
    const name = entries.find((x) => x.id === e.id)?.name
    const access = model.accesses.includes(e as (typeof model.accesses)[number])
    if (name && d < 12 && (!best || d < best.d)) best = { name, d, access }
  }
  if (!best) return 'Giro libre'
  return best.access ? `Como si llegaras por ${best.name}` : `Como si entraras por ${best.name}`
}

/** Nombre de la perspectiva para mostrar: "Norte arriba", "Entrada Av. Perú", "Acceso Av. 28 de Julio"... */
export function perspectiveLabel(
  id: PerspectiveId,
  entries: { id: string; name: string; intersectionId?: string; continuationOf?: string }[],
  accesses: { id: string; name: string }[] = [],
  /** Con las cuadras, una portada de salida se nombra "Salida …" (si no, "Entrada …"). */
  segments?: Segment[],
): string {
  if (id === 'north') return 'Norte arriba'
  if (id === 'free') return 'Giro libre'
  const e = entries.find((x) => `entry:${x.id}` === id)
  if (e) {
    const salida = segments && e.intersectionId && portalType({ intersectionId: e.intersectionId, continuationOf: e.continuationOf }, segments) === 'salida'
    return `${salida ? 'Salida' : 'Entrada'} ${e.name}`
  }
  const a = accesses.find((x) => `entry:${x.id}` === id)
  return a ? `Acceso ${a.name}` : 'Perspectiva'
}

export type Side = 'left' | 'right'

/**
 * ¿El punto p queda a la izquierda o a la derecha de quien está en "origin"
 * mirando hacia "heading"? (producto cruz; con y hacia abajo, positivo = derecha)
 */
export function sideOf(origin: Pt, heading: Pt, p: Pt): Side {
  const cross = heading.x * (p.y - origin.y) - heading.y * (p.x - origin.x)
  return cross > 0 ? 'right' : 'left'
}

/** Hacia dónde es "arriba de la pantalla", en el plano, con un giro dado. */
export function screenUp(rotationDeg: number): Pt {
  const r = (-rotationDeg * Math.PI) / 180
  // (0, -1) de la pantalla, girado de vuelta al plano.
  return { x: Math.sin(r), y: -Math.cos(r) }
}

/** Izquierda o derecha EN LA PANTALLA, según la perspectiva (para los juegos). */
export function screenSide(rotationDeg: number, origin: Pt, p: Pt): Side {
  return sideOf(origin, screenUp(rotationDeg), p)
}

// ── Izquierda y derecha al entrar, SOLO con los datos ───────────────
// El número de orden de las calles crece del lado de Larco hacia el de El Recreo
// (horizontales) y del lado de Atahualpa hacia el de Mansiche (verticales). Si entras
// por el lado de El Recreo o el de Atahualpa, los números menores te quedan a la
// izquierda; si entras por Larco o Mansiche, a la derecha. Así no depende de la
// dirección de la avenida de afuera (la Av. Moche, por ejemplo, llega en diagonal).

/** ¿Los números de orden menores te quedan a la izquierda al entrar por este lado del óvalo? */
export const leftIsLower = (side: 'top' | 'bottom' | 'left' | 'right') => side === 'bottom' || side === 'left'

/** Lado de algo cuyo número de orden es "order", para quien avanza por la calle "ownOrder". */
export function sideByOrder(entrySide: 'top' | 'bottom' | 'left' | 'right', ownOrder: number, order: number): Side | null {
  if (order === ownOrder) return null
  return order < ownOrder === leftIsLower(entrySide) ? 'left' : 'right'
}

/** ¿Qué tan conocido es un lugar? (para elegir los de referencia al entrar) */
function fame(l: { major?: boolean; category: string }): number {
  if (l.major) return 3
  if (['church', 'square', 'government', 'justice', 'casona', 'museum', 'culture', 'health'].includes(l.category)) return 2
  if (['school', 'university', 'sport', 'service', 'bank'].includes(l.category)) return 1
  return 0
}

/**
 * Lugar de referencia a cada lado de cada entrada. Se elige mirando TODAS las
 * entradas a la vez, para que no se repitan; entre los que quedan, el más conocido
 * y, entre iguales, el más cercano a la entrada.
 */
const picksCache = new WeakMap<CityMapModel, Map<string, { left?: string; right?: string }>>()
export function entryLandmarkPicks(data: ExploreData, model: CityMapModel): Map<string, { left?: string; right?: string }> {
  const cached = picksCache.get(model)
  if (cached) return cached
  const used = new Map<string, number>()
  const picks = new Map<string, { left?: string; right?: string }>()
  for (const entry of data.entries) {
    const street = data.streets.find((s) => s.id === entry.continuationOf)
    if (!street || street.axis === 'ring') continue
    const path = orderedSegments(street.id, data.segments)
    const ids = path.flatMap((s, i) => (i === 0 ? [s.from, s.to] : [s.to]))
    if (ids[0] !== entry.intersectionId) ids.reverse()
    const pts = ids.map((id) => model.corners.find((c) => c.id === id)!.at)
    const choice: { left?: string; right?: string } = {}
    for (const side of ['left', 'right'] as const) {
      const candidates = data.landmarks
        .filter((l) => l.category !== 'walk' && l.streets.includes(street.id))
        .map((l) => {
          const others = l.streets.map((id) => data.streets.find((s) => s.id === id)!).filter((s) => s.axis === street.axis && s.id !== street.id)
          const sides = new Set(others.map((o) => sideByOrder(entry.side, street.order, o.order)))
          const at = model.landmarks.find((x) => x.id === l.id)!.at
          return { l, side: sides.size === 1 ? [...sides][0] : null, s: positionAlong(at, pts) }
        })
        .filter((c) => c.side === side)
        // Primero los que no se usaron en otra entrada; entre ellos, el más conocido y el más cercano.
        // Si todos ya se usaron (pasa con la Av. Agricultura, en Colón), el más cercano a la entrada.
        .sort((a, b) =>
          Number(used.has(a.l.id)) - Number(used.has(b.l.id)) ||
          (used.has(a.l.id) ? a.s - b.s : fame(b.l) - fame(a.l) || a.s - b.s))
      const best = candidates[0]
      if (best) {
        choice[side] = best.l.name
        used.set(best.l.id, (used.get(best.l.id) ?? 0) + 1)
      }
    }
    picks.set(entry.id, choice)
  }
  picksCache.set(model, picks)
  return picks
}

// ── Orientación en primera persona al entrar por una avenida ──────────

export interface EntryOrientation {
  entryId: string
  entryName: string
  streetId: string
  streetName: string
  /**
   * ¿Se puede seguir de frente en auto?
   * yes = toda la calle; partial = solo algunas cuadras (ver driveUntil);
   * walk = es peatonal desde la entrada; no = va en sentido contrario desde la entrada.
   */
  canDrive: 'yes' | 'partial' | 'walk' | 'no'
  /** Si es "partial": la calle que cruzas donde ya no puedes seguir en auto, y por qué. */
  driveUntil?: string
  stopReason?: 'contrary' | 'pedestrian'
  /** Calles paralelas a cada lado. */
  leftStreet?: string
  rightStreet?: string
  /** Primer lugar de referencia a cada lado, sobre la calle por la que sigues. */
  leftLandmark?: string
  rightLandmark?: string
  /** Primera calle que cruzas. */
  firstCross?: string
  /** Entrada, salida, doble o peatonal (según la primera cuadra de la calle). */
  type: PortalType
  /** El texto completo, en frases. */
  sentences: string[]
}

export function entryOrientation(entryId: string, data: ExploreData, model: CityMapModel): EntryOrientation | null {
  const entry = data.entries.find((e) => e.id === entryId)
  const shape = model.entries.find((e) => e.id === entryId)
  const streetId = entry?.continuationOf
  if (!entry || !shape || !streetId) return null
  const street = data.streets.find((s) => s.id === streetId)!
  const cornerAt = new Map(model.corners.map((c) => [c.id, c.at]))

  // Recorrido de la calle desde la entrada hacia adentro.
  const legs = orderedSegments(streetId, data.segments)
  const path = legs.flatMap((s, i) => (i === 0 ? [s.from, s.to] : [s.to])).map((id) => ({ id, at: cornerAt.get(id)! }))
  if (path[0]?.id !== entry.intersectionId) path.reverse()
  const nameOf = new Map(data.streets.map((s) => [s.id, s.name]))
  /** Nombre de la(s) calle(s) que cruzas en una esquina. */
  const crossName = (cornerId: string) =>
    data.intersections.find((c) => c.id === cornerId)!.streets.filter((id) => id !== streetId).map((id) => nameOf.get(id)).join(' / ')
  const firstCross = path[1] ? crossName(path[1].id) : undefined

  // ¿Hasta dónde se puede seguir de frente en auto? Se recorre cuadra por cuadra:
  // sirve si es de doble sentido o si va en el mismo sentido en que avanzas.
  let blocks = 0
  let stopReason: EntryOrientation['stopReason']
  for (; blocks + 1 < path.length; blocks++) {
    const [a, b] = [path[blocks].id, path[blocks + 1].id]
    const seg = legs.find((s) => (s.from === a && s.to === b) || (s.from === b && s.to === a))
    if (!seg || seg.flow === 'pedestrian') {
      stopReason = 'pedestrian'
      break
    }
    if (seg.flow === 'oneway' && seg.from !== a) {
      stopReason = 'contrary'
      break
    }
  }
  const canDrive: EntryOrientation['canDrive'] =
    blocks === path.length - 1 ? 'yes' : blocks > 0 ? 'partial' : stopReason === 'pedestrian' ? 'walk' : 'no'
  const driveUntil = canDrive === 'partial' ? crossName(path[blocks].id) : undefined

  // Calles paralelas: las vecinas en el orden (misma dirección, orden ±1), con el lado según los datos.
  const neighbors = data.streets.filter((s) => s.axis === street.axis && Math.abs(s.order - street.order) === 1)
  const leftStreet = neighbors.find((n) => sideByOrder(entry.side, street.order, n.order) === 'left')?.name
  const rightStreet = neighbors.find((n) => sideByOrder(entry.side, street.order, n.order) === 'right')?.name

  // Lugares de referencia: conocidos y, si se puede, distintos de los de otras entradas.
  const picks = entryLandmarkPicks(data, model).get(entryId) ?? {}
  const leftLandmark = picks.left
  const rightLandmark = picks.right

  // Por una SALIDA los autos salen: se cuenta primero eso, y después qué ves si entras a pie.
  const type = portalType(entry, data.segments)
  const sentences =
    type === 'salida'
      ? [`Por aquí salen los autos de ${street.name}. En auto no puedes entrar; a pie, sí.`, `Si entras a pie, sigues por ${street.name}.`]
      : [`Entraste por ${entry.name}: sigues por ${street.name}.`]
  if (leftLandmark && rightLandmark) sentences.push(`A tu izquierda queda ${leftLandmark} y a tu derecha ${rightLandmark}.`)
  else if (leftLandmark) sentences.push(`A tu izquierda queda ${leftLandmark}; a tu derecha no hay lugares de referencia sobre ${street.name}.`)
  else if (rightLandmark) sentences.push(`A tu derecha queda ${rightLandmark}; a tu izquierda no hay lugares de referencia sobre ${street.name}.`)
  if (leftStreet && rightStreet) sentences.push(`La calle paralela de tu izquierda es ${leftStreet}, y la de tu derecha, ${rightStreet}.`)
  else if (leftStreet) sentences.push(`La calle paralela de tu izquierda es ${leftStreet}.`)
  else if (rightStreet) sentences.push(`La calle paralela de tu derecha es ${rightStreet}.`)
  if (firstCross) sentences.push(`La primera calle que cruzas es ${firstCross}.`)
  if (type !== 'salida') sentences.push(
    canDrive === 'yes'
      ? `${street.name} va en tu mismo sentido: en auto puedes seguir de frente.`
      : canDrive === 'partial'
        ? stopReason === 'pedestrian'
          ? `En auto puedes seguir de frente hasta ${driveUntil}; desde ahí ${street.name} es peatonal.`
          : `En auto puedes seguir de frente solo hasta ${driveUntil}; desde ahí ${street.name} va en sentido contrario.`
      : canDrive === 'walk'
        ? `${street.name} es peatonal desde aquí: solo puedes seguir a pie.`
        : `Ojo: ${street.name} va en sentido contrario; en auto no puedes seguir de frente.`,
  )

  return {
    entryId, entryName: entry.name, streetId, streetName: street.name, canDrive, driveUntil, type,
    stopReason: canDrive === 'partial' ? stopReason : undefined,
    leftStreet, rightStreet, leftLandmark, rightLandmark, firstCross, sentences,
  }
}
