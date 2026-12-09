// Propuesta "¿Dónde estoy?" (rediseño de Detective) para la auditoría de los juegos. SOLO ANÁLISIS:
// no cambia la app. Arma pistas que NUNCA nombran las calles de la esquina y comprueba, contra
// todas las esquinas de adentro, que cada ejemplo tiene UNA sola respuesta.
// Escribe referencia/auditoria-donde-estoy.json (lo lee scripts/audit-games-report.ts).
//
// Familias de pistas (todas salen de los datos):
// - plaza: "Desde la Plaza de Armas, estoy 2 cuadras hacia el lado de El Recreo" (contando en una
//   sola dirección; 0 = "a la altura de la Plaza").
// - transito: "En mi esquina, una calle va hacia el lado de Mansiche y la otra hacia el lado de Larco".
// - se-ve: "Desde mi esquina se ve la Iglesia San Francisco" (su manzana toca la esquina).
// - muralla: "Estoy a 2 cuadras de la Av. España".
//
// Uso: node scripts/audit-where-am-i.ts

import { writeFileSync } from 'node:fs'
import type { Intersection } from '../src/data/types.ts'
import { quizCtx as ctx } from '../src/logic/appModel.ts'
import { cornerName } from '../src/logic/explore.ts'
import { AXIS_ENDS, DIRECTION_SIDE, interiorCorners, landmarkCorners, placeInPhrase, RING, SIDE_NAME, streetById, towardSide } from '../src/logic/questions/facts.ts'
import { placePhoto } from '../src/logic/placePhotos.ts'
import { isCommercial } from '../src/logic/tour.ts'

const CORNERS = interiorCorners(ctx)
const byId = new Map(ctx.data.intersections.map((c) => [c.id, c]))
const plaza = ctx.data.landmarks.find((l) => l.id === 'plaza-de-armas')!
const plazaStreets = plaza.streets.map((id) => streetById(ctx, id))

type Axis = 'horizontal' | 'vertical'
const streetOf = (c: Intersection, axis: Axis) => c.streets.map((id) => streetById(ctx, id)).find((s) => s.axis === axis)!

// ── Pista 1: a cuántas cuadras de la Plaza, en una dirección ──
function plazaClue(c: Intersection, axis: Axis) {
  const orders = plazaStreets.filter((s) => s.axis === axis).map((s) => s.order)
  const [lo, hi] = [Math.min(...orders), Math.max(...orders)]
  const o = streetOf(c, axis).order
  const [lowSide, highSide] = AXIS_ENDS[axis]
  const n = o < lo ? lo - o : o > hi ? o - hi : 0
  const side = o < lo ? lowSide : highSide
  const text = n === 0
    ? `Mi calle que va del lado de ${axis === 'horizontal' ? 'Moche al de Mansiche' : 'Larco al de El Recreo'} pasa junto a la Plaza de Armas.`
    : `Desde la Plaza de Armas, estoy ${n === 1 ? '1 cuadra' : `${n} cuadras`} ${towardSide(side)}.`
  return { family: axis === 'horizontal' ? 'plaza (Larco–El Recreo)' : 'plaza (Moche–Mansiche)', key: `plaza:${axis}:${n}:${n ? side : ''}`, text }
}

