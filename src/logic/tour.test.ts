import { describe, expect, it } from 'vitest'
import { quizCtx } from './appModel.ts'
import { blockSides, placeDoors } from './placeCard.ts'
import { leftIsLower, screenUp } from './perspective.ts'
import { PHOTO_IN_DOUBT, placePhoto } from './placePhotos.ts'
import { blockSide, RING } from './questions/facts.ts'
import { buildTour, headingRotation, isCommercial, planStops, TOUR_GRID, TOUR_SIZE, tourQuestion, type Tour } from './tour.ts'

// Recorrido guiado (Fase 6, Paso A): el paseo, sus frases y sus mini preguntas.

const CASES: string[][] = [
  [],
  ['catedral-de-trujillo', 'mercado-central'],
  ['plazuela-el-recreo'],
  ...TOUR_GRID.map((id) => [id]),
  ['iglesia-santo-domingo', 'casa-urquiaga', 'teatro-municipal'],
]
const tours: Tour[] = CASES.map((known) => buildTour(quizCtx, known))

/** El lado del óvalo hacia el que caminas, desde "hacia el lado de X". */
const TOWARD: Record<string, 'top' | 'bottom' | 'left' | 'right'> = {
  'hacia el lado de Larco': 'top', 'hacia el lado de El Recreo': 'bottom', 'hacia el lado de Moche': 'left', 'hacia el lado de Mansiche': 'right',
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

  it('de 5 a 7 paradas; sin conocer nada empieza en la Plaza de Armas; si conoces, empieza en uno de tus lugares', () => {
    CASES.forEach((known, i) => {
      const stops = tours[i].stops
      expect(stops.length, known.join()).toBeGreaterThanOrEqual(TOUR_SIZE.min)
      expect(stops.length, known.join()).toBeLessThanOrEqual(TOUR_SIZE.max)
      expect(new Set(stops).size, known.join()).toBe(stops.length)
      if (!known.length) expect(stops[0]).toBe('plaza-de-armas')
      else expect(known).toContain(stops[0])
      for (const id of known) expect(stops, known.join()).toContain(id)
    })
  })

  it('el punto de partida es el lugar conocido más lejano a la Plaza de Armas', () => {
    expect(planStops(quizCtx, ['catedral-de-trujillo', 'mercado-central'])[0]).toBe('mercado-central')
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

  it('si el lugar tiene varias puertas, llega a una de ellas', () => {
    for (const t of tours) for (const leg of t.legs) {
      const doors = placeDoors(quizCtx, leg.to)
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
    // Al caminar hacia Larco, el lado de Moche (calles de número menor) queda a la izquierda, etc.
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
        if (!e) continue
        expect(m.side, `${leg.from}→${leg.to}: ${m.id} por ${run.streetId} ${run.toward}`).toBe(e)
        checked++
      }
      if (i === leg.runs.length - 1 && quizCtx.data.landmarks.find((l) => l.id === leg.to)?.category !== 'walk') {
        const e = expected(leg.to)
        if (e) {
          expect(leg.arrival.side, `llegada a ${leg.to} por ${run.streetId}`).toBe(e)
          checked++
        }
      }
    })
    expect(checked).toBeGreaterThan(30)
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
    }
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
})
