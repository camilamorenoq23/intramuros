import { describe, expect, it } from 'vitest'
import * as data from '../../data/index.ts'
import type { Segment } from '../../data/types.ts'
import { buildCityMap, type Pt } from '../cityMap.ts'
import { toScreen, type MapView } from '../mapView.ts'
import { perspectiveRotation, type PerspectiveId } from '../perspective.ts'
import { answerText } from './answers.ts'
import { detectiveClues, detectiveHolds } from './detective.ts'
import { buildSession, generate, isCorrect, SESSION_MIX } from './engine.ts'
import { makeAttempt, PROGRESS_VERSION } from './progress.ts'
import { createRng } from './random.ts'
import { QUESTION_TYPES, type Difficulty, type Question, type QuestionType, type QuizContext } from './types.ts'

// Pruebas del motor de preguntas (Fase 3).
// La regla de oro: cada pregunta tiene UNA sola respuesta correcta según los datos, y
// las opciones falsas son falsas de verdad. Para no "corregirse a sí mismas", estas
// pruebas comprueban cada pregunta POR OTRO CAMINO que el generador: con posiciones en
// pantalla en vez de números de orden, recorriendo las cuadras una a una, etc.
// (Izquierda/derecha al entrar se comprueba solo con datos: el generador usa la geometría
// de la calle y la prueba usa el lado del óvalo y los números de orden.)

const model = buildCityMap({ ...data, areas: data.mapAreas })
const ctx: QuizContext = { data, model }
const DIFFICULTIES: Difficulty[] = ['facil', 'medio', 'dificil']
const SAMPLES = 40

/** Muchas preguntas de un tipo y dificultad (semillas distintas). */
function many(type: QuestionType, difficulty: Difficulty): Question[] {
  const out: Question[] = []
  for (let seed = 1; seed <= SAMPLES; seed++) {
    const q = generate(ctx, createRng(seed * 7919 + difficulty.length), type, difficulty)
    if (q) out.push(q)
  }
  return out
}

// ── Ayudas independientes del generador ──────────────────────────
const street = (id: string) => data.streets.find((s) => s.id === id)!
const cornersWith = (...ids: string[]) => data.intersections.filter((c) => ids.every((id) => c.streets.includes(id)))
const cornerPt = (id: string) => model.corners.find((c) => c.id === id)!.at
const view = (rotationDeg: number): MapView => ({ rotationDeg, center: { x: 0, y: 0 }, scale: 1, width: 0, height: 0 })
const screen = (perspective: PerspectiveId, p: Pt) => toScreen(view(perspectiveRotation(perspective, model)), p)
/** Posición promedio en pantalla de las esquinas de adentro de una calle. */
function streetScreen(perspective: PerspectiveId, id: string): Pt {
  const pts = cornersWith(id).filter((c) => !c.streets.includes('av-espana')).map((c) => screen(perspective, cornerPt(c.id)))
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
}
/** Cuadras de una calle que van de una esquina a otra (búsqueda por las cuadras, sin listas ordenadas). */
function blocksBetween(streetId: string, from: string, to: string): { seg: Segment; from: string }[] {
  const own = data.segments.filter((s) => s.streetId === streetId)
  const prev = new Map<string, { seg: Segment; from: string }>([[from, { seg: own[0], from }]])
  const queue = [from]
  while (queue.length) {
    const c = queue.shift()!
    for (const seg of own.filter((s) => s.from === c || s.to === c)) {
      const n = seg.from === c ? seg.to : seg.from
      if (!prev.has(n)) {
        prev.set(n, { seg, from: c })
        queue.push(n)
      }
    }
  }
  const path: { seg: Segment; from: string }[] = []
  for (let c = to; c !== from; c = prev.get(c)!.from) path.unshift(prev.get(c)!)
  return path
}
/**
 * Izquierda y derecha SOLO con los datos (sin geometría): tomando la vista clásica como
 * referencia, si entras desde abajo (Perú, Unión…) tu izquierda es la izquierda; desde la
 * izquierda (Av. Moche) tu izquierda es arriba; desde arriba (Av. Larco) es la derecha;
 * desde la derecha (Av. Mansiche) es abajo. "Arriba" e "izquierda" = números de orden menores.
 */
