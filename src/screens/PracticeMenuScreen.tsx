import { useMemo, useState } from 'react'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { GameIcon } from '../components/quiz/GameIcons.tsx'
import QuestionView from '../components/quiz/QuestionView.tsx'
import { appModel, quizCtx } from '../logic/appModel.ts'
import { buildSession, LEVEL_LABELS, SESSION_SIZE, type SessionConfig, type SessionLevel } from '../logic/questions/engine.ts'
import { bestRounds, useProgress } from '../logic/questions/progress.ts'
import { QUESTION_TYPES, TYPE_DESCRIPTIONS, TYPE_EXAMPLES, TYPE_LABELS, type Question } from '../logic/questions/types.ts'

// Menú de "Practicar" (Fase 3, Paso B): qué practicar (una ronda mezclada o un solo tipo)
// y con qué nivel. Al empezar se abre #practicar/<tipo>/<nivel>/<semilla>.
// Ajustes, Paso 4: cada juego tiene su ícono, qué haces y un ejemplo corto.
// Ajustes 2, Paso 6: cada tarjeta muestra tu mejor resultado, y "Probar 1 pregunta" muestra
// una pregunta real del juego elegido sin empezar la ronda (no se guarda en tu progreso).

const LEVELS: { id: SessionLevel; hint: string }[] = [
  { id: 'facil', hint: 'Para empezar' },
  { id: 'medio', hint: 'Ya conoces el centro' },
  { id: 'dificil', hint: 'Sin ayudas' },
  { id: 'mezcla', hint: 'De fácil a difícil' },
]

interface PracticeMenuScreenProps {
  onStart: (config: SessionConfig) => void
  onBack: () => void
}

function PracticeMenuScreen({ onStart, onBack }: PracticeMenuScreenProps) {
  const [type, setType] = useState<SessionConfig['type']>('mezcla')
  const [level, setLevel] = useState<SessionLevel>('mezcla')
  // Cuántas veces se tocó un juego: al cambiar, su ícono vuelve a animarse.
  const [taps, setTaps] = useState(0)
  const attempts = useProgress((s) => s.attempts)
  const best = useMemo(() => bestRounds(attempts, SESSION_SIZE), [attempts])
  // La pregunta de prueba (si está abierta).
  const [trial, setTrial] = useState<Question | null>(null)
  const openTrial = () => setTrial(buildSession(quizCtx, Math.floor(Math.random() * 1e6), { type, level })[0] ?? null)
  const choices: { id: SessionConfig['type']; label: string; hint: string; example?: string }[] = [
    { id: 'mezcla', label: 'Ronda mezclada', hint: `Un poco de cada uno de los ${QUESTION_TYPES.length} juegos.` },
    ...QUESTION_TYPES.map((t) => ({ id: t, label: TYPE_LABELS[t], hint: TYPE_DESCRIPTIONS[t], example: TYPE_EXAMPLES[t] })),
  ]
  const pick = (id: SessionConfig['type']) => {
    setType(id)
    setTaps((n) => n + 1)
  }

  return (
    <main className="min-h-dvh bg-ground">
      <div className="sticky top-0 z-40"><TopBar title="Practicar" onBack={onBack} /></div>

      <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-5">
        <h2 className="font-bold text-ink">¿Qué quieres practicar?</h2>
        <p className="text-sm text-muted">Cada ronda tiene 10 preguntas.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Qué practicar">
          {choices.map((c) => (
            <button
              key={c.id} type="button" role="radio" aria-checked={type === c.id} onClick={() => pick(c.id)}
              className={`flex min-h-[64px] items-start gap-3 rounded-card border-2 px-3 py-2.5 text-left ${
                type === c.id ? 'border-wall bg-wall text-on-wall' : 'border-line bg-white text-ink hover:border-line-strong'
              } ${c.id === 'mezcla' ? 'items-center sm:col-span-2' : ''}`}
            >
              <GameIcon type={c.id} play={type === c.id ? taps : 0} />
              <span className="flex min-w-0 flex-col">
                <span className="font-bold">{c.label}</span>
                <span className={`text-sm leading-snug ${type === c.id ? 'text-on-wall/90' : 'text-ink-soft'}`}>{c.hint}</span>
                {c.example && (
                  <span className={`mt-1 text-[13px] italic leading-snug ${type === c.id ? 'text-on-wall/80' : 'text-muted'}`}>
                    Ej.: {c.example}
                  </span>
                )}
                {best[c.id] && (
                  <span className={`mt-1.5 self-start rounded-btn px-2 py-0.5 text-xs font-bold ${type === c.id ? 'bg-ochre text-ink' : 'bg-ochre-soft text-ink'}`}>
                    🏆 Tu mejor ronda: {best[c.id]!.correct} de {best[c.id]!.total}
                  </span>
                )}
              </span>
            </button>
          ))}
        </div>

        <h2 className="mt-6 font-bold text-ink">Nivel</h2>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Nivel">
          {LEVELS.map((l) => (
            <button
              key={l.id} type="button" role="radio" aria-checked={level === l.id} onClick={() => setLevel(l.id)}
              className={`flex min-h-[56px] flex-col items-center justify-center rounded-card border-2 px-2 ${
                level === l.id ? 'border-almagre bg-almagre text-white' : 'border-line bg-white text-ink hover:border-line-strong'
              }`}
            >
              <span className="font-bold">{LEVEL_LABELS[l.id]}</span>
              <span className={`text-xs ${level === l.id ? 'text-white/85' : 'text-muted'}`}>{l.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Botón para empezar, siempre a la vista */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-[auto_minmax(0,1fr)] gap-2">
          <button
            type="button" onClick={openTrial}
            className="min-h-[52px] rounded-btn border-2 border-wall bg-surface px-3 font-semibold text-wall hover:bg-sand"
          >
            Probar 1 pregunta
          </button>
          <button
            type="button" onClick={() => onStart({ type, level })}
            className="btn-wall min-h-[52px] w-full rounded-btn px-4 text-lg font-bold"
          >
            Empezar
          </button>
        </div>
      </div>

      {trial && (
        <div className="fixed inset-0 z-50">
          <QuestionView
            key={trial.id} q={trial} ctx={quizCtx} model={appModel} current={1} total={1}
            trial={{ title: `Pregunta de prueba · ${TYPE_LABELS[trial.type]} (no cuenta)`, finishLabel: 'Volver a Practicar', exitLabel: 'Cerrar la pregunta de prueba' }}
            onAnswered={() => {}} onNext={() => setTrial(null)} onExit={() => setTrial(null)}
          />
        </div>
      )}
    </main>
  )
}

export default PracticeMenuScreen
