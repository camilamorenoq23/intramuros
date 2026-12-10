import { describe, expect, it } from 'vitest'
import { quizCtx } from './appModel.ts'
import { doorProposals } from '../data/doorProposals.ts'
import { blockSides, placeDoors, tourDoors } from './placeCard.ts'
import { leftIsLower, screenUp } from './perspective.ts'
import { PHOTO_IN_DOUBT, placePhoto } from './placePhotos.ts'
import { blockSide, RING } from './questions/facts.ts'
import { arrivalText, buildTour, famousPlaces, headingRotation, isCommercial, legSeen, planStops, relativeSide, TOUR_GRID, TOUR_SIZE, tourQuestion, type Tour } from './tour.ts'

// Recorrido guiado (Fase 6, Paso A): el paseo, sus frases y sus mini preguntas.

const CASES: string[][] = [
  [],
  ['catedral-de-trujillo', 'mercado-central'],
  ['plazuela-el-recreo'],
  ['casa-de-la-emancipacion', 'iglesia-san-agustin'],
  ...TOUR_GRID.map((id) => [id]),
  ['iglesia-santo-domingo', 'casa-urquiaga', 'teatro-municipal'],
]
const tours: Tour[] = CASES.map((known) => buildTour(quizCtx, known))

/** El lado del óvalo hacia el que caminas, desde "hacia el lado de X". */
const TOWARD: Record<string, 'top' | 'bottom' | 'left' | 'right'> = {
  'hacia el lado de Larco': 'top', 'hacia el lado de El Recreo': 'bottom', 'hacia el lado de Atahualpa': 'left', 'hacia el lado de Mansiche': 'right',
}
const OPPOSITE = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' } as const

describe('Recorrido guiado: las paradas', () => {
  it('"¿Qué lugares conoces?" muestra 12 lugares, todos con foto confirmada', () => {
    expect(TOUR_GRID).toHaveLength(12)
    for (const id of TOUR_GRID) {
      expect(placePhoto(id, quizCtx.data.landmarks.find((l) => l.id === id)), id).toBeDefined()
      expect(PHOTO_IN_DOUBT.has(id), id).toBe(false)
    }
  })

  it('de 5 a 7 paradas: sale de tu lugar más lejano a la Plaza (o de la Plaza) y TERMINA SIEMPRE en la Plaza de Armas', () => {
    CASES.forEach((known, i) => {
      const stops = tours[i].stops
      expect(stops.length, known.join()).toBeGreaterThanOrEqual(TOUR_SIZE.min)
      expect(stops.length, known.join()).toBeLessThanOrEqual(TOUR_SIZE.max)
      expect(stops.at(-1), known.join()).toBe('plaza-de-armas')
      // Sin repetir paradas (salvo la Plaza, si el paseo sale y vuelve a ella).
      const inner = stops[0] === 'plaza-de-armas' ? stops.slice(0, -1) : stops
      expect(new Set(inner).size, known.join()).toBe(inner.length)
      if (!known.length) expect(stops[0]).toBe('plaza-de-armas')
      else expect(known).toContain(stops[0])
      // Pasa por todos los lugares que conoces.
      for (const id of known) expect(stops, known.join()).toContain(id)
    })
  })

  it('el punto de partida es el lugar conocido más lejano a la Plaza de Armas', () => {
    expect(planStops(quizCtx, ['catedral-de-trujillo', 'mercado-central'])[0]).toBe('mercado-central')
    expect(planStops(quizCtx, ['casa-de-la-emancipacion', 'iglesia-san-agustin'])[0]).toBe('iglesia-san-agustin')
  })

  it('las paradas nuevas son lugares conocidos (con foto), y no todos los paseos repiten las mismas', () => {
    const famous = famousPlaces(quizCtx)
    const count = new Map<string, number>()
    CASES.forEach((known, i) => {
      for (const id of tours[i].stops) {
        if (known.includes(id) || id === 'plaza-de-armas') continue
        expect(famous, id).toContain(id)
        expect(placePhoto(id, quizCtx.data.landmarks.find((l) => l.id === id)), id).toBeDefined()
      }
      for (const id of new Set(tours[i].stops)) if (id !== 'plaza-de-armas') count.set(id, (count.get(id) ?? 0) + 1)
    })
    // Ninguna parada (fuera de la Plaza) sale en más de las tres cuartas partes de los paseos.
    for (const [id, n] of count) expect(n, id).toBeLessThanOrEqual(Math.floor(CASES.length * 0.75))
    // Los mismos lugares dan el mismo paseo; otra semilla ("Hacer otro paseo") puede dar otro.
    expect(planStops(quizCtx, ['plazuela-el-recreo'])).toEqual(planStops(quizCtx, ['plazuela-el-recreo']))
    const others = [1, 2, 3, 4, 5].map((seed) => planStops(quizCtx, [], seed).join())
    expect(new Set(others).size).toBeGreaterThan(1)
  })
})

