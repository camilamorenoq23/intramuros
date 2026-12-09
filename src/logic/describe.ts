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

/**
 * "y" o "e": antes de una palabra que suena "i" (Independencia, Hidalgo) se usa "e",
 * salvo que la "hi" vaya seguida de vocal (hielo → "y hielo").
 */
export function andBefore(word: string): 'y' | 'e' {
  const w = word.toLowerCase()
  if (/^h?[ií]/.test(w) && !/^hi[aeiouáéó]/.test(w)) return 'e'
  return 'y'
}

/** Nombre dentro de una frase: las avenidas llevan artículo ("la Av. España"), y las "Calle …" también. */
function inSentence(name: string): string {
  return /^(av\.|calle )/i.test(name) ? `la ${name}` : name
}

/** "A y B", "A, B y C" (con "e" cuando toca). */
export function joinAnd(names: string[]): string {
  if (names.length <= 1) return names.join('')
  const last = names.at(-1)!
  return `${names.slice(0, -1).join(', ')} ${andBefore(last)} ${last}`
}

/**
 * La manzana en una frase para leer:
 *   "Entre D. de Almagro y Orbegoso, y entre Pizarro e Independencia."
 *   "Sobre Bolognesi, entre Grau y Ayacucho." (manzana de tres calles)
 *   "En la esquina de Gamarra y la Av. España." (solo dos calles)
 */
export function blockSentence(streetIds: string[], streets: Street[]): string {
  const name = new Map(streets.map((s) => [s.id, s.name]))
  const groups = blockGroups(streetIds, streets)
    .map((group) => group.map((id) => inSentence(name.get(id) ?? id)))
    .filter((group) => group.length > 0)
  const pairs = groups.filter((g) => g.length >= 2)
  const singles = groups.filter((g) => g.length === 1).map((g) => g[0])
  if (pairs.length === 2) return `Entre ${joinAnd(pairs[0])}, ${andBefore('entre')} entre ${joinAnd(pairs[1])}.`
  if (pairs.length === 1 && singles.length === 1) return `Sobre ${singles[0]}, entre ${joinAnd(pairs[0])}.`
  if (pairs.length === 1) return `Entre ${joinAnd(pairs[0])}.`
  if (singles.length === 2) return `En la esquina de ${joinAnd(singles)}.`
  return singles.length === 1 ? `Sobre ${singles[0]}.` : ''
}
