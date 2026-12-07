import { useState } from 'react'
import { answerText } from '../../logic/questions/answers.ts'
import { Mark } from './Mark.tsx'
import { DIFFICULTY_LABELS, TYPE_LABELS, type Answer, type Question, type QuizContext } from '../../logic/questions/types.ts'

// Resumen al terminar una ronda: puntaje, lista de preguntas con ✓ / ✗ y, en las
// falladas, qué respondiste, cuál era la correcta y por qué.

export interface SessionResult {
  question: Question
  answer: Answer
  correct: boolean
  points: number
  /** Detective: cuántas pistas viste. */
  cluesSeen?: number
}

interface SessionSummaryProps {
  ctx: QuizContext
  results: SessionResult[]
  onReviewMistakes: () => void
  onAnotherRound: () => void
  onShowOnMap: (q: Question) => void
}

function SessionSummary({ ctx, results, onReviewMistakes, onAnotherRound, onShowOnMap }: SessionSummaryProps) {
  const right = results.filter((r) => r.correct).length
  const points = results.reduce((sum, r) => sum + r.points, 0)
  const mistakes = results.length - right
  const [onlyMistakes, setOnlyMistakes] = useState(false)
  const shown = onlyMistakes ? results.filter((r) => !r.correct) : results
  const ratio = right / Math.max(1, results.length)
  const message = ratio === 1 ? '¡Perfecto! 🎉' : ratio >= 0.7 ? '¡Muy bien!' : ratio >= 0.4 ? 'Vas bien, sigue practicando.' : 'Cada error es una calle que ahora conoces mejor.'

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-5">
      <section className="rounded-2xl border border-stone-300 bg-white p-5 text-center shadow-sm">
        <p className="text-sm font-semibold text-stone-500">Terminaste la ronda</p>
        <p className="mt-1 text-5xl font-extrabold text-[#1f2d4d]">
          {right} <span className="text-2xl font-bold text-stone-400">de {results.length}</span>
        </p>
        <p className="mt-1 font-semibold text-stone-700">{message}</p>
        <p className="mt-1 text-sm text-stone-600">
          {points} {points === 1 ? 'punto' : 'puntos'}
          {results.some((r) => r.question.clues) && ' (en Detective, cada pista que no usaste suma un punto extra)'}
        </p>
        {/* Una barrita por pregunta: verde si acertaste, roja si no. */}
        <div className="mt-4 flex justify-center gap-1" aria-hidden="true">
          {results.map((r, i) => (
            <span key={i} className={`h-2 w-6 rounded-full ${r.correct ? 'bg-emerald-500' : 'bg-rose-400'}`} />
          ))}
        </div>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
          {mistakes > 0 && (
            <button type="button" onClick={onReviewMistakes} className="min-h-[44px] rounded-xl bg-[#1f2d4d] px-4 font-semibold text-white hover:bg-[#2c3e66]">
              Repasar mis {mistakes} errores
            </button>
          )}
          <button type="button" onClick={onAnotherRound} className="min-h-[44px] rounded-xl border-2 border-[#1f2d4d] px-4 font-semibold text-[#1f2d4d] hover:bg-stone-50">
            Otra ronda
          </button>
        </div>
      </section>

      <div className="mt-5 flex items-center justify-between">
        <h2 className="font-bold text-stone-800">Tus respuestas</h2>
        <div className="flex rounded-full border border-stone-300 bg-white p-0.5 text-sm" role="group" aria-label="Qué preguntas mostrar">
          {[false, true].map((only) => (
            <button
              key={String(only)} type="button" aria-pressed={onlyMistakes === only} onClick={() => setOnlyMistakes(only)}
              className={`min-h-[36px] rounded-full px-3 font-semibold ${onlyMistakes === only ? 'bg-[#1f2d4d] text-white' : 'text-stone-600'}`}
            >
              {only ? `Errores (${mistakes})` : 'Todas'}
            </button>
          ))}
        </div>
      </div>

      <ol className="mt-3 flex flex-col gap-2">
        {shown.map((r) => {
          const n = results.indexOf(r) + 1
          return (
            <li key={r.question.id} className={`rounded-xl border bg-white p-3 ${r.correct ? 'border-stone-200' : 'border-rose-300'}`}>
              <div className="flex items-start gap-3">
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${r.correct ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}
                  role="img" aria-label={r.correct ? 'Correcta' : 'Incorrecta'}
                >
                  <Mark ok={r.correct} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-stone-500">
                    {n}. {TYPE_LABELS[r.question.type]} · {DIFFICULTY_LABELS[r.question.difficulty]}
                    {r.question.clues && r.cluesSeen !== undefined && ` · ${r.cluesSeen} de ${r.question.clues.length} pistas`}
                  </p>
                  <p className={`text-sm text-stone-800 ${r.correct ? 'line-clamp-2' : ''}`}>
                    {r.question.clues ? `Pistas: ${r.question.clues.join(' · ')}` : r.question.prompt}
                  </p>
                  {!r.correct && (
                    <div className="mt-2 rounded-lg bg-stone-50 p-2 text-sm">
                      <p><span className="font-semibold text-rose-700">Respondiste:</span> {answerText(ctx, r.question, r.answer)}</p>
                      <p><span className="font-semibold text-emerald-700">Correcta:</span> {answerText(ctx, r.question, r.question.body.answer)}</p>
                      <p className="mt-1 text-stone-600">{r.question.explanation}</p>
                      <button type="button" onClick={() => onShowOnMap(r.question)} className="mt-2 min-h-[36px] rounded-lg px-2 text-sm font-semibold text-[#1f2d4d] underline-offset-2 hover:underline">
                        Ver en el mapa →
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export default SessionSummary
