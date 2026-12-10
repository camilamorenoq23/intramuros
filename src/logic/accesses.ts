import type { ImageSide, Intersection, RingAccess, Segment, Street } from '../data/types.ts'
import type { CityMapModel } from './cityMap.ts'
import { dist } from './cityMap.ts'
import { joinAnd } from './describe.ts'

// Accesos a la Av. España (Fase 4, Paso 2): lo que dice el panel de Explorar al elegir uno.
// Un acceso es una vía de afuera que llega a la Av. España pero no es una de las portadas.
// Solo datos y textos: nada visual.

export interface AccessData {
  streets: Street[]
  intersections: Intersection[]
  segments: Segment[]
  accesses: RingAccess[]
  entries: { id: string; name: string }[]
}

/** Lado del óvalo de cada esquina del anillo, según cómo termina su id. */
const SIDE_OF_SUFFIX: Record<string, ImageSide> = { arriba: 'top', abajo: 'bottom', izquierda: 'left', derecha: 'right' }
const SIDE_NAME: Record<ImageSide, string> = { top: 'Larco', bottom: 'El Recreo', left: 'Atahualpa', right: 'Mansiche' }
export const ringCornerSide = (cornerId: string): ImageSide | undefined => SIDE_OF_SUFFIX[cornerId.split('-').at(-1) ?? '']

/** Distancia redondeada para leer: "a unos 30 m". */
export const aboutMeters = (m: number) => `a unos ${Math.max(10, Math.round(m / 10) * 10)} m`

export interface AccessInfo {
  /** Calles de adentro más cercanas, de la más cercana a la más lejana. */
  nearest: { streetId: string; name: string; meters: number }[]
  /** Portada más cercana. */
  portal: { id: string; name: string; meters: number } | null
  /** Las frases del panel, en orden. */
  sentences: string[]
}

export function accessInfo(accessId: string, data: AccessData, model: CityMapModel): AccessInfo | null {
  const a = data.accesses.find((x) => x.id === accessId)
  const shape = model.accesses.find((x) => x.id === accessId)
  if (!a || !shape) return null
  const streetName = new Map(data.streets.map((s) => [s.id, s.name]))
  const innerStreet = (cornerId: string) => data.intersections.find((i) => i.id === cornerId)?.streets.find((s) => s !== 'av-espana')
  const cornerAt = (cornerId: string) => model.corners.find((c) => c.id === cornerId)!.at

  // ¿Dónde llega? Entre dos esquinas del anillo, o justo en una.
  const side = ringCornerSide(a.atCorner ?? a.between[0]) ?? ringCornerSide(a.between[1])
  const sideText = side ? `, del lado de ${SIDE_NAME[side]}` : ''
  const [x, y] = a.between.map((c) => streetName.get(innerStreet(c) ?? '') ?? c)
  const where = a.atCorner
    ? `Llegas a la Av. España en la esquina con ${streetName.get(innerStreet(a.atCorner) ?? '') ?? a.atCorner}${sideText}.`
    : `Llegas a la Av. España entre ${joinAnd([x, y])}${sideText}.`

  // Calles más cercanas: la de la esquina (si llega a una) y las de las esquinas vecinas.
  const ring = model.corners.filter((c) => c.streetIds.includes('av-espana'))
  const corners = [...new Set([a.atCorner, ...a.between].filter((c): c is string => !!c))]
  if (a.atCorner) {
    // Llega justo a una esquina: se suman las esquinas vecinas del anillo a cada lado.
    const others = ring
      .filter((c) => c.id !== a.atCorner)
      .sort((p, q) => dist(p.at, shape.from) - dist(q.at, shape.from))
      .slice(0, 2)
    corners.push(...others.map((c) => c.id))
  }
  const nearest = [...new Set(corners)]
    .map((c) => ({ streetId: innerStreet(c) ?? '', meters: dist(cornerAt(c), shape.from) }))
    .filter((n) => n.streetId)
    .filter((n, i, all) => all.findIndex((m) => m.streetId === n.streetId) === i)
    .sort((p, q) => p.meters - q.meters)
    .slice(0, 3)
    .map((n) => ({ ...n, name: streetName.get(n.streetId) ?? n.streetId }))
  const nearText = nearest.map((n) => (n.meters < 25 ? `${n.name} (en la misma esquina)` : `${n.name} (${aboutMeters(n.meters)})`))
  const nearSentence = `Las calles más cercanas son ${joinAnd(nearText)}.`

  // Sentido del tránsito.
  const flowSentence =
    a.flow === 'twoway' ? 'Es de doble sentido: por aquí se llega a la Av. España y también se sale de ella.'
    : a.flow === 'arrive' ? 'Es de un solo sentido y llega a la Av. España: por aquí se llega en auto, pero no se sale.'
    : 'Es de un solo sentido y sale de la Av. España: por aquí se sale, pero no se llega en auto.'

  // Si llega a una esquina donde nace una calle de adentro (que va hacia el centro), se puede seguir por ella.
  let continueSentence = ''
  if (a.atCorner && a.flow !== 'leave') {
    const inner = innerStreet(a.atCorner)
    const startsHere = data.segments.some(
      (s) => s.streetId === inner && (s.from === a.atCorner || (s.flow === 'twoway' && s.to === a.atCorner)),
    )
    if (inner && startsHere) continueSentence = `En esa misma esquina empieza ${streetName.get(inner)}: por ella puedes seguir hacia el centro.`
  }

  // Portada más cercana (para no confundirlas).
  const portal = model.entries
    .map((e) => ({ id: e.id, name: data.entries.find((x) => x.id === e.id)?.name ?? e.name, meters: dist(e.from, shape.from) }))
    .sort((p, q) => p.meters - q.meters)[0] ?? null
  const portalSentence = portal
    ? `No es una portada: no sigue hacia el centro con su nombre. La portada más cercana es ${portal.name} (${aboutMeters(portal.meters)}).`
    : ''

  return { nearest, portal, sentences: [where, nearSentence, flowSentence, continueSentence, portalSentence].filter(Boolean) }
}
