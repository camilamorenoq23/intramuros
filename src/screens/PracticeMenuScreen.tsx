import { useState } from 'react'
import { LEVEL_LABELS, type SessionConfig, type SessionLevel } from '../logic/questions/engine.ts'
import { QUESTION_TYPES, TYPE_DESCRIPTIONS, TYPE_LABELS } from '../logic/questions/types.ts'

// Menú de "Practicar" (Fase 3, Paso B): qué practicar (una ronda mezclada o un solo tipo)
// y con qué nivel. Al empezar se abre #practicar/<tipo>/<nivel>/<semilla>.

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
  const choices: { id: SessionConfig['type']; label: string; hint: string }[] = [
    { id: 'mezcla', label: 'Ronda mezclada', hint: 'Los 8 tipos de preguntas.' },
    ...QUESTION_TYPES.map((t) => ({ id: t, label: TYPE_LABELS[t], hint: TYPE_DESCRIPTIONS[t] })),
  ]

  return (
    <main className="min-h-dvh bg-[#f4ecdf]">
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-stone-300 bg-white px-2 py-1.5">
        <button type="button" onClick={onBack} aria-label="Volver a la portada" title="Volver a la portada" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
          ←
        </button>
        <h1 className="text-sm font-bold text-stone-800">Practicar</h1>
      </header>

      <div className="mx-auto w-full max-w-2xl px-4 pb-28 pt-5">
        <h2 className="font-bold text-stone-800">¿Qué quieres practicar?</h2>
        <p className="text-sm text-stone-600">Cada ronda tiene 10 preguntas.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Qué practicar">
          {choices.map((c) => (
            <button
              key={c.id} type="button" role="radio" aria-checked={type === c.id} onClick={() => setType(c.id)}
              className={`flex min-h-[64px] flex-col justify-center rounded-xl border-2 px-3 py-2 text-left ${
                type === c.id ? 'border-[#1f2d4d] bg-[#1f2d4d] text-white' : 'border-stone-300 bg-white text-stone-800 hover:border-stone-400'
              } ${c.id === 'mezcla' ? 'sm:col-span-2' : ''}`}
            >
              <span className="font-bold">{c.label}</span>
              <span className={`text-sm ${type === c.id ? 'text-white/80' : 'text-stone-600'}`}>{c.hint}</span>
            </button>
          ))}
        </div>

        <h2 className="mt-6 font-bold text-stone-800">Nivel</h2>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Nivel">
          {LEVELS.map((l) => (
            <button
              key={l.id} type="button" role="radio" aria-checked={level === l.id} onClick={() => setLevel(l.id)}
              className={`flex min-h-[56px] flex-col items-center justify-center rounded-xl border-2 px-2 ${
                level === l.id ? 'border-amber-700 bg-amber-600 text-white' : 'border-stone-300 bg-white text-stone-800 hover:border-stone-400'
              }`}
            >
              <span className="font-bold">{LEVEL_LABELS[l.id]}</span>
              <span className={`text-xs ${level === l.id ? 'text-white/85' : 'text-stone-500'}`}>{l.hint}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Botón para empezar, siempre a la vista */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-300 bg-white/95 p-3 backdrop-blur">
        <div className="mx-auto max-w-2xl">
          <button
            type="button" onClick={() => onStart({ type, level })}
            className="min-h-[52px] w-full rounded-xl bg-[#1f2d4d] px-4 text-lg font-semibold text-white hover:bg-[#2c3e66]"
          >
            Empezar
          </button>
        </div>
      </div>
    </main>
  )
}

export default PracticeMenuScreen