const LEFT_IS_LOWER = { bottom: true, left: true, top: false, right: false } as const
function sideByData(entryId: string, landmarkId: string): 'izquierda' | 'derecha' | null {
  const e = data.entries.find((x) => x.id === entryId)!
  const own = street(e.continuationOf!)
  const orders = data.landmarks.find((l) => l.id === landmarkId)!.streets.map(street).filter((s) => s.axis === own.axis).map((s) => s.order)
  const lower = orders.length > 0 && orders.every((o) => o <= own.order) && orders.some((o) => o < own.order)
  const higher = orders.length > 0 && orders.every((o) => o >= own.order) && orders.some((o) => o > own.order)
  if (lower === higher) return null
  return lower === LEFT_IS_LOWER[e.side] ? 'izquierda' : 'derecha'
}
const drivable = (seg: Segment, from: string) => seg.flow === 'twoway' || (seg.flow === 'oneway' && seg.from === from)

/**
 * Para cada opción, ¿es verdadera? (calculado por otro camino).
 * Para preguntas de mapa y verdadero/falso devuelve la respuesta correcta esperada.
 */
function check(q: Question): void {
  const body = q.body
  const p = q.params
  switch (q.type) {
    case 'escalera': {
      if (body.mode !== 'order') throw new Error('modo')
      const ids = body.items.map((i) => i.id)
      if (p.entry) {
        // Desde una entrada: de izquierda a derecha según el lado del óvalo por el que entras (solo datos).
        const e = data.entries.find((x) => x.id === p.entry)!
        const sign = LEFT_IS_LOWER[e.side] ? 1 : -1
        expect([...ids].sort((a, b) => sign * (street(a).order - street(b).order))).toEqual(body.answer)
      } else {
        // Clásica: horizontales por su altura en la pantalla y verticales de izquierda a derecha (geometría).
        const key = (id: string) => {
          const pt = streetScreen('classic', id)
          return street(id).axis === 'horizontal' ? pt.y : pt.x
        }
        expect([...ids].sort((a, b) => key(a) - key(b))).toEqual(body.answer)
      }
      expect(ids).not.toEqual(body.answer) // vienen desordenadas
      return
    }
    case 'cruces': {
      if (body.mode === 'choice') {
        // Posición a lo largo de la calle: proyección de cada esquina sobre la línea de la calle.
        const s = p.street as string
        const [ca, cc] = [cornersWith(s, p.a as string), cornersWith(s, p.c as string)]
        expect(ca.length).toBe(1)
        expect(cc.length).toBe(1)
        const [A, C] = [cornerPt(ca[0].id), cornerPt(cc[0].id)]
        const t = (pt: Pt) => ((pt.x - A.x) * (C.x - A.x) + (pt.y - A.y) * (C.y - A.y)) / ((C.x - A.x) ** 2 + (C.y - A.y) ** 2)
        const truthy = body.options.filter((o) => cornersWith(s, o.id).some((c) => t(cornerPt(c.id)) > 0.05 && t(cornerPt(c.id)) < 0.95))
        expect(truthy.map((o) => o.id)).toEqual([body.answer])
        return
      }
      if (body.mode !== 'map') throw new Error('modo')
      const middle = p.middle
        ? data.streets.find((x) => x.axis === street(p.a as string).axis && x.order === (street(p.a as string).order + street(p.c as string).order) / 2)!.id
        : (p.b as string)
      const first = p.middle ? (p.street as string) : (p.a as string)
      const hits = cornersWith(first, middle)
      expect(hits.map((c) => c.id)).toEqual([body.answer.id])
      return
    }
    case 'flechas': {
      if (body.mode !== 'choice') throw new Error('modo')
      if (p.segment) {
        const seg = data.segments.find((s) => s.id === p.segment)!
        const truth = (id: string) =>
          id === 'peatonal' ? seg.flow === 'pedestrian' : id === 'doble' ? seg.flow === 'twoway' : seg.flow === 'oneway' && `hacia:${seg.to}` === id
        expect(body.options.filter((o) => truth(o.id)).map((o) => o.id)).toEqual([body.answer])
        return
      }
      if (p.from) {
        const ok = blocksBetween(p.street as string, p.from as string, p.to as string).every((b) => drivable(b.seg, b.from))
        expect(body.answer).toBe(ok ? 'si' : 'no')
        return
      }
      // Doblar: cuadras de la calle que salen de la esquina.
      const c = p.corner as string
      const out = data.segments.filter((s) => s.streetId === p.street && (s.from === c || s.to === c))
      expect(out.length).toBe(2)
      const allowed = out.filter((s) => drivable(s, c)).map((s) => `hacia:${s.from === c ? s.to : s.from}`)
      const expected = allowed.length === 2 ? 'ambos' : allowed.length === 1 ? allowed[0] : 'ninguno'
      expect(body.answer).toBe(expected)
      expect(body.options.map((o) => o.id)).toContain(expected)
      return
    }
    case 'quien-soy': {
      if (body.mode !== 'choice') throw new Error('modo')
      // Se leen las pistas como texto: qué calles nombran y qué categoría dicen.
      const WORDS: Record<string, string> = {
        'una iglesia': 'church', 'un colegio': 'school', 'una plaza': 'square', 'un comercio': 'shop', 'un servicio': 'service',
        'un lugar de cultura': 'culture', 'una oficina de gobierno': 'government', 'un lugar de salud': 'health', 'un lugar de deporte': 'sport',
      }
      const fits = (l: (typeof data.landmarks)[number]) =>
        q.clues!.every((text) => {
          const cat = Object.entries(WORDS).find(([w]) => text === `Soy ${w}.`)
          if (cat) return l.category === cat[1]
          const named = data.streets.filter((s) => new RegExp(`(^|[ ,])${s.name.replace('.', '\\.')}[ .,]`).test(text))
          expect(named.length).toBeGreaterThan(0)
          return named.every((s) => l.streets.includes(s.id))
        })
      expect(data.landmarks.filter(fits).map((l) => l.id)).toEqual([body.answer])
      expect(body.options.filter((o) => fits(data.landmarks.find((l) => l.id === o.id)!)).map((o) => o.id)).toEqual([body.answer])
      return
    }
    case 'verdadero-falso': {
      if (body.mode !== 'truefalse') throw new Error('modo')
      let truth: boolean
      switch (p.fact) {
        case 'cruza':
          truth = cornersWith(p.a as string, p.b as string).length > 0
          break
        case 'entrada':
          truth = data.entries.find((e) => e.id === p.entry)!.continuationOf === p.street
          break
        case 'entre': {
          const [a, b, c] = [street(p.a as string), street(p.b as string), street(p.c as string)]
          truth = a.axis === b.axis && b.order > Math.min(a.order, c.order) && b.order < Math.max(a.order, c.order)
          break
        }
        case 'manzana':
          truth = data.landmarks.find((l) => l.id === p.landmark)!.streets.includes(p.street as string)
          break
        case 'sentido': {
          const seg = data.segments.find((s) => s.id === p.segment)!
          truth = seg.flow === 'oneway' && seg.from === p.from
          break
        }
        case 'entrar-en-auto': {
          // Se recorre la calle entera desde la entrada hasta su otra punta.
          const e = data.entries.find((x) => x.id === p.entry)!
          const own = data.segments.filter((s) => s.streetId === e.continuationOf)
          const ends = [...new Set(own.flatMap((s) => [s.from, s.to]))].filter((c) => own.filter((s) => s.from === c || s.to === c).length === 1)
          const far = ends.find((c) => c !== e.intersectionId)!
          truth = blocksBetween(e.continuationOf!, e.intersectionId, far).every((b) => drivable(b.seg, b.from))
          break
        }
        default:
          throw new Error(`hecho desconocido ${p.fact}`)
      }
      expect(body.answer).toBe(truth)
      return
    }
    case 'detective': {
      if (body.mode !== 'map') throw new Error('modo')
      const facts = detectiveClues(ctx, p.corner as string, q.clues!)
      facts.forEach((f, i) => expect(f, `pista "${q.clues![i]}"`).toBeDefined())
      const inner = data.intersections.filter((c) => !c.streets.includes('av-espana'))
      const left = inner.filter((c) => facts.every((f) => detectiveHolds(ctx, f.fact, c)))
      expect(left.map((c) => c.id)).toEqual([body.answer.id])
      expect(facts.length).toBeGreaterThanOrEqual(3)
      // Cada pista nueva descarta algo (si no, sobraría).
      let before = inner.length
      for (let k = 1; k <= facts.length; k++) {
        const now = inner.filter((c) => facts.slice(0, k).every((f) => detectiveHolds(ctx, f.fact, c))).length
        expect(now).toBeLessThan(before)
        before = now
      }
      return
    }
    case 'brujula': {
      if (body.mode !== 'choice') throw new Error('modo')
      const e = data.entries.find((x) => x.id === p.entry)!
      if (p.side && p.street) {
        // Paralela: la vecina de tu calle (número de orden ±1) hacia ese lado.
        const own = street(e.continuationOf!)
        const lowerSide = LEFT_IS_LOWER[e.side] ? 'izquierda' : 'derecha'
        const order = own.order + (p.side === lowerSide ? -1 : 1)
        expect(body.answer).toBe(data.streets.find((s) => s.axis === own.axis && s.order === order)!.id)
        return
      }
      if (p.side) {
        const truthy = body.options.filter((o) => sideByData(e.id, o.id) === p.side)
        expect(truthy.map((o) => o.id)).toEqual([body.answer])
        // Las otras tres quedan del otro lado (no en duda).
        for (const o of body.options) expect(sideByData(e.id, o.id), o.id).not.toBeNull()
        return
      }
      expect(body.answer).toBe(sideByData(e.id, p.landmark as string))
      return
    }
  }
}

