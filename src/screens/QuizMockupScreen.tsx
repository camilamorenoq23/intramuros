import { useMemo, useState } from 'react'
import LadderList from '../components/quiz/LadderList.tsx'
import { Mark } from '../components/quiz/Mark.tsx'
import QuizMap from '../components/quiz/QuizMap.tsx'
import SessionSummary, { type SessionResult } from '../components/quiz/SessionSummary.tsx'
import { WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import * as data from '../data/index.ts'
import { buildCityMap } from '../logic/cityMap.ts'
import type { MapTarget } from '../logic/explore.ts'
import { answerText } from '../logic/questions/answers.ts'
import { buildSession, generate, isCorrect } from '../logic/questions/engine.ts'
import { createRng } from '../logic/questions/random.ts'
import { DIFFICULTY_LABELS, TYPE_LABELS, type Answer, type Question, type QuizContext } from '../logic/questions/types.ts'

// MAQUETA de las pantallas de preguntas (Fase 3, Paso A). No es la versión final:
// sirve para ver y aprobar el diseño. Se abre solo escribiendo la dirección:
//   #maqueta-preguntas/escalera (o escalera-respondida)
//   #maqueta-preguntas/cruces (o cruces-respondida)
//   #maqueta-preguntas/resumen
// Las preguntas son reales (salen del motor), con semillas fijas para que las
// capturas salgan siempre iguales.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings })
const ctx: QuizContext = { data, model }

export type QuizMockVariant = 'escalera' | 'escalera-respondida' | 'cruces' | 'cruces-respondida' | 'resumen'

const SEEDS = { escalera: 11, cruces: 5, ronda: 2026 }

/** Una respuesta equivocada creíble (para mostrar cómo se ve un error en la maqueta). */
function wrongAnswer(q: Question): Answer {
  const body = q.body
  switch (body.mode) {
    case 'choice':
      return body.options.find((o) => o.id !== body.answer)!.id
    case 'truefalse':
      return !body.answer
    case 'order':
      return body.items.map((i) => i.id) // vienen mezclados: nunca en el orden correcto
    case 'map': {
      // Una esquina vecina (a una cuadra de la correcta).
      const seg = data.segments.find((s) => s.from === body.answer.id || s.to === body.answer.id)!
      return { kind: 'corner', id: seg.from === body.answer.id ? seg.to : seg.from }
    }
  }
}

interface QuizMockupScreenProps {
  variant: QuizMockVariant
  onExit: () => void
}

function QuizMockupScreen({ variant, onExit }: QuizMockupScreenProps) {
  if (variant === 'resumen') return <SummaryMock onExit={onExit} />
  const kind = variant.startsWith('escalera') ? 'escalera' : 'cruces'
  return <QuestionMock key={variant} kind={kind} answered={variant.endsWith('-respondida')} onExit={onExit} />
}

// ── Una pregunta ────────────────────────────────────────────────────
function QuestionMock({ kind, answered, onExit }: { kind: 'escalera' | 'cruces'; answered: boolean; onExit: () => void }) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const q = useMemo(() => generate(ctx, createRng(SEEDS[kind]), kind, 'medio')!, [kind])
  const body = q.body
  // Estado de la respuesta: orden actual (Escalera) o esquina tocada (Cruces).
  const [order, setOrder] = useState<string[]>(() => (body.mode === 'order' ? body.items.map((i) => i.id) : []))
  const [tapped, setTapped] = useState<MapTarget | null>(() => (answered && body.mode === 'map' ? (wrongAnswer(q) as MapTarget) : null))
  const [checked, setChecked] = useState(answered)

  const answer: Answer | null = body.mode === 'order' ? order : tapped
  const correct = checked && answer !== null && isCorrect(q, answer)

  // Qué muestra el mapa: mientras respondes, lo que diga la pregunta; al responder, la respuesta.
  const spec = q.map ?? { perspective: 'classic' as const, names: false, places: true }
  const ladderStreets = body.mode === 'order' ? body.answer : undefined
  const mapSelection = checked ? (body.mode === 'map' ? body.answer : null) : tapped
  const mapNames = checked || spec.names
  const ends: [string, string] = q.params.axis === 'horizontal' ? ['La de más arriba', 'La de más abajo'] : ['La de más a la izquierda', 'La de más a la derecha']

  const panel = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">{TYPE_LABELS[q.type]}</span>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-700">{DIFFICULTY_LABELS[q.difficulty]}</span>
      </div>
      <h2 className="text-lg font-bold leading-snug text-stone-900">{q.prompt}</h2>

      {body.mode === 'order' && (
        <LadderList items={body.items} order={order} onChange={setOrder} ends={ends} answer={checked ? body.answer : undefined} />
      )}
      {body.mode === 'map' && !checked && (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
          {tapped ? '📍 Elegiste una esquina. Si quieres cambiarla, toca otra.' : '👆 Toca una esquina en el mapa. Puedes acercar y girar el mapa con los dedos.'}
        </p>
      )}

      {checked && answer !== null && (
        <div className={`rounded-xl border-2 p-3 text-sm ${correct ? 'border-emerald-600 bg-emerald-50' : 'border-rose-400 bg-rose-50'}`} role="status">
          <p className={`flex items-center gap-1.5 text-base font-bold ${correct ? 'text-emerald-800' : 'text-rose-800'}`}>
            <Mark ok={correct} className="h-5 w-5" /> {correct ? '¡Correcto!' : 'No era así'}
          </p>
          {!correct && body.mode === 'map' && (
            <p className="mt-1 text-stone-700">Tocaste {answerText(ctx, q, answer)}. En el mapa está resaltada la correcta.</p>
          )}
          <p className="mt-1 text-stone-700">{q.explanation}</p>
        </div>
      )}

    </div>
  )
  // El botón queda siempre a la vista, abajo del panel (aunque el panel tenga que desplazarse).
  const action = (
    <div className="border-t border-stone-200 bg-white p-3">
      <button
        type="button" disabled={!checked && answer === null}
        onClick={() => setChecked(!checked)}
        className="min-h-[48px] w-full rounded-xl bg-[#1f2d4d] px-4 font-semibold text-white hover:bg-[#2c3e66] disabled:bg-stone-300"
      >
        {checked ? 'Siguiente →' : 'Comprobar'}
      </button>
    </div>
  )

  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <QuizHeader current={kind === 'escalera' ? 3 : 4} total={10} onExit={onExit} />
      <div className={`flex min-h-0 flex-1 ${wide ? 'flex-row' : 'flex-col'}`}>
        <section className={`min-h-[180px] flex-1 ${wide ? 'order-2' : ''}`} aria-label="Mapa">
          <QuizMap
            model={model} perspective={spec.perspective}
            names={mapNames} places={checked || spec.places}
            onlyNames={checked ? ladderStreets : undefined}
            selection={mapSelection}
            missed={checked && !correct && body.mode === 'map' ? tapped : null}
            onTap={body.mode === 'map' && !checked ? (t) => t?.kind === 'corner' && setTapped(t) : undefined}
          />
        </section>
        <section
          className={`flex flex-col bg-white ${wide ? 'order-1 w-[400px] shrink-0 border-r border-stone-300' : 'max-h-[64%] shrink-0 rounded-t-2xl border-t border-stone-300 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]'}`}
          aria-label="Pregunta"
        >
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
          {action}
        </section>
      </div>
    </main>
  )
}

