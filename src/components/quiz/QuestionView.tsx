import { useState } from 'react'
import * as data from '../../data/index.ts'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import type { MapTarget } from '../../logic/explore.ts'
import { answerText } from '../../logic/questions/answers.ts'
import { isCorrect, questionPoints } from '../../logic/questions/engine.ts'
import { DIFFICULTY_LABELS, TYPE_LABELS, type Answer, type Question, type QuizContext } from '../../logic/questions/types.ts'
import { WIDE_SCREEN, useMediaQuery } from '../useMediaQuery.ts'
import LadderList from './LadderList.tsx'
import { Mark } from './Mark.tsx'
import QuizMap from './QuizMap.tsx'

// Una pregunta de la ronda (Fase 3, Paso B): el mapa, el enunciado, la forma de responder
// (elegir, verdadero/falso, ordenar o tocar el mapa), las pistas del Detective y, al
// comprobar, si estuvo bien, la explicación y la respuesta resaltada en el mapa.

export interface QuestionResult {
  answer: Answer
  correct: boolean
  points: number
  ms: number
  cluesSeen?: number
}

interface QuestionViewProps {
  q: Question
  ctx: QuizContext
  model: CityMapModel
  /** Número de la pregunta y total de la ronda. */
  current: number
  total: number
  onAnswered: (result: QuestionResult) => void
  onNext: () => void
  onExit: () => void
}

const ACCEPT_TEXT = {
  corner: { ask: '👆 Toca una esquina en el mapa.', chosen: '📍 Elegiste una esquina. Si quieres cambiarla, toca otra.' },
  street: { ask: '👆 Toca una calle en el mapa.', chosen: '📍 Elegiste una calle. Si quieres cambiarla, toca otra.' },
  block: { ask: '👆 Toca una manzana en el mapa.', chosen: '📍 Elegiste una manzana. Si quieres cambiarla, toca otra.' },
} as const

