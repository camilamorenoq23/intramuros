import type { Street } from '../data/types.ts'

// Descripción de una manzana por sus calles, siempre con el mismo formato:
//   "horizontales · verticales", cada grupo en orden de la imagen.
// La Av. España va en el grupo que tiene una sola calle (es la que "cierra" ese
// lado de la manzana); si hay empate, va con las verticales.
// Ejemplos: "Junín / Colón · Grau / Ayacucho", "Orbegoso / Gamarra · Zepita / Av. España".

/** Los dos grupos de la descripción: [horizontales, verticales], con la Av. España en uno de ellos. */
function blockGroups(streetIds: string[], streets: Street[]): [string[], string[]] {
  const byId = new Map(streets.map((s) => [s.id, s]))
  const of = (axis: Street['axis']) =>
    streetIds
      .filter((id) => byId.get(id)?.axis === axis)
      .sort((a, b) => byId.get(a)!.order - byId.get(b)!.order)
  const horizontal = of('horizontal')
  const vertical = of('vertical')
  const ring = of('ring')
  if (horizontal.length === 1 && vertical.length !== 1) return [[...horizontal, ...ring], vertical]
  return [horizontal, [...vertical, ...ring]]
}

/** Calles de una manzana en el orden de su descripción. */
export function orderBlockStreets(streetIds: string[], streets: Street[]): string[] {
  return blockGroups(streetIds, streets).flat()
}

/** Texto de la descripción: "Junín / Colón · Grau / Ayacucho". */
export function describeBlock(streetIds: string[], streets: Street[]): string {
  const name = new Map(streets.map((s) => [s.id, s.name]))
  return blockGroups(streetIds, streets)
    .filter((group) => group.length > 0)
    .map((group) => group.map((id) => name.get(id) ?? id).join(' / '))
    .join(' · ')
}
