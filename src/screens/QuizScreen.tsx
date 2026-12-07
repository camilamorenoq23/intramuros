import { useMemo, useState } from 'react'
import QuestionView, { type QuestionResult } from '../components/quiz/QuestionView.tsx'
import SessionSummary, { type SessionResult } from '../components/quiz/SessionSummary.tsx'
import * as data from '../data/index.ts'
import { buildCityMap } from '../logic/cityMap.ts'
import type { MapTarget } from '../logic/explore.ts'
import { buildSession, LEVEL_LABELS, type SessionConfig } from '../logic/questions/engine.ts'
import { makeAttempt, useProgress } from '../logic/questions/progress.ts'
import { TYPE_LABELS, type Question, type QuizContext } from '../logic/questions/types.ts'

// Pantalla de una ronda (Fase 3, Paso B): 10 preguntas, una tras otra, y el resumen.
// Cada respuesta se guarda en el navegador (intramuros-progreso, versión 1).
// "Repasar mis errores" vuelve a hacer las preguntas falladas; "Otra ronda" sortea otras.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings })
const ctx: QuizContext = { data, model }

/** Dirección de Explorar para ver algo de una pregunta ("#explorar/calle/pizarro"). */
const EXPLORE_KIND: Partial<Record<MapTarget['kind'], string>> = { street: 'calle', landmark: 'lugar', corner: 'esquina', entry: 'entrada' }
function exploreLinkFor(q: Question): string {
  const t = q.reveal.find((x) => EXPLORE_KIND[x.kind])
  return t ? `explorar/${EXPLORE_KIND[t.kind]}/${t.id}` : 'explorar'
}

/**
 * La última ronda se recuerda mientras la página está abierta: si vas a "Ver en el mapa"
 * y vuelves, el resumen sigue ahí.
 */
let lastRound: { key: string; state: RoundState } | null = null

interface RoundState {
  sessionId: string
  questions: Question[]
  index: number
  results: SessionResult[]
  /** ¿Es un repaso de errores? */
  review: boolean
}

interface QuizScreenProps {
  config: SessionConfig
  seed: number
  /** Clave de la dirección (para recordar la ronda al volver). */
  routeKey: string
  onExit: () => void
  onAnotherRound: () => void
  onShowOnMap: (link: string) => void
}

const newRound = (questions: Question[], review: boolean): RoundState => ({
  sessionId: `${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`,
  questions, index: 0, results: [], review,
})

function QuizScreen({ config, seed, routeKey, onExit, onAnotherRound, onShowOnMap }: QuizScreenProps) {
  const first = useMemo(() => buildSession(ctx, seed, config), [seed, config])
  const [round, setRoundState] = useState<RoundState>(() => (lastRound?.key === routeKey ? lastRound.state : newRound(first, false)))
  const setRound = (next: RoundState) => {
    lastRound = { key: routeKey, state: next }
    setRoundState(next)
  }
  const addAttempt = useProgress((s) => s.addAttempt)

  const { questions, index, results } = round
  const done = index >= questions.length

  if (done) {
    const title = round.review ? 'Repaso de errores' : `${config.type === 'mezcla' ? 'Ronda mezclada' : TYPE_LABELS[config.type]} · ${LEVEL_LABELS[config.level]}`
    return (
      <main className="min-h-dvh bg-[#f4ecdf]">
        <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-stone-300 bg-white px-2 py-1.5">
          <button type="button" onClick={onExit} aria-label="Volver a la portada" title="Volver a la portada" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
            ←
          </button>
          <h1 className="text-sm font-bold text-stone-800">Resumen · {title}</h1>
        </header>
        <SessionSummary
          ctx={ctx} results={results}
          onReviewMistakes={() => setRound(newRound(results.filter((r) => !r.correct).map((r) => r.question), true))}
          onAnotherRound={onAnotherRound}
          onShowOnMap={(q) => onShowOnMap(exploreLinkFor(q))}
        />
      </main>
    )
  }

  const q = questions[index]
  const onAnswered = (r: QuestionResult) => {
    addAttempt(makeAttempt(q, r.answer, r.correct, { sessionId: round.sessionId, ms: r.ms, cluesSeen: r.cluesSeen }))
    setRound({ ...round, results: [...results, { question: q, answer: r.answer, correct: r.correct, points: r.points, cluesSeen: r.cluesSeen }] })
  }
  return (
    <QuestionView
      key={`${round.sessionId}-${index}`}
      q={q} ctx={ctx} model={model} current={index + 1} total={questions.length}
      onAnswered={onAnswered}
      onNext={() => setRound({ ...round, index: index + 1 })}
      onExit={onExit}
    />
  )
}

export default QuizScreen
