import { describe, expect, it } from 'vitest'
import { bestRounds, lessonPassed, lessonState, recordLesson, type AttemptV1 } from './progress.ts'
import type { QuestionType } from './types.ts'

// Mejor puntaje de cada juego en Practicar (Ajustes 2, Paso 6).

const attempt = (sessionId: string, type: QuestionType, correct: boolean): AttemptV1 => ({
  questionId: `${sessionId}-${Math.random()}`, type, difficulty: 'facil', sessionId,
  answeredAt: '2026-12-08T10:00:00.000Z', answer: true, correct, ms: 1000, about: { streets: [], landmarks: [], corners: [] },
})
const round = (id: string, types: QuestionType[], correct: number) => types.map((t, i) => attempt(id, t, i < correct))

describe('Mejor resultado de cada juego', () => {
  it('cuenta solo rondas completas y se queda con la mejor de cada juego', () => {
    const attempts = [
      ...round('a', Array(10).fill('escalera'), 6),
      ...round('b', Array(10).fill('escalera'), 9),
      ...round('c', Array(4).fill('cruces'), 4), // ronda sin terminar: no cuenta
      ...round('d', ['escalera', 'cruces', 'flechas', 'quien-soy', 'verdadero-falso', 'detective', 'brujula', 'ubicalo', 'cruces', 'flechas'], 7),
      ...round('leccion-ovalo-1', Array(10).fill('brujula'), 10), // de una lección: no cuenta
    ]
    expect(bestRounds(attempts, 10)).toEqual({ escalera: { correct: 9, total: 10 }, mezcla: { correct: 7, total: 10 } })
  })
  it('sin rondas, no hay resultados', () => {
    expect(bestRounds([], 10)).toEqual({})
  })
})

describe('Lecciones: completada con 2 de 3 o más (pulido final de la Fase 4)', () => {
  it('2 o 3 de 3 completan; 0 o 1 quedan para repasar', () => {
    expect([0, 1, 2, 3].map((c) => lessonPassed(c, 3))).toEqual([false, false, true, true])
  })
  it('el estado usa el MEJOR resultado: repetir y mejorar la completa', () => {
    expect(lessonState(undefined)).toBe('untried')
    let lessons = recordLesson({}, 'l1', 1, 3)
    expect(lessonState(lessons.l1)).toBe('review')
    lessons = recordLesson(lessons, 'l1', 2, 3)
    expect(lessonState(lessons.l1)).toBe('done')
    lessons = recordLesson(lessons, 'l1', 0, 3)
    expect(lessonState(lessons.l1)).toBe('done')
  })
})
