import { describe, expect, it } from 'vitest'
import * as data from '../../data/index.ts'
import type { Segment } from '../../data/types.ts'
import { buildCityMap, type Pt } from '../cityMap.ts'
import { pointInPolygon } from '../blocks.ts'
import { pickStreet } from '../hitTest.ts'
import { fitView, toScreen } from '../mapView.ts'
import { answerText } from './answers.ts'
import { detectiveClues, detectiveHolds } from './detective.ts'
import { buildSession, generate, isCorrect, questionPoints, SESSION_MIX, type SessionLevel } from './engine.ts'
import { makeAttempt, PROGRESS_VERSION } from './progress.ts'
import { createRng } from './random.ts'
import { canEnterByCar, portalType } from '../portalType.ts'
import { QUESTION_TYPES, TYPE_EXAMPLES, type Difficulty, type Question, type QuestionType, type QuizContext } from './types.ts'
import { WHAT } from './whoAmI.ts'
import { photos } from '../../data/photos.ts'
import { PHOTO_IN_DOUBT } from '../placePhotos.ts'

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
/** Posición promedio (en metros) de las esquinas de adentro de una calle. */
function streetMid(id: string): Pt {
  const pts = cornersWith(id).filter((c) => !c.streets.includes('av-espana')).map((c) => cornerPt(c.id))
  return { x: pts.reduce((s, p) => s + p.x, 0) / pts.length, y: pts.reduce((s, p) => s + p.y, 0) / pts.length }
}
/**
 * Hacia dónde crece cada eje, medido en el mapa real (sin números de orden): las
 * verticales se suceden de la esquina de la Av. Túpac Yupanqui (lado de Atahualpa) a la de la Av. Mansiche; las
 * horizontales, de la esquina de la Av. Larco a la Plazuela El Recreo.
 */
