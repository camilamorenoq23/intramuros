import { generate, GENERATORS } from './questions/engine.ts'
import { createRng } from './questions/random.ts'
import type { Question, QuizContext, Rng } from './questions/types.ts'
import type { Lesson, LessonQuestion } from './lessons.ts'

// Las preguntas de las lecciones, aparte de sus textos (lessons.ts): así la portada, que solo
// necesita la lista de lecciones, no carga los generadores de preguntas (Fase 7, Paso A).
// ── Filtro por tema ─────────────────────────────────────────────────

/**
 * Una pregunta de un tipo y dificultad que cumpla el filtro de la lección. Se sortea una y
 * otra vez hasta que alguna sirva (hasta 3000 intentos: algunos temas son poco frecuentes,
 * como "una cuadra de doble sentido").
 */
export function generateMatching(ctx: QuizContext, rng: Rng, spec: LessonQuestion, avoid: Set<string> = new Set()): Question | null {
  if (!spec.accept) return generate(ctx, rng, spec.type, spec.difficulty, avoid)
  for (let tries = 0; tries < 3000; tries++) {
    const q = GENERATORS[spec.type](ctx, rng, spec.difficulty)
    if (q && !avoid.has(q.id) && spec.accept(q, ctx)) return q
  }
  return null
}

/** Las 3 preguntas de una lección (la misma semilla da las mismas preguntas). */
export function lessonQuestions(ctx: QuizContext, lesson: Lesson, seed: number): Question[] {
  const rng = createRng(seed)
  const used = new Set<string>()
  const out: Question[] = []
  for (const spec of lesson.questions) {
    const q = generateMatching(ctx, rng, spec, used)
    if (q) {
      used.add(q.id)
      out.push(q)
    }
  }
  return out
}
