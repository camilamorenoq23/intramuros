import type { CityMapModel, Pt } from './cityMap.ts'
import { dist } from './cityMap.ts'
import { orderedSegments, positionAlong, type ExploreData } from './explore.ts'

// Perspectivas del mapa: desde dónde se mira y, por lo tanto, qué es
// "izquierda" y qué es "derecha".
//
// Recordatorio de coordenadas: en el plano, x crece hacia el este e y hacia el
// SUR (como una pantalla con el norte arriba). Girar el mapa "rotationDeg" grados
// en sentido horario es lo que hace la cámara (ver mapView.ts).

/** "Vista clásica" (la orientación del plano tradicional), "Norte arriba", una entrada ("entry:av-peru") o un giro libre. */
export type PerspectiveId = 'classic' | 'north' | `entry:${string}` | 'free'

/** "Vista clásica": el plano tradicional del centro, con el norte abajo a la derecha. */
export const CLASSIC_ROTATION = 135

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

export function perspectiveRotation(id: PerspectiveId, model: CityMapModel, freeRotation = CLASSIC_ROTATION): number {
  if (id === 'classic') return CLASSIC_ROTATION
  if (id === 'north') return 0
  if (id === 'free') return normalizeDeg(freeRotation)
  const entry = model.entries.find((e) => e.id === id.slice('entry:'.length))
  return entry ? entryRotation(entry) : CLASSIC_ROTATION
}

/** Hacia dónde apunta el norte en la pantalla, en palabras: "El norte apunta abajo a la derecha". */
export function northText(rotationDeg: number): string {
  const sides = ['arriba', 'arriba a la derecha', 'a la derecha', 'abajo a la derecha', 'abajo', 'abajo a la izquierda', 'a la izquierda', 'arriba a la izquierda']
  return `El norte apunta ${sides[Math.round(normalizeDeg(rotationDeg) / 45) % 8]}`
}

/** Nombre de la perspectiva para mostrar: "Vista clásica", "Entrada Av. Perú"... */
export function perspectiveLabel(id: PerspectiveId, entries: { id: string; name: string }[]): string {
  if (id === 'classic') return 'Vista clásica'
  if (id === 'north') return 'Norte arriba'
  if (id === 'free') return 'Giro libre'
  const e = entries.find((x) => `entry:${x.id}` === id)
  return e ? `Entrada ${e.name}` : 'Perspectiva'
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
  const origin = shape.from
  // Mirando hacia el centro: del extremo de afuera hacia la esquina de la Av. España.
  const heading = { x: shape.from.x - shape.to.x, y: shape.from.y - shape.to.y }

  // Recorrido de la calle desde la entrada hacia adentro.
  const legs = orderedSegments(streetId, data.segments)
  const path = legs.flatMap((s, i) => (i === 0 ? [s.from, s.to] : [s.to])).map((id) => ({ id, at: cornerAt.get(id)! }))
  if (path[0]?.id !== entry.intersectionId) path.reverse()
  const pathPts = path.map((c) => c.at)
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

  // Calles paralelas: las vecinas en el orden de la imagen (misma dirección, orden ±1).
  const neighbors = data.streets.filter((s) => s.axis === street.axis && Math.abs(s.order - street.order) === 1)
  let leftStreet: string | undefined
  let rightStreet: string | undefined
  for (const n of neighbors) {
    const pts = model.corners.filter((c) => c.streetIds.includes(n.id) && !c.streetIds.includes('av-espana')).map((c) => c.at)
    if (pts.length === 0) continue
    const nearest = pts.reduce((m, p) => (dist(p, origin) < dist(m, origin) ? p : m))
    if (sideOf(origin, heading, nearest) === 'left') leftStreet = n.name
    else rightStreet = n.name
  }

  // Lugares sobre la calle, del más cercano a la entrada al más lejano.
  const along = model.landmarks
    .filter((l) => data.landmarks.find((x) => x.id === l.id)?.streets.includes(streetId))
    .map((l) => ({ l, s: positionAlong(l.at, pathPts) }))
    .sort((a, b) => a.s - b.s)
  const firstOn = (side: Side) => along.find(({ l }) => sideOf(origin, heading, l.at) === side)?.l.name
  const leftLandmark = firstOn('left')
  const rightLandmark = firstOn('right')

  const sentences = [`Entraste por ${entry.name}: sigues por ${street.name}.`]
  if (leftLandmark && rightLandmark) sentences.push(`A tu izquierda queda ${leftLandmark} y a tu derecha ${rightLandmark}.`)
  else if (leftLandmark) sentences.push(`A tu izquierda queda ${leftLandmark}; a tu derecha no hay lugares de referencia sobre ${street.name}.`)
  else if (rightLandmark) sentences.push(`A tu derecha queda ${rightLandmark}; a tu izquierda no hay lugares de referencia sobre ${street.name}.`)
  if (leftStreet && rightStreet) sentences.push(`La calle paralela de tu izquierda es ${leftStreet}, y la de tu derecha, ${rightStreet}.`)
  else if (leftStreet) sentences.push(`La calle paralela de tu izquierda es ${leftStreet}.`)
  else if (rightStreet) sentences.push(`La calle paralela de tu derecha es ${rightStreet}.`)
  if (firstCross) sentences.push(`La primera calle que cruzas es ${firstCross}.`)
  sentences.push(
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
    entryId, entryName: entry.name, streetId, streetName: street.name, canDrive, driveUntil,
    stopReason: canDrive === 'partial' ? stopReason : undefined,
    leftStreet, rightStreet, leftLandmark, rightLandmark, firstCross, sentences,
  }
}