const entryCorner = (id: string) => cornerPt(data.entries.find((e) => e.id === id)!.intersectionId)
const AXIS_LINE = {
  vertical: [entryCorner('av-tupac-yupanqui'), entryCorner('av-mansiche')],
  horizontal: [entryCorner('av-larco'), model.landmarks.find((l) => l.id === 'plazuela-el-recreo')!.at],
}
const along = (axis: 'horizontal' | 'vertical', p: Pt) => {
  const [a, b] = AXIS_LINE[axis]
  return (p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)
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
 * Izquierda y derecha SOLO con los datos (sin geometría): si entras por el lado de El
 * Recreo (Perú, Unión…) o por el de Atahualpa, los números de orden menores te quedan a la
 * izquierda; por el de Larco o el de Mansiche, a la derecha.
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
        // Del lado de Larco al de El Recreo, o del de Atahualpa al de Mansiche: con posiciones reales.
        const axis = p.axis as 'horizontal' | 'vertical'
        expect([...ids].sort((a, b) => along(axis, streetMid(a)) - along(axis, streetMid(b)))).toEqual(body.answer)
        expect(q.prompt).toMatch(axis === 'vertical' ? /lado de Atahualpa.*Av\. Mansiche/ : /Av\. Larco.*El Recreo/)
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
      const WORDS = Object.fromEntries(Object.entries(WHAT).map(([category, words]) => [words, category]))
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
        case 'portal-auto': {
          // ¿Se puede avanzar en auto por la primera cuadra, desde la Av. España hacia adentro?
          const e = data.entries.find((x) => x.id === p.entry)!
          const first = data.segments.find((s) => s.streetId === e.continuationOf && (s.from === e.intersectionId || s.to === e.intersectionId))!
          truth = drivable(first, e.intersectionId)
          break
        }
        case 'espana-sentido': {
          const twoway = data.segments.filter((s) => s.streetId === 'av-espana').every((s) => s.flow === 'twoway')
          truth = (p.claim === 'doble') === twoway
          break
        }
        case 'paseo': {
          // Los extremos del tramo peatonal visible de Pizarro (del recorrido del paseo en el modelo).
          const path = model.landmarks.find((l) => l.id === 'paseo-peatonal-pizarro')!.path!
          const at = (pt: Pt) => model.corners.find((c) => c.at.x === pt.x && c.at.y === pt.y)!
          const ends = [at(path[0]), at(path.at(-1)!)].map((c) => c.streetIds.find((s) => s !== 'pizarro'))
          truth = [p.a, p.b].join() === ends.join() || [p.b, p.a].join() === ends.join()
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
    case 'ubicalo': {
      if (body.mode === 'choice') {
        // La calle resaltada: una sola opción lleva su nombre.
        const lit = q.map!.highlight!
        expect(lit.kind).toBe('street')
        expect(body.options.filter((o) => o.label === street(lit.id).name).map((o) => o.id)).toEqual([body.answer])
        return
      }
      if (body.mode !== 'map') throw new Error('modo')
      if (body.accept === 'street') {
        // El nombre del enunciado es el de la calle de la respuesta, y tocarla la elige.
        const named = data.streets.filter((x) => q.prompt.endsWith(`calle ${x.name}.`))
        expect(named.map((x) => x.id)).toEqual([body.answer.id])
        const v = fitView(model.ovalExtent, 0, 800, 800, 10)
        const seg = model.labelCandidates.find((c) => c.streetId === body.answer.id && c.usable)!
        const mid = toScreen(v, seg.points[Math.floor(seg.points.length / 2)])
        const midPt = seg.points.length === 2 ? toScreen(v, { x: (seg.points[0].x + seg.points[1].x) / 2, y: (seg.points[0].y + seg.points[1].y) / 2 }) : mid
        expect(pickStreet(model, v, midPt)).toEqual({ kind: 'street', id: body.answer.id })
        return
      }
      // Manzana: la ÚNICA manzana cuyo contorno (por sus esquinas) encierra el ícono del lugar.
      const l = model.landmarks.find((x) => x.id === p.landmark)!
      const holding = model.blocks.filter((b) => pointInPolygon(l.at, b.cornerIds.map(cornerPt)))
      expect(holding.map((b) => b.id)).toEqual([body.answer.id])
      expect(q.prompt).toContain(l.name)
      return
    }
    case 'foto': {
      // La foto es del lugar de la respuesta, tiene sus créditos y no está en duda.
      const id = p.landmark as string
      expect(q.photo).toBe(id)
      expect(photos[id]?.author, id).toBeTruthy()
      expect(PHOTO_IN_DOUBT.has(id), id).toBe(false)
      const target = data.landmarks.find((l) => l.id === id)!
      // El enunciado nunca dice el nombre del lugar.
      expect(q.prompt).not.toContain(target.name)
      if (body.mode === 'choice' && q.difficulty === 'facil') {
        // 4 nombres distintos; las opciones falsas son del mismo tipo (o de uno parecido).
        expect(body.answer).toBe(id)
        expect(new Set(body.options.map((o) => o.label)).size).toBe(4)
        const same = body.options.filter((o) => data.landmarks.find((l) => l.id === o.id)!.category === target.category)
        expect(same.length, q.id).toBeGreaterThanOrEqual(Math.min(4, data.landmarks.filter((l) => l.category === target.category).length))
        return
      }
      if (body.mode === 'choice') {
        // Entre qué calles: una sola opción describe la manzana que encierra el ícono del lugar.
        const at = model.landmarks.find((x) => x.id === id)!.at
        const holding = model.blocks.filter((b) => pointInPolygon(at, b.cornerIds.map(cornerPt)))
        expect(holding).toHaveLength(1)
        const right = body.options.filter((o) => {
          const other = model.landmarks.find((x) => x.id === o.id)!.at
          return pointInPolygon(other, holding[0].cornerIds.map(cornerPt))
        })
        expect(right.map((o) => o.id)).toEqual([body.answer])
        expect(new Set(body.options.map((o) => o.label)).size).toBe(4)
        return
      }
      if (body.mode !== 'map') throw new Error('modo')
      const at = model.landmarks.find((x) => x.id === id)!.at
      const holding = model.blocks.filter((b) => pointInPolygon(at, b.cornerIds.map(cornerPt)))
      expect(holding.map((b) => b.id)).toEqual([body.answer.id])
      expect(q.map?.places, q.id).toBe(false)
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
      expect(text, q.id).not.toMatch(/undefined|\bNaN\b|\[object|imagen|Camila/i)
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
          : t.kind === 'block' ? model.blocks.some((b) => b.id === t.id)
          : data.entries.some((e) => e.id === t.id)
        expect(found, `${q.id} resalta ${t.kind} ${t.id}`).toBe(true)
      }
    }
  })
})

describe('Rondas de 10 preguntas', () => {
  const LEVELS: SessionLevel[] = ['facil', 'medio', 'dificil', 'mezcla']
  for (const level of LEVELS) {
    it(`mezclada, nivel ${level}: 10 preguntas, los 8 tipos, sin repetir y con sus dificultades`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const session = buildSession(ctx, seed, { type: 'mezcla', level })
        expect(session.length).toBe(10)
        expect(new Set(session.map((q) => q.type)).size).toBe(QUESTION_TYPES.length)
        expect(new Set(session.map((q) => q.id)).size).toBe(10)
        expect(session.map((q) => q.difficulty)).toEqual(SESSION_MIX[level])
      }
    })
  }

  it('de un solo tipo: 10 preguntas de ese tipo, sin repetir', () => {
    for (const type of QUESTION_TYPES) {
      const session = buildSession(ctx, 3, { type, level: 'mezcla' })
      expect(session.length, type).toBe(10)
      expect(session.every((q) => q.type === type)).toBe(true)
      expect(new Set(session.map((q) => q.id)).size).toBe(10)
    }
  })
})

