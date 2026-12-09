import { useState } from 'react'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { GameIcon } from '../components/quiz/GameIcons.tsx'
import { LEVEL_LABELS, type SessionConfig, type SessionLevel } from '../logic/questions/engine.ts'
import { QUESTION_TYPES, TYPE_DESCRIPTIONS, TYPE_EXAMPLES, TYPE_LABELS } from '../logic/questions/types.ts'

// Menú de "Practicar" (Fase 3, Paso B): qué practicar (una ronda mezclada o un solo tipo)
// y con qué nivel. Al empezar se abre #practicar/<tipo>/<nivel>/<semilla>.
// Ajustes, Paso 4: cada juego tiene su ícono, qué haces y un ejemplo corto.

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
  const choices: { id: SessionConfig['type']; label: string; hint: string; example?: string }[] = [
    { id: 'mezcla', label: 'Ronda mezclada', hint: 'Un poco de cada uno de los 8 juegos.' },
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
        <div className="mx-auto max-w-2xl">
          <button
            type="button" onClick={() => onStart({ type, level })}
            className="btn-wall min-h-[52px] w-full rounded-btn px-4 text-lg font-bold"
          >
            Empezar
          </button>
        </div>
      </div>
    </main>
  )
}

export default PracticeMenuScreen
