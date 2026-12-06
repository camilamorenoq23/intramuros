import type { Segment } from '../data/types.ts'

// Funciones básicas sobre el grafo del mapa (esquinas = nodos, cuadras = aristas).
// Sin código visual: solo reciben datos y devuelven resultados.

export type ImageDirection = 'left' | 'right' | 'up' | 'down'

interface Point {
  x: number
  y: number
}

/** Dirección dominante (en la imagen) al ir de un punto a otro. */
export function imageDirection(from: Point, to: Point): ImageDirection {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 'right' : 'left'
  return dy >= 0 ? 'down' : 'up'
}

/** Vecinos de cada esquina sin importar el sentido de las cuadras. */
export function undirectedNeighbors(segments: Segment[]): Map<string, Set<string>> {
  const neighbors = new Map<string, Set<string>>()
  const link = (a: string, b: string) => {
    if (!neighbors.has(a)) neighbors.set(a, new Set())
    neighbors.get(a)!.add(b)
  }
  for (const s of segments) {
    link(s.from, s.to)
    link(s.to, s.from)
  }
  return neighbors
}

/** ¿Se puede llegar de cualquier esquina a cualquier otra (ignorando sentidos)? */
export function isConnected(nodeIds: string[], segments: Segment[]): boolean {
  if (nodeIds.length === 0) return true
  const neighbors = undirectedNeighbors(segments)
  const seen = new Set<string>([nodeIds[0]])
  const queue = [nodeIds[0]]
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const next of neighbors.get(current) ?? []) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  return nodeIds.every((id) => seen.has(id))
}

/** Ids que aparecen más de una vez. */
export function duplicateIds(items: { id: string }[]): string[] {
  const seen = new Set<string>()
  const duplicates = new Set<string>()
  for (const { id } of items) {
    if (seen.has(id)) duplicates.add(id)
    seen.add(id)
  }
  return [...duplicates]
}
