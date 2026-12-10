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
import { ringCornerSide } from '../src/logic/accesses.ts'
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
    ? `Mi calle que va del lado de ${axis === 'horizontal' ? 'Atahualpa al de Mansiche' : 'Larco al de El Recreo'} pasa junto a la Plaza de Armas.`
    : `Desde la Plaza de Armas, estoy ${n === 1 ? '1 cuadra' : `${n} cuadras`} ${towardSide(side)}.`
  return { family: axis === 'horizontal' ? 'plaza (Larco–El Recreo)' : 'plaza (Atahualpa–Mansiche)', key: `plaza:${axis}:${n}:${n ? side : ''}`, text }
}

// ── Pista 2: hacia dónde van los autos en cada una de sus dos calles (en esa esquina) ──
// Cada calle se mira cuadra por cuadra (la de cada lado de la esquina). Si sigue igual de los dos
// lados, se dice en corto ("va hacia el lado de Mansiche", "es de doble sentido"). Si CAMBIA de sentido
// justo en la esquina, se describe cada cuadra: "la cuadra del lado de Larco es de doble sentido y la
// del lado de El Recreo va hacia El Recreo" (Fase 7, Paso B: ejemplos pedidos con cambio de sentido).
type Half = { side: string; kind: 'twoway' | 'pedestrian' | 'away' | 'toward' }
function halves(c: Intersection, streetId: string): Half[] {
  const cross = (k: Intersection) => k.streets.map((id) => streetById(ctx, id)).find((x) => x.id !== streetId && x.axis !== 'ring')
  const here = cross(c)
  return ctx.data.segments.filter((x) => x.streetId === streetId && (x.from === c.id || x.to === c.id)).map((x) => {
    const other = byId.get(x.from === c.id ? x.to : x.from)!
    const o = cross(other)
    const axis = (here ?? o)!.axis as Axis
    const [low, high] = AXIS_ENDS[axis]
    // El lado hacia el que queda esa cuadra (si la otra punta es la Av. España, el lado de esa esquina).
    const side = here && o ? (o.order > here.order ? high : low) : (ringCornerSide(other.id) ?? low)
    const kind = x.flow === 'twoway' ? 'twoway' : x.flow === 'pedestrian' ? 'pedestrian' : x.from === c.id ? 'away' : 'toward'
    return { side, kind } as Half
  }).sort((a, b) => a.side.localeCompare(b.side))
}
function flowAt(c: Intersection, streetId: string): { short: string | null; long: string; key: string } {
  const h = halves(c, streetId)
  const kinds = h.map((x) => x.kind)
  const key = h.map((x) => `${x.side}:${x.kind}`).join(',')
  if (kinds.every((k) => k === 'twoway')) return { short: 'es de doble sentido', long: 'es de doble sentido', key: 'twoway' }
  if (kinds.every((k) => k === 'pedestrian')) return { short: 'es peatonal', long: 'es peatonal', key: 'pedestrian' }
  // Sigue de frente: llega por un lado y sale por el otro (o la calle termina ahí).
  const away = h.find((x) => x.kind === 'away')
  // La calle termina en la esquina (Zepita en Bolognesi): los autos llegan y tienen que doblar.
  if (h.length === 1 && kinds[0] === 'toward') return { short: 'termina ahí', long: 'termina ahí', key: `fin:${h[0].side}` }
  const straight = h.length === 1 || (kinds.includes('away') && kinds.includes('toward'))
  if (straight && away) return { short: `va ${towardSide(away.side as never)}`, long: `va ${towardSide(away.side as never)}`, key: `va:${away.side}` }
  const name = (side: string) => SIDE_NAME[side as keyof typeof SIDE_NAME]
  const part = (x: Half, first: boolean) => {
    const what = first ? `la cuadra del lado de ${name(x.side)}` : `la del lado de ${name(x.side)}`
    if (x.kind === 'twoway') return `${what} es de doble sentido`
    if (x.kind === 'pedestrian') return `${what} es peatonal`
    return x.kind === 'away' ? `${what} va hacia ${name(x.side)}` : `${what} llega a mi esquina`
  }
  let long: string
  if (kinds.every((k) => k === 'toward')) long = 'cambia de sentido: sus dos cuadras llegan a mi esquina'
  else if (kinds.every((k) => k === 'away')) long = 'cambia de sentido: sus dos cuadras salen de mi esquina'
  else long = `cambia de sentido: ${part(h[0], true)} y ${part(h[1], false)}`
  return { short: null, long, key: `cambio:${key}` }
}
function trafficClue(c: Intersection): Clue[] {
  const parts = c.streets.map((id) => flowAt(c, id)).sort((a, b) => (a.short === null ? 1 : 0) - (b.short === null ? 1 : 0) || a.key.localeCompare(b.key))
  const [a, b] = parts
  const key = `transito:${parts.map((x) => x.key).sort().join('|')}`
  let text: string
  if (a.short && b.short) {
    text = a.short === b.short
      ? `En mi esquina, las dos calles ${a.short.replace(/^va /, 'van ').replace(/^es /, 'son ').replace('peatonal', 'peatonales')}.`
      : `En mi esquina, una calle ${a.short} y la otra ${a.short.startsWith('va ') && b.short.startsWith('va ') ? b.short.replace(/^va /, '') : b.short}.`
  } else if (a.short) text = `En mi esquina, una calle ${a.short}; la otra ${b.long}.`
  else text = `En mi esquina, una calle ${a.long}; la otra ${b.long}.`
  return [{ family: 'transito', key, text, change: !(a.short && b.short) }]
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

type Clue = { family: string; key: string; text: string; change?: boolean }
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
const prefer = ['plaza (Larco–El Recreo)', 'plaza (Atahualpa–Mansiche)', 'transito', 'se-ve', 'muralla']

// Las 3 pistas de ejemplo del pedido: ¿cuántas esquinas deja cada una, y juntas?
const sample = [
  { key: 'plaza:horizontal:2:bottom', text: 'Estoy a 2 cuadras de la Plaza, hacia el lado de El Recreo.' },
  { key: 'transito:va:right|va:top', text: 'En mi esquina, una calle va hacia Mansiche y la otra hacia Larco.' },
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
// ── Fase 7, Paso B: 10 ejemplos más, por nivel (sección 4 de la auditoría) ──
// Fácil: Plaza + lo que se ve (íconos a la vista). Medio: se suma el tránsito. Difícil: las 4
// familias, sin íconos. Incluye las esquinas donde una calle cambia de sentido o termina.
const LEVELS = {
  'fácil': ['plaza (Larco–El Recreo)', 'plaza (Atahualpa–Mansiche)', 'se-ve'],
  'medio': ['plaza (Larco–El Recreo)', 'plaza (Atahualpa–Mansiche)', 'se-ve', 'transito'],
  'difícil': ['plaza (Larco–El Recreo)', 'plaza (Atahualpa–Mansiche)', 'se-ve', 'transito', 'muralla'],
} as const
type Level = keyof typeof LEVELS
function solveAt(c: Intersection, level: Level, must?: (k: Clue) => boolean): Clue[] | null {
  const p = pool(c).filter((k) => (LEVELS[level] as readonly string[]).includes(k.family))
  const pairs = p.flatMap((a, i) => p.slice(i + 1).map((b) => [a, b]))
  const triples = p.flatMap((a, i) => p.slice(i + 1).flatMap((b, j) => p.slice(i + j + 2).map((d) => [a, b, d])))
  const ok = (k: Clue[]) => unique(k, c) && (!must || k.some(must))
  const needed = triples.filter((k) => ok(k) && ![[k[0], k[1]], [k[0], k[2]], [k[1], k[2]]].some((two) => left(two).length === 1))
  const options = needed.length ? needed : pairs.filter(ok)
  if (!options.length) return null
  // En difícil se prefiere que use la Av. España o el tránsito; en medio, el tránsito.
  const score = (k: Clue[]) => (level !== 'fácil' && k.some((x) => x.family === 'transito') ? 2 : 0) + (level === 'difícil' && k.some((x) => x.family === 'muralla') ? 1 : 0)
  const best = options.sort((a, b) => score(b) - score(a) || Math.max(...b.map((x) => left([x]).length)) - Math.max(...a.map((x) => left([x]).length)))[0]
  return [...best].sort((a, b) => left([b]).length - left([a]).length)
}
const FIRST_FIVE = ['Bolívar × A. Ugarte', 'Ayacucho × Bolognesi', 'Zepita × Orbegoso', 'Pizarro × Colón', 'Independencia × D. de Almagro']
const special = (c: Intersection) => (trafficClue(c)[0]?.change ? 'cambia' : /termina/.test(trafficClue(c)[0]?.text ?? '') ? 'termina' : null)
const chosen: { c: Intersection; level: Level; clues: Clue[] }[] = []
const taken = (c: Intersection) => FIRST_FIVE.includes(cornerName(c.id, ctx.data)) || chosen.some((x) => x.c.id === c.id)
// 1) Las esquinas donde una calle cambia de sentido o termina (con la pista de tránsito puesta).
const plan: Level[] = ['medio', 'difícil', 'medio', 'difícil']
// Su pista de tránsito es tan particular que sola ya alcanza: va AL FINAL, después de dos pistas
// que achican (de familias distintas, permitidas en ese nivel).
for (const c of CORNERS.filter((k) => special(k))) {
  const traffic = trafficClue(c)[0]
  const tryLevel = (level: Level) => {
    const others = pool(c).filter((k) => k.family !== 'transito' && (LEVELS[level] as readonly string[]).includes(k.family))
    const pairs = others.flatMap((a, i) => others.slice(i + 1).map((b) => [a, b])).filter((k) => k[0].family !== k[1].family && left(k).length > 1)
    return pairs.sort((a, b) => left(a).length - left(b).length)[0]
  }
  let level = plan[chosen.length % plan.length]
  let pair = tryLevel(level)
  if (!pair) [level, pair] = ['difícil', tryLevel('difícil')]
  if (!pair) continue
  const clues = [...pair].sort((a, b) => left([b]).length - left([a]).length).concat(traffic)
  chosen.push({ c, level, clues })
}
// 2) El resto, repartido: fácil, medio y difícil, sin repetir calles si se puede.
const want: Level[] = ['fácil', 'fácil', 'fácil', 'medio', 'difícil', 'medio']
for (const level of want) {
  const shares = (c: Intersection) => chosen.filter((x) => x.c.streets.some((s) => c.streets.includes(s))).length
  const cands = CORNERS.filter((c) => !taken(c)).map((c) => ({ c, clues: solveAt(c, level) })).filter((x) => x.clues && x.clues.length === 3)
  const pick = cands.sort((a, b) => shares(a.c) - shares(b.c) || (level === 'fácil' ? 0 : Number(!!b.clues!.find((k) => k.family === 'transito')) - Number(!!a.clues!.find((k) => k.family === 'transito'))))[0]
  if (pick) chosen.push({ c: pick.c, level, clues: pick.clues! })
}
const more = chosen.slice(0, 10).map((x) => ({
  name: cornerName(x.c.id, ctx.data),
  level: x.level,
  special: special(x.c),
  clues: x.clues.map((k) => ({ text: k.text, family: k.family, left: left([k]).length })),
  steps: x.clues.map((_, i) => left(x.clues.slice(0, i + 1)).length),
  unique: left(x.clues).length === 1,
  answer: left(x.clues).map((k) => cornerName(k.id, ctx.data)),
  namesItsStreets: leaks(x.clues, x.c),
}))
writeFileSync(new URL('../referencia/donde-estoy-10-ejemplos.json', import.meta.url), JSON.stringify(more, null, 2))
console.log('\n10 ejemplos más:')
for (const e of more) console.log(`- [${e.level}${e.special ? ', ' + e.special : ''}] ${e.name}: ${e.clues.map((k) => `${k.text} (${k.left})`).join(' | ')} → ${e.steps.join(' → ')} · única: ${e.unique} (${e.answer.join()}) · nombra sus calles: ${e.namesItsStreets}`)
