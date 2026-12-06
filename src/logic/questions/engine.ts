import { arrows } from './arrows.ts'
import { compass } from './compass.ts'
import { crossings } from './crossings.ts'
import { detective } from './detective.ts'
import { ladder } from './ladder.ts'
import { createRng, shuffle } from './random.ts'
import { trueFalse } from './trueFalse.ts'
import { QUESTION_TYPES, type Answer, type Difficulty, type Generator, type Question, type QuestionType, type QuizContext, type Rng } from './types.ts'
import { whoAmI } from './whoAmI.ts'

// Motor de preguntas: elige generadores, arma rondas de 10 y corrige respuestas.

export const GENERATORS: Record<QuestionType, Generator> = {
  escalera: ladder,
  cruces: crossings,
  flechas: arrows,
  'quien-soy': whoAmI,
  'verdadero-falso': trueFalse,
  detective,
  brujula: compass,
}

/**
 * Una pregunta de un tipo y dificultad. Un sorteo puede no servir (por ejemplo, un
 * lugar que no se distingue de su vecino): entonces se sortea de nuevo.
 */
export function generate(ctx: QuizContext, rng: Rng, type: QuestionType, difficulty: Difficulty, avoid: Set<string> = new Set()): Question | null {
  for (let tries = 0; tries < 200; tries++) {
    const q = GENERATORS[type](ctx, rng, difficulty)
    if (q && !avoid.has(q.id)) return q
  }
  return null
}

/** Nivel de una ronda: cuántas preguntas de cada dificultad trae (10 en total). */
export type SessionLevel = Difficulty

export const SESSION_MIX: Record<SessionLevel, Difficulty[]> = {
  facil: ['facil', 'facil', 'facil', 'facil', 'facil', 'facil', 'facil', 'medio', 'medio', 'medio'],
  medio: ['facil', 'facil', 'medio', 'medio', 'medio', 'medio', 'medio', 'medio', 'dificil', 'dificil'],
  dificil: ['medio', 'medio', 'medio', 'dificil', 'dificil', 'dificil', 'dificil', 'dificil', 'dificil', 'dificil'],
}

export const SESSION_SIZE = 10

/**
 * Una ronda de 10 preguntas mezcladas: los 7 tipos aparecen al menos una vez,
 * van de más fácil a más difícil y no se repite ninguna pregunta.
 */
export function buildSession(ctx: QuizContext, seed: number, level: SessionLevel = 'medio'): Question[] {
  const rng = createRng(seed)
  const types = [...shuffle(rng, QUESTION_TYPES), ...shuffle(rng, QUESTION_TYPES).slice(0, SESSION_SIZE - QUESTION_TYPES.length)]
  const questions: Question[] = []
  const used = new Set<string>()
  SESSION_MIX[level].forEach((difficulty, i) => {
    const q = generate(ctx, rng, types[i], difficulty, used)
    if (q) {
      used.add(q.id)
      questions.push(q)
    }
  })
  return questions
}

/** ¿La respuesta es correcta? */
export function isCorrect(q: Question, answer: Answer): boolean {
  const body = q.body
  switch (body.mode) {
    case 'choice':
      return answer === body.answer
    case 'truefalse':
      return answer === body.answer
    case 'order':
      return Array.isArray(answer) && answer.length === body.answer.length && answer.every((id, i) => id === body.answer[i])
    case 'map':
      return typeof answer === 'object' && !Array.isArray(answer) && answer.kind === body.answer.kind && answer.id === body.answer.id
  }
}