// ── Pista 2: hacia dónde van los autos en cada una de sus dos calles (en esa esquina) ──
function flowAt(c: Intersection, streetId: string): string {
  const s = streetById(ctx, streetId)
  if (s.direction === 'up' || s.direction === 'down' || s.direction === 'left' || s.direction === 'right') return `va ${towardSide(DIRECTION_SIDE[s.direction])}`
  const touching = ctx.data.segments.filter((x) => x.streetId === streetId && (x.from === c.id || x.to === c.id))
  if (touching.every((x) => x.flow === 'pedestrian')) return 'es peatonal'
  if (touching.every((x) => x.flow === 'twoway')) return 'es de doble sentido'
  // Calle con tramos distintos: se usa la cuadra de un solo sentido que llega a la esquina.
  const one = touching.find((x) => x.flow === 'oneway')
  if (!one) return 'cambia de sentido'
  const other = byId.get(one.from === c.id ? one.to : one.from)!
  const cross = (k: Intersection) => k.streets.map((id) => streetById(ctx, id)).find((x) => x.id !== streetId && x.axis !== 'ring')
  const [a, b] = one.from === c.id ? [c, other] : [other, c]
  const [ca, cb] = [cross(a), cross(b)]
  if (!ca || !cb) return 'cambia de sentido'
  const [low, high] = AXIS_ENDS[ca.axis as Axis]
  return `va ${towardSide(cb.order > ca.order ? high : low)}`
}
function trafficClue(c: Intersection): Clue[] {
  const parts = c.streets.map((id) => flowAt(c, id)).sort()
  // Si una calle cambia de sentido justo ahí, la pista sería confusa: no se usa.
  if (parts.includes('cambia de sentido')) return []
  const text = parts[0] === parts[1]
    ? `En mi esquina, las dos calles ${parts[0].replace(/^va /, 'van ').replace(/^es /, 'son ').replace('peatonal', 'peatonales')}.`
    : `En mi esquina, una calle ${parts[0]} y la otra ${parts[0].startsWith('va ') && parts[1].startsWith('va ') ? parts[1].replace(/^va /, '') : parts[1]}.`
  return [{ family: 'transito', key: `transito:${parts.join('|')}`, text }]
}

// ── Pista 3: qué lugar se ve desde la esquina ──
const visible = ctx.data.landmarks.filter((l) => l.category !== 'walk' && !isCommercial(ctx, l.id) && placePhoto(l.id, l) && !ctx.data.streets.some((s) => s.id !== RING && l.name.includes(s.name)))
function seenClues(c: Intersection) {
  return visible.filter((l) => landmarkCorners(ctx, l.id).includes(c.id))
    .map((l) => ({ family: 'se-ve', key: `se-ve:${l.id}`, text: `Desde mi esquina se ve ${placeInPhrase(l.name)}.` }))
}

// ── Pista 4: a cuántas cuadras de la Av. España (camino más corto por las cuadras) ──
function ringSteps(c: Intersection): number {
  const seen = new Set([c.id])
  let frontier = [c.id]
  for (let d = 0; frontier.length; d++) {
    if (frontier.some((id) => byId.get(id)!.streets.includes(RING))) return d
    const next: string[] = []
    for (const id of frontier) for (const s of ctx.data.segments) {
      const o = s.from === id ? s.to : s.to === id ? s.from : null
      if (o && !seen.has(o)) { seen.add(o); next.push(o) }
    }
    frontier = next
  }
  return -1
}
const ringClue = (c: Intersection) => {
  const n = ringSteps(c)
  return { family: 'muralla', key: `muralla:${n}`, text: `Estoy a ${n === 1 ? '1 cuadra' : `${n} cuadras`} de la Av. España.` }
}

type Clue = { family: string; key: string; text: string }
const pool = (c: Intersection): Clue[] => [plazaClue(c, 'horizontal'), plazaClue(c, 'vertical'), ...trafficClue(c), ...seenClues(c), ringClue(c)]
const holds = (clue: Clue, c: Intersection) => pool(c).some((x) => x.key === clue.key)
const left = (clues: Clue[]) => CORNERS.filter((c) => clues.every((k) => holds(k, c)))
const leaks = (clues: Clue[], c: Intersection) => c.streets.some((id) => clues.some((k) => k.text.includes(streetById(ctx, id).name)))