function QuestionView({ q, ctx, model, current, total, onAnswered, onNext, onExit }: QuestionViewProps) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const body = q.body
  // Cuándo apareció la pregunta (para medir cuánto tardaste).
  const [started] = useState(() => performance.now())
  const [choice, setChoice] = useState<string | boolean | null>(null)
  const [order, setOrder] = useState<string[]>(() => (body.mode === 'order' ? body.items.map((i) => i.id) : []))
  const [tapped, setTapped] = useState<{ target: MapTarget; at: Pt } | null>(null)
  const [cluesShown, setCluesShown] = useState(1)
  const [result, setResult] = useState<QuestionResult | null>(null)
  const checked = result !== null

  const answer: Answer | null =
    body.mode === 'order' ? order : body.mode === 'map' ? (tapped?.target ?? null) : choice
  const ready = answer !== null

  const check = () => {
    if (!ready || checked) return
    const correct = isCorrect(q, answer)
    const cluesSeen = q.clues ? cluesShown : undefined
    const r = { answer, correct, points: questionPoints(q, correct, cluesSeen), ms: performance.now() - started, cluesSeen }
    setResult(r)
    onAnswered(r)
  }

  // ── El mapa ──
  // Mientras respondes, lo que diga la pregunta; al comprobar, todo se ve y se resalta la respuesta.
  const spec = q.map
  const showMap = !!spec || checked
  const perspective = spec?.perspective ?? 'north'
  const highlights = checked ? q.reveal : spec?.highlight ? [spec.highlight] : []
  const entryName = perspective.startsWith('entry:') ? data.entries.find((e) => `entry:${e.id}` === perspective)?.name : undefined
  // Portadas que menciona la pregunta (la de la perspectiva y las que se nombran en el texto, por
  // ejemplo "más cercana a la Av. Moche" o "hacia el lado de Mansiche"): se resaltan en el mapa.
  const texts = [q.prompt, q.hint ?? '', ...(q.clues?.slice(0, checked ? q.clues.length : cluesShown) ?? [])].join(' ')
  const focusEntries = data.entries
    .filter((e) => `entry:${e.id}` === perspective || texts.includes(e.name.replace(/^(Av|Jr)\.\s*/, '')))
    .map((e) => e.id)

  // ── Etiquetas pequeñas: cómo se ve el mapa mientras respondes ──
  const tags: string[] = []
  if (spec && !checked) {
    if (entryName) tags.push(`🧭 Mapa entrando por ${entryName}`)
    if (!spec.names) tags.push('Sin nombres de calles')
    if (!spec.places) tags.push('Sin íconos')
  }

  const pointsIfNow = q.clues ? questionPoints(q, true, cluesShown) : 1

  const panel = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-900">{TYPE_LABELS[q.type]}</span>
        <span className="rounded-full bg-stone-100 px-2.5 py-1 text-stone-700">{DIFFICULTY_LABELS[q.difficulty]}</span>
      </div>
      <h2 className="text-lg font-bold leading-snug text-stone-900">{q.prompt}</h2>
      {tags.length > 0 && (
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-xs text-stone-600">{t}</span>
          ))}
        </div>
      )}
      {q.hint && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">💡 {q.hint}</p>}

      {/* Detective: las pistas aparecen una por una */}
      {q.clues && (
        <div className="rounded-xl border border-stone-200 p-3">
          <ol className="flex flex-col gap-1.5 text-sm text-stone-800">
            {q.clues.slice(0, checked ? q.clues.length : cluesShown).map((clue, i) => (
              <li key={clue} className={`flex gap-2 ${i >= cluesShown ? 'text-stone-400' : ''}`}>
                <span className="font-bold text-amber-700">{i + 1}.</span> {clue}
              </li>
            ))}
          </ol>
          {!checked && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-stone-600">
                Si aciertas ahora: +{pointsIfNow} {pointsIfNow === 1 ? 'punto' : 'puntos'}
              </span>
              {cluesShown < q.clues.length && (
                <button type="button" onClick={() => setCluesShown(cluesShown + 1)} className="min-h-[40px] rounded-lg border-2 border-amber-600 px-3 text-sm font-semibold text-amber-800 hover:bg-amber-50">
                  Ver otra pista ({q.clues.length - cluesShown} más)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {body.mode === 'choice' && (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Opciones">
          {body.options.map((o) => (
            <OptionButton
              key={o.id} label={o.label} selected={choice === o.id} disabled={checked}
              state={checked ? (o.id === body.answer ? 'right' : o.id === choice ? 'wrong' : 'idle') : 'idle'}
              onClick={() => setChoice(o.id)}
            />
          ))}
        </div>
      )}
      {body.mode === 'truefalse' && (
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Verdadero o falso">
          {[true, false].map((v) => (
            <OptionButton
              key={String(v)} label={v ? 'Verdadero' : 'Falso'} selected={choice === v} disabled={checked}
              state={checked ? (v === body.answer ? 'right' : v === choice ? 'wrong' : 'idle') : 'idle'}
              onClick={() => setChoice(v)}
            />
          ))}
        </div>
      )}
      {body.mode === 'order' && (
        <LadderList items={body.items} order={order} onChange={setOrder} ends={body.ends} answer={checked ? body.answer : undefined} />
      )}
      {body.mode === 'map' && !checked && (
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-stone-600">
          {tapped ? ACCEPT_TEXT[body.accept].chosen : ACCEPT_TEXT[body.accept].ask} Puedes acercar y girar el mapa con los dedos.
        </p>
      )}

      {result && (
        <div className={`rounded-xl border-2 p-3 text-sm ${result.correct ? 'border-emerald-600 bg-emerald-50' : 'border-rose-400 bg-rose-50'}`} role="status">
          <p className={`flex items-center gap-1.5 text-base font-bold ${result.correct ? 'text-emerald-800' : 'text-rose-800'}`}>
            <Mark ok={result.correct} className="h-5 w-5" /> {result.correct ? '¡Correcto!' : 'No era así'}
            {result.correct && <span className="ml-auto text-sm font-semibold">+{result.points} {result.points === 1 ? 'punto' : 'puntos'}</span>}
          </p>
          {!result.correct && body.mode !== 'order' && (
            <p className="mt-1 text-stone-700">
              Respondiste: {answerText(ctx, q, result.answer)}. {body.mode === 'map' ? 'En el mapa está resaltada la respuesta correcta.' : `Era: ${answerText(ctx, q, body.answer)}.`}
            </p>
          )}
          <p className="mt-1 text-stone-700">{q.explanation}</p>
        </div>
      )}
    </div>
  )

  // El botón queda siempre a la vista, abajo del panel.
  const action = (
    <div className="border-t border-stone-200 bg-white p-3">
      <button
        type="button" disabled={!checked && !ready}
        onClick={checked ? onNext : check}
        className="min-h-[48px] w-full rounded-xl bg-[#1f2d4d] px-4 font-semibold text-white hover:bg-[#2c3e66] disabled:bg-stone-300"
      >
        {checked ? (current === total ? 'Ver el resumen →' : 'Siguiente →') : 'Comprobar'}
      </button>
    </div>
  )

  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <QuizHeader current={current} total={total} onExit={onExit} />
      <div className={`flex min-h-0 flex-1 ${wide ? 'flex-row' : 'flex-col'}`}>
        {showMap && (
          <section className={`min-h-[200px] flex-1 ${wide ? 'order-2' : ''}`} aria-label="Mapa">
            <QuizMap
              key={`${q.id}-${checked}`}
              model={model} perspective={perspective}
              names={checked || !!spec?.names} places={checked || !!spec?.places}
              onlyNames={checked && body.mode === 'order' ? body.answer : undefined}
              selection={!checked ? (tapped?.target ?? null) : null}
              highlights={highlights} focusEntries={focusEntries}
              missedAt={result && !result.correct && body.mode === 'map' ? tapped?.at : null}
              accept={body.mode === 'map' && !checked ? body.accept : undefined}
              onTap={(target, at) => setTapped({ target, at })}
            />
          </section>
        )}
        <section
          aria-label="Pregunta"
          className={`flex flex-col bg-white ${
            !showMap
              ? 'mx-auto my-0 w-full max-w-xl flex-1 sm:my-6 sm:flex-none sm:rounded-2xl sm:border sm:border-stone-300 sm:shadow-sm'
              : wide
                ? 'order-1 w-[400px] shrink-0 border-r border-stone-300'
                : 'max-h-[64%] shrink-0 rounded-t-2xl border-t border-stone-300 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]'
          }`}
        >
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
          {action}
        </section>
      </div>
    </main>
  )
}

/** Un botón de opción: neutro, elegido, o (al comprobar) correcto / equivocado. */
function OptionButton({ label, selected, disabled, state, onClick }: { label: string; selected: boolean; disabled: boolean; state: 'idle' | 'right' | 'wrong'; onClick: () => void }) {
  const tone =
    state === 'right' ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
    : state === 'wrong' ? 'border-rose-500 bg-rose-50 text-rose-900'
    : selected ? 'border-[#1f2d4d] bg-[#1f2d4d] text-white'
    : 'border-stone-300 bg-white text-stone-800 hover:border-stone-400'
  return (
    <button
      type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onClick}
      className={`flex min-h-[48px] items-center gap-2 rounded-xl border-2 px-3 text-left font-semibold ${tone}`}
    >
      <span className="flex-1">{label}</span>
      {state !== 'idle' && <Mark ok={state === 'right'} className="h-5 w-5" />}
    </button>
  )
}

/** Barra de arriba: salir, "Pregunta X de 10" y una barra de avance. */
export function QuizHeader({ current, total, onExit }: { current: number; total: number; onExit: () => void }) {
  return (
    <header className="relative z-40 flex items-center gap-3 border-b border-stone-300 bg-white px-2 py-1.5">
      <button type="button" onClick={onExit} aria-label="Salir de la ronda" title="Salir de la ronda" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
        ✕
      </button>
      <div className="flex-1">
        <p className="text-xs font-semibold text-stone-600">Pregunta {current} de {total}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-200" role="progressbar" aria-label="Avance de la ronda" aria-valuemin={0} aria-valuemax={total} aria-valuenow={current - 1}>
          <div className="h-full rounded-full bg-amber-600" style={{ width: `${((current - 1) / total) * 100}%` }} />
        </div>
      </div>
    </header>
  )
}

export default QuestionView
