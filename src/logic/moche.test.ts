import { describe, expect, it } from 'vitest'
import { quizCtx } from './appModel.ts'
import { LESSONS } from './lessons.ts'
import { buildSession } from './questions/engine.ts'
import { QUESTION_TYPES, TYPE_DESCRIPTIONS, TYPE_EXAMPLES } from './questions/types.ts'

// Cierre de la Fase 6: la Av. Moche es un ACCESO (llega en T a la Av. España, no sigue de
// frente). "El lado de Moche" sigue siendo un nombre de dirección, pero ningún texto dice
// que se entra por la Av. Moche ni la usa como punta de un lado del óvalo.
const AS_ENTRY = /(entr\w*|portada)[^.]{0,40}Av\. Moche|Av\. Moche[^.]{0,20}(entrada|portada)|cercan\w* a la Av\. Moche|cerca de la Av\. Moche/i

describe('La Av. Moche solo como acceso', () => {
  it('en las preguntas de los 9 juegos y sus 3 niveles', () => {
    for (const type of QUESTION_TYPES) {
      for (const level of ['facil', 'medio', 'dificil'] as const) {
        for (let seed = 1; seed <= 15; seed++) {
          for (const q of buildSession(quizCtx, seed, { type, level })) {
            const text = JSON.stringify([q.prompt, q.body, q.explanation, 'clues' in q ? q.clues : null])
            expect(text, `${type} ${level} ${q.id}`).not.toMatch(AS_ENTRY)
          }
        }
      }
    }
  })

  it('en las lecciones y en las descripciones de los juegos', () => {
    expect(JSON.stringify(LESSONS)).not.toMatch(AS_ENTRY)
    expect(JSON.stringify([TYPE_DESCRIPTIONS, TYPE_EXAMPLES])).not.toMatch(AS_ENTRY)
  })
})