describe('Recorrido guiado: los tramos', () => {
  it('cada tramo va de una parada a la siguiente, con al menos media cuadra', () => {
    for (const t of tours) {
      expect(t.legs).toHaveLength(t.stops.length - 1)
      t.legs.forEach((leg, i) => {
        expect(leg.from).toBe(t.stops[i])
        expect(leg.to).toBe(t.stops[i + 1])
        expect(leg.blocks, `${leg.from}→${leg.to}`).toBeGreaterThanOrEqual(0.5)
        // Un tramo empieza donde terminó el anterior.
        if (i > 0) {
          const prevEnd = t.legs[i - 1].runs.at(-1)!.path.at(-1)!
          const start = leg.runs[0].path[0]
          expect(Math.hypot(prevEnd.x - start.x, prevEnd.y - start.y), `${leg.from}→${leg.to}`).toBeLessThan(160)
        }
      })
    }
  })

  it('puertas principales: los lugares del recorrido, las iglesias y las casonas tienen una (confirmada, de OSM o propuesta)', () => {
    const targets = quizCtx.data.landmarks.filter((l) => TOUR_GRID.includes(l.id) || l.category === 'church' || l.category === 'casona')
    for (const l of targets) {
      if (l.category === 'square' || l.category === 'walk') continue
      expect(tourDoors(quizCtx, l.id).length, l.id).toBeGreaterThan(0)
    }
    for (const [id, p] of Object.entries(doorProposals)) {
      // Una propuesta solo donde no se sabe la puerta, y siempre en un lado de su manzana, con su porqué y sus fuentes.
      expect(placeDoors(quizCtx, id), id).toEqual([])
      expect(blockSides(quizCtx, id).map((s) => s.streetId), id).toContain(p.street)
      expect(p.why.length, id).toBeGreaterThan(10)
      for (const url of p.sources) expect(url, id).toMatch(/^https:\/\//)
    }
    // Los casos raros del Paso A (la Catedral llegaba por Gamarra, su parte trasera, y La Merced por
    // Bolívar): desde el cierre de la Fase 6 son puertas confirmadas, y la ficha también las muestra.
    expect(tourDoors(quizCtx, 'catedral-de-trujillo')[0].side.streetId).toBe('orbegoso')
    expect(tourDoors(quizCtx, 'iglesia-la-merced')[0].side.streetId).toBe('pizarro')
    expect(placeDoors(quizCtx, 'catedral-de-trujillo')[0].side.streetId).toBe('orbegoso')
    // El Carmen: dos entradas principales.
    expect(placeDoors(quizCtx, 'iglesia-el-carmen').map((d) => d.side.streetId).sort()).toEqual(['bolivar', 'colon'])
  })

  it('el paseo llega por la puerta (si el lugar tiene varias, por una de ellas)', () => {
    for (const t of tours) for (const leg of t.legs) {
      const doors = tourDoors(quizCtx, leg.to)
      if (doors.length) expect(leg.arrival.door, `${leg.from}→${leg.to}`).not.toBe(null)
      if (leg.arrival.door) expect(doors.map((d) => d.side.streetId)).toContain(leg.arrival.door.side.streetId)
    }
  })

  it('el mapa gira para que siempre avances hacia arriba (como un GPS)', () => {
    for (const t of tours) for (const leg of t.legs) for (const run of leg.runs) {
      const up = screenUp(run.rotation)
      expect(up.x * run.heading.x + up.y * run.heading.y).toBeGreaterThan(0.999)
    }
    expect(Math.round(headingRotation({ x: 0, y: -1 }))).toBe(0) // caminar al norte = norte arriba
  })

  it('izquierda y derecha coinciden con la regla del orden de las calles (prueba independiente)', () => {
    // Al caminar hacia Larco, el lado de Atahualpa (calles de número menor) queda a la izquierda, etc.
    let checked = 0
    for (const t of tours) for (const leg of t.legs) leg.runs.forEach((run, i) => {
      const toward = TOWARD[run.toward]
      if (!toward || run.streetId === RING) return
      const expected = (id: string) => {
        const side = blockSide(quizCtx, id, run.streetId)
        if (!side) return null
        return (side === 'lower') === leftIsLower(OPPOSITE[toward]) ? 'left' : 'right'
      }
      for (const m of run.mentions) {
        const e = expected(m.id)
        if (!e || m.side === 'ahead') continue
        expect(m.side, `${leg.from}→${leg.to}: ${m.id} por ${run.streetId} ${run.toward}`).toBe(e)
        checked++
      }
      if (i === leg.runs.length - 1 && quizCtx.data.landmarks.find((l) => l.id === leg.to)?.category !== 'walk') {
        const e = expected(leg.to)
        if (e && leg.arrival.side !== 'ahead') {
          expect(leg.arrival.side, `llegada a ${leg.to} por ${run.streetId}`).toBe(e)
          checked++
        }
      }
    })
    expect(checked).toBeGreaterThan(30)
  })

  it('"frente a ti": lo que queda delante, al final de la calle por la que caminas, no va a un lado', () => {
    const at = (id: string) => quizCtx.model.corners.find((c) => c.id === id)!.at
    const recreo = quizCtx.model.landmarks.find((l) => l.id === 'plazuela-el-recreo')!.at
    const dir = (a: string, b: string) => {
      const [p, q] = [at(a), at(b)]
      const len = Math.hypot(q.x - p.x, q.y - p.y)
      return { x: (q.x - p.x) / len, y: (q.y - p.y) / len }
    }
    // Por Pizarro hacia el lado de El Recreo: la plazuela está al final de la calle.
    expect(relativeSide(at('estete-pizarro'), dir('colon-pizarro', 'estete-pizarro'), recreo)).toBe('ahead')
    // Por Estete hacia Pizarro, en cambio, la plazuela queda a un lado.
    expect(relativeSide(at('estete-pizarro'), dir('estete-independencia', 'estete-pizarro'), recreo)).not.toBe('ahead')
    expect(arrivalText(quizCtx, { to: 'plazuela-el-recreo', arrival: { side: 'ahead', door: null } })).toBe('Llegaste a la Plazuela El Recreo: la tienes frente a ti.')
    // En los paseos: lo que queda casi derecho delante siempre se dice "frente a ti".
    for (const t of tours) for (const leg of t.legs) {
      const last = leg.runs.at(-1)!
      if (leg.arrival.door || quizCtx.data.landmarks.find((l) => l.id === leg.to)?.category === 'walk') continue
      const end = last.path.at(-1)!
      const p = quizCtx.model.landmarks.find((l) => l.id === leg.to)!.at
      const v = { x: p.x - end.x, y: p.y - end.y }
      const f = v.x * last.heading.x + v.y * last.heading.y
      const deg = (Math.atan2(Math.abs(last.heading.x * v.y - last.heading.y * v.x), f) * 180) / Math.PI
      if (f > 0 && deg < 30) expect(leg.arrival.side, `${leg.from}→${leg.to}`).toBe('ahead')
    }
  })

  it('cada lugar se nombra una sola vez por paseo, y las paradas no se nombran al pasar', () => {
    for (const t of tours) {
      const named = t.legs.flatMap((l) => l.runs.flatMap((r) => r.mentions.map((m) => m.id)))
      expect(new Set(named).size).toBe(named.length)
      for (const id of named) expect(t.stops).not.toContain(id)
    }
  })

  it('los comercios (Metro, Cineplanet, bancos…) se nombran solo si en esa cuadra no hay otro lugar', () => {
    const key = (s: { streetId: string; corners: string[] }) => `${s.streetId}|${[...s.corners].sort().join('|')}`
    const others = new Map<string, string[]>()
    for (const l of quizCtx.data.landmarks) {
      if (isCommercial(quizCtx, l.id)) continue
      for (const s of blockSides(quizCtx, l.id)) others.set(key(s), [...(others.get(key(s)) ?? []), l.id])
    }
    expect(isCommercial(quizCtx, 'metro-pizarro') && isCommercial(quizCtx, 'cineplanet') && isCommercial(quizCtx, 'bcp')).toBe(true)
    expect(isCommercial(quizCtx, 'iglesia-la-merced')).toBe(false)
    for (const t of tours) for (const leg of t.legs) for (const run of leg.runs) for (const m of run.mentions) {
      if (isCommercial(quizCtx, m.id)) expect(others.get(m.block) ?? [], `${m.id} en ${m.block}`).toEqual([])
    }
  })

  it('las frases: sin arriba/abajo, con "al" y "del", y con izquierda/derecha solo desde donde caminas', () => {
    for (const t of tours) for (const leg of t.legs) for (const s of leg.sentences) {
      expect(s).not.toMatch(/\b(arriba|abajo)\b/i)
      expect(s).not.toMatch(/\b(a|de) el\b/)
      expect(s).not.toMatch(/undefined|NaN|\[object/)
      for (const m of s.matchAll(/(izquierda|derecha)/g)) expect(s.slice(0, m.index), s).toMatch(/(a tu|a la)\s*$/)
      for (const m of s.matchAll(/frente a ti/g)) expect(s.slice(0, m.index), s).toMatch(/(final de la cuadra, |: la tienes )$/)
    }
  })
})

describe('Recorrido guiado: un tramo por pantalla', () => {
  it('cada calle es un paso con una frase corta (2 o 3 líneas en el globo) y el dato de los autos aparte', () => {
    for (const t of tours) for (const leg of t.legs) leg.runs.forEach((run, i) => {
      expect(run.lead, run.text).toMatch(i === 0 ? /^Por / : /^(Dobla a la (izquierda|derecha) por|Sigue de frente por|Deja la Av\. España y entra por) /)
      expect(run.lead.length, run.lead).toBeLessThanOrEqual(45)
      expect(run.detail.length, run.detail).toBeLessThanOrEqual(50)
      expect(run.seen.length, run.seen).toBeLessThanOrEqual(90)
      expect(run.text).toContain(run.lead)
      if (run.traffic) {
        expect(run.traffic, run.traffic).toMatch(/^(En auto: |Calle peatonal)/)
        expect(run.traffic.length).toBeLessThanOrEqual(65)
      }
    })
  })

  it('un ejemplo: de la Casa de la Emancipación a San Francisco se dobla una vez', () => {
    const t = tours[CASES.findIndex((k) => k.join() === 'plazuela-el-recreo')]
    const leg = t.legs.find((l) => l.from === 'casa-de-la-emancipacion' && l.to === 'iglesia-san-francisco')
    if (!leg) return
    expect(leg.runs.map((r) => r.lead)).toEqual(['Por Pizarro', 'Dobla a la derecha por Gamarra'])
    expect(leg.arrivalText).toBe('Llegaste a la Iglesia San Francisco: su puerta queda a tu derecha.')
  })
})

describe('Recorrido guiado: mini preguntas y progreso', () => {
  it('una mini pregunta cada 2 tramos (no al final), sobre un lugar visto o una calle caminada', () => {
    for (const t of tours.slice(0, 4)) {
      expect(t.questionAfter.every((n) => n % 2 === 0 && n < t.legs.length)).toBe(true)
      for (const n of t.questionAfter) {
        const q = tourQuestion(quizCtx, t, n, 7)
        expect(q, `${t.stops[0]} tras ${n}`).not.toBe(null)
        expect(q!.difficulty).toBe('facil')
        const legs = t.legs.slice(0, n)
        const walked = new Set(legs.flatMap((l) => l.runs.map((r) => r.streetId)))
        const seen = new Set([t.stops[0], ...legs.map((l) => l.to), ...legs.flatMap((l) => l.runs.flatMap((r) => r.mentions.map((m) => m.id)))])
        expect(q!.about.landmarks.some((id) => seen.has(id)) || q!.about.streets.some((s) => walked.has(s)), q!.id).toBe(true)
      }
    }
  })

  it('al terminar, las calles caminadas y los lugares vistos quedan listados', () => {
    for (const t of tours) {
      for (const leg of t.legs) for (const run of leg.runs) expect(t.streets).toContain(run.streetId)
      for (const id of t.stops) expect(t.places).toContain(id)
    }
  })

  it('lo que se guarda al llegar a cada parada suma todo lo visto en el paseo', () => {
    for (const t of tours) {
      const seen = t.legs.map(legSeen)
      expect(new Set(seen.flatMap((s) => s.streets))).toEqual(new Set(t.streets))
      expect(new Set(seen.flatMap((s) => s.places))).toEqual(new Set(t.places))
      for (const id of seen.flatMap((s) => s.places)) expect(quizCtx.data.landmarks.some((l) => l.id === id), id).toBe(true)
    }
  })
})