describe('Puntos', () => {
  it('1 punto por acierto; en Detective, 1 extra por cada pista que no usaste', () => {
    const plain = generate(ctx, createRng(1), 'cruces', 'facil')!
    expect(questionPoints(plain, true)).toBe(1)
    expect(questionPoints(plain, false)).toBe(0)
    const d = generate(ctx, createRng(1), 'detective', 'medio')!
    const n = d.clues!.length
    expect(questionPoints(d, true, 1)).toBe(n)
    expect(questionPoints(d, true, n)).toBe(1)
    expect(questionPoints(d, false, 1)).toBe(0)
  })
})

describe('Registro de intentos (formato con versión)', () => {
  it('guarda pregunta, respuesta, si fue correcta y de qué trataba', () => {
    const [q] = buildSession(ctx, 7, { type: 'mezcla', level: 'facil' })
    const answer = q.body.mode === 'choice' ? q.body.options[0].id : q.body.mode === 'truefalse' ? true : q.body.mode === 'order' ? q.body.items.map((i) => i.id) : q.body.answer
    const attempt = makeAttempt(q, answer, isCorrect(q, answer), { sessionId: 'ronda-1', ms: 4321.4, now: new Date('2026-12-06T15:00:00Z') })
    expect(PROGRESS_VERSION).toBe(3)
    expect(attempt).toMatchObject({ questionId: q.id, type: q.type, difficulty: q.difficulty, sessionId: 'ronda-1', answeredAt: '2026-12-06T15:00:00.000Z', ms: 4321, about: q.about })
    // Se puede guardar y leer como texto (así vive en el navegador).
    expect(JSON.parse(JSON.stringify(attempt))).toEqual(attempt)
  })
})


describe('El mapa de la pregunta', () => {
  it('no regala la respuesta: Escalera, Cruces y Ubícalo sin nombres; Brújula sin nombres ni íconos; manzanas sin íconos', () => {
    for (const d of DIFFICULTIES) {
      for (const q of [...many('escalera', d), ...many('cruces', d).filter((x) => x.map)]) expect(q.map?.names, q.id).toBe(false)
      for (const q of many('brujula', d)) expect([q.map?.names, q.map?.places], q.id).toEqual([false, false])
      for (const q of many('ubicalo', d)) {
        if (q.body.mode === 'map' && q.body.accept === 'block') expect(q.map?.places, q.id).toBe(false)
        else expect(q.map?.names, q.id).toBe(false)
      }
    }
  })

  it('siempre se mira desde una entrada (nunca "Norte arriba")', () => {
    for (const t of QUESTION_TYPES) for (const d of DIFFICULTIES) for (const q of many(t, d)) if (q.map) expect(q.map.perspective, q.id).toMatch(/^entry:/)
  })
})

describe('Textos según las reglas de la app', () => {
  const all = QUESTION_TYPES.flatMap((t) => DIFFICULTIES.flatMap((d) => many(t, d)))
  const texts = (q: Question) => [q.prompt, q.hint ?? '', ...(q.clues ?? []), q.explanation, ...(q.body.mode === 'choice' ? q.body.options.map((o) => o.label) : []), ...(q.body.mode === 'order' ? q.body.ends : [])].join(' ')

  it('sin "arriba" ni "abajo", y sin "izquierda"/"derecha" salvo entrando por una avenida', () => {
    for (const q of all) {
      const text = texts(q)
      expect(text, q.id).not.toMatch(/arriba|abajo|clásica|de a una/i)
      if (/izquierda|derecha/i.test(text)) expect(q.prompt, q.id).toMatch(/^Entras (en auto |a pie )?por /)
    }
  })

  it('formas neutras: nada de "seguro/segura", "listo/lista", "bienvenido/a"… dichos a la persona', () => {
    const gendered = /\b(segur|list|bienvenid|equivocad|perdid|preparad|confundid|atent|ubicad)[oa]s?\b/i
    for (const q of all) expect(texts(q), q.id).not.toMatch(gendered)
  })

  it('las listas terminan con "y" (nunca "A, B, C.")', () => {
    for (const q of all) {
      // Se quitan los puntos de las abreviaturas ("Av.", "Jr.", "D. de Almagro", "A. Ugarte") para no cortar ahí.
      const text = texts(q).replace(/\b(Av|Jr|[A-Z])\./g, '$1')
      for (const m of text.matchAll(/[^,.;:?]+, [^,.;:?]+(?:, [^,.;:?]+)+[.;:?]/g)) {
        const last = m[0].split(', ').at(-1)!
        expect(last, `${q.id}: "${m[0]}"`).toMatch(/ (y|e) /)
      }
    }
  })

  it('Brújula explica una sola vez qué es "a tu izquierda"', () => {
    for (const d of DIFFICULTIES) {
      for (const q of many('brujula', d)) {
        expect(q.hint, q.id).toMatch(/lado izquierdo de la calle por la que avanzas/)
        expect(`${q.prompt} ${q.explanation}`).not.toMatch(/lado izquierdo de la calle/)
      }
    }
  })
})