describe('Cada pregunta tiene UNA sola respuesta correcta según los datos', () => {
  for (const type of QUESTION_TYPES) {
    for (const difficulty of DIFFICULTIES) {
      it(`${type} · ${difficulty}`, () => {
        const qs = many(type, difficulty)
        // El generador tiene que poder armar preguntas de este tipo y dificultad.
        expect(qs.length).toBeGreaterThanOrEqual(SAMPLES * 0.9)
        for (const q of qs) {
          expect(q.type).toBe(type)
          expect(q.difficulty).toBe(difficulty)
          check(q)
        }
      })
    }
  }
})

describe('Forma de las preguntas', () => {
  const all = QUESTION_TYPES.flatMap((t) => DIFFICULTIES.flatMap((d) => many(t, d)))

  it('la respuesta correcta se corrige como correcta y las demás opciones como incorrectas', () => {
    for (const q of all) {
      const b = q.body
      if (b.mode === 'choice') {
        expect(new Set(b.options.map((o) => o.id)).size).toBe(b.options.length)
        for (const o of b.options) expect(isCorrect(q, o.id), `${q.id} · ${o.id}`).toBe(o.id === b.answer)
      } else if (b.mode === 'truefalse') {
        expect(isCorrect(q, b.answer)).toBe(true)
        expect(isCorrect(q, !b.answer)).toBe(false)
      } else if (b.mode === 'order') {
        expect(isCorrect(q, b.answer)).toBe(true)
        expect(isCorrect(q, b.items.map((i) => i.id))).toBe(false)
      } else {
        expect(isCorrect(q, b.answer)).toBe(true)
        expect(isCorrect(q, { kind: 'corner', id: 'no-existe' })).toBe(false)
      }
    }
  })

  it('los textos son neutros y completos (sin "undefined" ni referencias personales)', () => {
    for (const q of all) {
      const text = [q.prompt, ...(q.clues ?? []), q.explanation, ...(q.body.mode === 'choice' ? q.body.options.map((o) => o.label) : [])].join(' ')
      expect(text, q.id).not.toMatch(/undefined|NaN|\[object|imagen|Camila/i)
    }
  })

  it('el mismo sorteo da la misma pregunta (id estable)', () => {
    for (const type of QUESTION_TYPES) {
      const a = generate(ctx, createRng(42), type, 'medio')!
      const b = generate(ctx, createRng(42), type, 'medio')!
      expect(a.id).toBe(b.id)
      expect(a).toEqual(b)
    }
  })

  it('lo que se resalta al responder existe en el mapa', () => {
    for (const q of all) {
      for (const t of q.reveal) {
        const found =
          t.kind === 'street' ? data.streets.some((s) => s.id === t.id)
          : t.kind === 'corner' ? data.intersections.some((c) => c.id === t.id)
          : t.kind === 'landmark' ? data.landmarks.some((l) => l.id === t.id)
          : data.entries.some((e) => e.id === t.id)
        expect(found, `${q.id} resalta ${t.kind} ${t.id}`).toBe(true)
      }
    }
  })
})

describe('Rondas de 10 preguntas', () => {
  for (const level of DIFFICULTIES) {
    it(`nivel ${level}: 10 preguntas, los 7 tipos, sin repetir y con la mezcla de dificultades`, () => {
      for (let seed = 1; seed <= 15; seed++) {
        const session = buildSession(ctx, seed, level)
        expect(session.length).toBe(10)
        expect(new Set(session.map((q) => q.type)).size).toBe(QUESTION_TYPES.length)
        expect(new Set(session.map((q) => q.id)).size).toBe(10)
        expect(session.map((q) => q.difficulty)).toEqual(SESSION_MIX[level])
      }
    })
  }
})

describe('Registro de intentos (formato con versión)', () => {
  it('guarda pregunta, respuesta, si fue correcta y de qué trataba', () => {
    const [q] = buildSession(ctx, 7, 'facil')
    const answer = q.body.mode === 'choice' ? q.body.options[0].id : q.body.mode === 'truefalse' ? true : q.body.mode === 'order' ? q.body.items.map((i) => i.id) : q.body.answer
    const attempt = makeAttempt(q, answer, isCorrect(q, answer), { sessionId: 'ronda-1', ms: 4321.4, now: new Date('2026-12-06T15:00:00Z') })
    expect(PROGRESS_VERSION).toBe(1)
    expect(attempt).toMatchObject({ questionId: q.id, type: q.type, difficulty: q.difficulty, sessionId: 'ronda-1', answeredAt: '2026-12-06T15:00:00.000Z', ms: 4321, about: q.about })
    // Se puede guardar y leer como texto (así vive en el navegador).
    expect(JSON.parse(JSON.stringify(attempt))).toEqual(attempt)
  })
})


describe('El mapa no regala la respuesta mientras respondes', () => {
  it('Escalera y Cruces esconden los nombres; Brújula esconde nombres e íconos', () => {
    for (const d of DIFFICULTIES) {
      for (const q of [...many('escalera', d), ...many('cruces', d).filter((x) => x.map)]) expect(q.map?.names, q.id).toBe(false)
      for (const q of many('brujula', d)) expect([q.map?.names, q.map?.places], q.id).toEqual([false, false])
    }
  })
})

describe('Respuestas en palabras', () => {
  it('cada respuesta correcta se puede escribir', () => {
    for (const type of QUESTION_TYPES) {
      for (const q of many(type, 'medio').slice(0, 5)) {
        const text = answerText(ctx, q, q.body.answer)
        expect(text, q.id).not.toBe('—')
        expect(text.length, q.id).toBeGreaterThan(1)
      }
    }
  })
})