/** Barra de arriba: salir, "Pregunta X de 10" y una barra de avance. */
function QuizHeader({ current, total, onExit }: { current: number; total: number; onExit: () => void }) {
  return (
    <header className="relative z-40 flex items-center gap-3 border-b border-stone-300 bg-white px-2 py-1.5">
      <button type="button" onClick={onExit} aria-label="Salir de la ronda" title="Salir de la ronda" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
        ✕
      </button>
      <div className="flex-1">
        <p className="text-xs font-semibold text-stone-600">Pregunta {current} de {total}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={current - 1}>
          <div className="h-full rounded-full bg-amber-600" style={{ width: `${((current - 1) / total) * 100}%` }} />
        </div>
      </div>
    </header>
  )
}

// ── Resumen de una ronda (con respuestas inventadas: 7 bien y 3 mal) ──
function SummaryMock({ onExit }: { onExit: () => void }) {
  const results: SessionResult[] = useMemo(() => {
    const wrong = new Set([2, 5, 8])
    return buildSession(ctx, SEEDS.ronda, 'medio').map((question, i) => {
      const answer = wrong.has(i) ? wrongAnswer(question) : question.body.answer
      return { question, answer, correct: isCorrect(question, answer) }
    })
  }, [])
  return (
    <main className="min-h-dvh bg-[#f4ecdf]">
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-stone-300 bg-white px-2 py-1.5">
        <button type="button" onClick={onExit} aria-label="Volver a la portada" title="Volver a la portada" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
          ←
        </button>
        <h1 className="text-sm font-bold text-stone-800">Resumen de la ronda</h1>
      </header>
      <SessionSummary ctx={ctx} results={results} onReviewMistakes={() => {}} onAnotherRound={() => {}} onShowOnMap={() => {}} />
    </main>
  )
}

export default QuizMockupScreen