describe('Pistas del Detective', () => {
  /** Calles de la esquina que las pistas dejan saber (por su nombre o por "entre A y C"). */
  const revealed = (q: Question) =>
    new Set(detectiveClues(ctx, q.params.corner as string, q.clues!).flatMap((c) => (c.fact.kind === 'street' ? [c.fact.street] : c.fact.kind === 'between' ? [c.fact.middle] : [])))

  it('medio: como mucho una de sus dos calles; difícil: ninguna', () => {
    for (const q of many('detective', 'medio')) expect(revealed(q).size, q.id).toBeLessThanOrEqual(1)
    for (const q of many('detective', 'dificil')) {
      const named = detectiveClues(ctx, q.params.corner as string, q.clues!).filter((c) => c.fact.kind === 'street')
      expect(named, q.id).toEqual([])
    }
  })

  it('los sentidos se dicen con los lados del óvalo', () => {
    const SIDE = { up: 'Larco', down: 'El Recreo', left: 'Atahualpa', right: 'Mansiche' }
    for (const d of DIFFICULTIES) {
      for (const q of many('detective', d)) {
        for (const c of detectiveClues(ctx, q.params.corner as string, q.clues!)) {
          if (c.fact.kind === 'direction') expect(c.text).toBe(`Una de mis calles va hacia el lado de ${SIDE[c.fact.direction]}.`)
        }
      }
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

describe('Ejemplos del menú de Practicar (Ajustes, Paso 4)', () => {
  const street = (name: string) => data.streets.find((s) => s.name === name)!
  it('Escalera: las tres calles son paralelas', () => {
    expect(TYPE_EXAMPLES.escalera).toBe('Ordena: Grau, Bolívar, Pizarro.')
    expect(new Set(['Grau', 'Bolívar', 'Pizarro'].map((n) => street(n).axis)).size).toBe(1)
  })
  it('Cruces: entre Orbegoso y Junín, Pizarro cruza una sola calle', () => {
    const [a, b] = [street('Orbegoso').order, street('Junín').order]
    const between = data.streets.filter((s) => s.axis === street('Orbegoso').axis && s.order > a && s.order < b)
    expect(between.map((s) => s.name)).toEqual(['Gamarra'])
    expect(street('Pizarro').axis).not.toBe(street('Orbegoso').axis)
  })
  it('¿Quién soy?: la Catedral está frente a la Plaza de Armas, del otro lado de Orbegoso', () => {
    const cat = data.landmarks.find((l) => l.id === 'catedral-de-trujillo')!
    const plaza = data.landmarks.find((l) => l.id === 'plaza-de-armas')!
    expect(cat.streets).toContain('orbegoso')
    expect(plaza.streets).toContain('orbegoso')
  })
  it('Verdadero o falso: por el Jr. Atahualpa NO se entra en auto (es una salida)', () => {
    const e = data.entries.find((x) => x.id === 'jr-atahualpa')!
    expect(canEnterByCar(portalType(e, data.segments))).toBe(false)
  })
  it('Brújula: la Av. Larco es una entrada y su calle pasa junto a la Plaza de Armas', () => {
    const e = data.entries.find((x) => x.id === 'av-larco')!
    expect(canEnterByCar(portalType(e, data.segments))).toBe(true)
    expect(data.landmarks.find((l) => l.id === 'plaza-de-armas')!.streets).toContain(e.continuationOf)
  })
  it('Reconócelo por la foto: las 4 son iglesias y la Catedral tiene foto', () => {
    const names = ['Catedral de Trujillo', 'Iglesia de La Merced', 'Iglesia San Agustín', 'Iglesia Santo Domingo']
    for (const n of names) expect(data.landmarks.find((l) => l.name === n)?.category, n).toBe('church')
    expect(photos['catedral-de-trujillo']).toBeDefined()
  })
  it('ningún ejemplo usa arriba, abajo ni izquierda/derecha sin decir desde qué entrada', () => {
    for (const [type, text] of Object.entries(TYPE_EXAMPLES)) {
      expect(text, type).not.toMatch(/\b(arriba|abajo)\b/i)
      if (/izquierda|derecha/.test(text)) expect(text, type).toMatch(/^Entras por /)
    }
  })
})