// Para cada esquina: un juego de 3 pistas (o 2) que deja UNA sola esquina, sin nombrar sus calles,
// de familias distintas y donde cada pista hace falta (ninguna sobra). De la más vaga a la más precisa.
const solved: { corner: string; clues: Clue[]; steps: number[] }[] = []
const unique = (k: Clue[], c: Intersection) => new Set(k.map((x) => x.family)).size === k.length && left(k).length === 1 && !leaks(k, c)
for (const c of CORNERS) {
  const p = pool(c)
  const pairs = p.flatMap((a, i) => p.slice(i + 1).map((b) => [a, b]))
  const triples = p.flatMap((a, i) => p.slice(i + 1).flatMap((b, j) => p.slice(i + j + 2).map((d) => [a, b, d])))
  // Tres pistas donde ningún par ya alcanza (así las 3 hacen falta, como en Detective).
  const needed = triples.filter((k) => unique(k, c) && ![[k[0], k[1]], [k[0], k[2]], [k[1], k[2]]].some((two) => left(two).length === 1))
  const options = needed.length ? needed : pairs.filter((k) => unique(k, c))
  if (!options.length) continue
  const vague = (k: Clue[]) => Math.max(...k.map((x) => left([x]).length))
  const found = options.sort((a, b) => vague(b) - vague(a))[0]
  found.sort((a, b) => left([b]).length - left([a]).length)
  solved.push({ corner: c.id, clues: found, steps: found.map((_, i) => left(found.slice(0, i + 1)).length) })
}

// 5 ejemplos variados: 3 pistas, familias distintas, y esquinas que no comparten calles.
const examples: typeof solved = []
const streetsOf = (id: string) => byId.get(id)!.streets
for (const s of [...solved].sort((a, b) => b.clues.length - a.clues.length || b.steps[0] - a.steps[0])) {
  if (examples.length === 5) break
  const fam = s.clues.map((k) => k.family).sort().join()
  if (examples.some((e) => e.clues.map((k) => k.family).sort().join() === fam)) continue
  if (examples.some((e) => streetsOf(e.corner).some((x) => streetsOf(s.corner).includes(x)))) continue
  examples.push(s)
}
const prefer = ['plaza (Larco–El Recreo)', 'plaza (Moche–Mansiche)', 'transito', 'se-ve', 'muralla']

// Las 3 pistas de ejemplo del pedido: ¿cuántas esquinas deja cada una, y juntas?
const sample = [
  { key: 'plaza:horizontal:2:bottom', text: 'Estoy a 2 cuadras de la Plaza, hacia el lado de El Recreo.' },
  { key: 'transito:va hacia el lado de Larco|va hacia el lado de Mansiche', text: 'En mi esquina, una calle va hacia Mansiche y la otra hacia Larco.' },
  { key: 'se-ve:iglesia-san-francisco', text: 'Desde mi esquina se ve la Iglesia San Francisco.' },
].map((k) => ({ ...k, family: k.key.split(':')[0] }))
const requested = {
  each: sample.map((k) => ({ text: k.text, left: left([k]).map((c) => cornerName(c.id, ctx.data)) })),
  together: left(sample).map((c) => cornerName(c.id, ctx.data)),
}

const out = {
  requested,
  corners: CORNERS.length,
  solved: solved.length,
  withThree: solved.filter((s) => s.clues.length === 3).length,
  families: prefer.map((f) => ({ family: f, used: solved.filter((s) => s.clues.some((k) => k.family === f)).length })),
  examples: examples.map((e) => ({
    corner: e.corner,
    name: cornerName(e.corner, ctx.data),
    clues: e.clues.map((k) => k.text),
    families: e.clues.map((k) => k.family),
    left: e.steps,
    unique: left(e.clues).length === 1,
    namesItsStreets: leaks(e.clues, byId.get(e.corner)!),
  })),
  unsolved: CORNERS.filter((c) => !solved.some((s) => s.corner === c.id)).map((c) => cornerName(c.id, ctx.data)),
}
writeFileSync(new URL('../referencia/auditoria-donde-estoy.json', import.meta.url), JSON.stringify(out, null, 2))
console.log(`${out.solved} de ${out.corners} esquinas con 2 o 3 pistas sin nombrar sus calles (${out.withThree} con 3 pistas que hacen falta).`)
for (const e of out.examples) console.log(`- ${e.name}: ${e.clues.join(' | ')}  → quedan ${e.left.join(' → ')} (única: ${e.unique})`)
console.log('Pistas del pedido:', JSON.stringify(requested))
console.log('Sin solución con 3 pistas:', out.unsolved.join(', ') || 'ninguna')
