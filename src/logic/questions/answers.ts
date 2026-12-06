import { cornerName } from '../explore.ts'
import type { Answer, Question, QuizContext } from './types.ts'

// Respuestas en palabras: para el aviso después de responder y para el resumen final.

/** Una respuesta (de la persona o la correcta) como texto: "Junín", "Verdadero", "Pizarro × Junín"… */
export function answerText(ctx: QuizContext, q: Question, answer: Answer): string {
  const body = q.body
  switch (body.mode) {
    case 'choice':
      return body.options.find((o) => o.id === answer)?.label ?? '—'
    case 'truefalse':
      return answer ? 'Verdadero' : 'Falso'
    case 'order': {
      const label = new Map(body.items.map((i) => [i.id, i.label]))
      return (answer as string[]).map((id) => label.get(id) ?? id).join(' → ')
    }
    case 'map': {
      if (typeof answer !== 'object' || Array.isArray(answer)) return '—'
      if (answer.kind === 'corner') return `la esquina ${cornerName(answer.id, ctx.data)}`
      if (answer.kind === 'landmark') return ctx.data.landmarks.find((l) => l.id === answer.id)?.name ?? answer.id
      return answer.id
    }
  }
}

/** La respuesta correcta de una pregunta, en el formato de `Answer`. */
export function correctAnswer(q: Question): Answer {
  return q.body.answer
}
