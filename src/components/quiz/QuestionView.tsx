import { useState } from 'react'
// Sin los accesos de solo Explorar (la Av. Moche): ver EXPLORE_ONLY_ACCESSES.
import { guidedData as data, guidedPerspective } from '../../logic/appModel.ts'
import type { CityMapModel, Pt } from '../../logic/cityMap.ts'
import type { MapTarget } from '../../logic/explore.ts'
import { answerText } from '../../logic/questions/answers.ts'
import { isCorrect, questionPoints } from '../../logic/questions/engine.ts'
import { DIFFICULTY_LABELS, TYPE_LABELS, type Answer, type Question, type QuizContext } from '../../logic/questions/types.ts'
import type { PerspectiveId } from '../../logic/perspective.ts'
import { placePhoto } from '../../logic/placePhotos.ts'
import { useSettings } from '../../logic/settingsStore.ts'
import { TopBar } from '../identity/IdentityParts.tsx'
import { SideColumn, SplitSheet } from '../PanelParts.tsx'
import { PhotoCredit, PhotoImage } from '../PlaceCardParts.tsx'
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
  /** En una lección: se ven también los accesos y los puntos de referencia, y cambian los textos. */
  lesson?: boolean
  /**
   * Pregunta de prueba de Practicar ("Probar 1 pregunta", Ajustes 2, Paso 6): otro título
   * arriba, otro botón al final y otra forma de salir.
   */
  trial?: { title: string; finishLabel: string; exitLabel: string }
}

const ACCEPT_TEXT = {
  corner: { ask: '👆 Toca una esquina en el mapa.', chosen: '📍 Elegiste una esquina. Si quieres cambiarla, toca otra.' },
  street: { ask: '👆 Toca una calle en el mapa.', chosen: '📍 Elegiste una calle. Si quieres cambiarla, toca otra.' },
  block: { ask: '👆 Toca una manzana en el mapa.', chosen: '📍 Elegiste una manzana. Si quieres cambiarla, toca otra.' },
} as const

function QuestionView({ q, ctx, model, current, total, onAnswered, onNext, onExit, lesson = false, trial }: QuestionViewProps) {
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
  // Panel plegable (Ajustes 2, Paso 2): abierto en la compu; en el celular, a media altura.
  const [open, setOpen] = useState(true)
  const [sheet, setSheet] = useState(1)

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
  // La vista de la pregunta. En una lección (Ajustes 2, Paso 3), el mapa empieza con la perspectiva
  // elegida en Explorar, salvo que la pregunta dependa de una entrada (Brújula, Escalera difícil),
  // y la persona puede girarlo; si lo gira, aparece "Volver a la vista de la pregunta".
  const [home] = useState<PerspectiveId>(() =>
    lesson && !spec?.fixedView ? guidedPerspective(useSettings.getState().perspective) : (spec?.perspective ?? 'north'),
  )
  const [perspective, setPerspective] = useState<PerspectiveId>(home)
  const freeRotation = useSettings((s) => s.freeRotation)
  const highlights = checked ? q.reveal : spec?.highlight ? [spec.highlight] : []
  const entryName = perspective.startsWith('entry:') ? data.entries.find((e) => `entry:${e.id}` === perspective)?.name : undefined
  // Portadas que menciona la pregunta (la de la perspectiva y las que se nombran en el texto, por
  // ejemplo "más cercana al lado de Atahualpa" o "hacia el lado de Mansiche"): se resaltan en el mapa
  // con su nombre. Las demás se ven atenuadas y sin nombre. Al comprobar, cuenta también la explicación.
  const texts = [q.prompt, q.hint ?? '', checked ? q.explanation : '', ...(q.clues?.slice(0, checked ? q.clues.length : cluesShown) ?? [])].join(' ')
  const focusEntries = [...data.entries, ...data.accesses]
    .filter((e) => `entry:${e.id}` === perspective || texts.includes(e.name.replace(/^(Av|Jr)\.\s*/, '')))
    .map((e) => e.id)

  // ── Etiquetas pequeñas: cómo se ve el mapa mientras respondes ──
  const tags: string[] = []
  if (spec && !checked) {
    // (En las lecciones, el botón de perspectiva del mapa ya dice desde dónde se mira.)
    if (entryName && !lesson) tags.push(`🧭 Mapa entrando por ${entryName}`)
    if (!spec.names) tags.push('Sin nombres de calles')
    if (!spec.places) tags.push('Sin íconos')
  }

  const pointsIfNow = q.clues ? questionPoints(q, true, cluesShown) : 1
  const photo = q.photo ? placePhoto(q.photo, data.landmarks.find((l) => l.id === q.photo)) : undefined

  const panel = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
        <span className="rounded-btn bg-almagre-soft px-2.5 py-1 text-almagre">{TYPE_LABELS[q.type]}</span>
        <span className="rounded-btn bg-sand px-2.5 py-1 text-ink-soft">{DIFFICULTY_LABELS[q.difficulty]}</span>
      </div>
      <h2 className="text-lg font-bold leading-snug text-ink">{q.prompt}</h2>
      {tags.length > 0 && (
        <div className="-mt-1 flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <span key={t} className="rounded-btn border border-line-soft bg-ground px-2 py-0.5 text-xs text-muted">{t}</span>
          ))}
        </div>
      )}
      {q.hint && <p className="rounded-btn bg-ochre-soft px-3 py-2 text-sm text-ink">💡 {q.hint}</p>}

      {/* Reconócelo por la foto: la foto (sin el nombre del lugar) y su crédito debajo */}
      {photo && (
        <figure className="flex flex-col gap-1.5">
          <PhotoImage photo={photo} alt="Foto del lugar de la pregunta" eager maxHeight="38vh" className="rounded-card" />
          <figcaption><PhotoCredit photo={photo} /></figcaption>
        </figure>
      )}

      {/* Detective: las pistas aparecen una por una */}
      {q.clues && (
        <div className="rounded-card border border-line-soft p-3">
          <ol className="flex flex-col gap-1.5 text-sm text-ink">
            {q.clues.slice(0, checked ? q.clues.length : cluesShown).map((clue, i) => (
              <li key={clue} className={`flex gap-2 ${i >= cluesShown ? 'text-faint' : ''}`}>
                <span className="font-bold text-almagre">{i + 1}.</span> {clue}
              </li>
            ))}
          </ol>
          {!checked && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">
                Si aciertas ahora: +{pointsIfNow} {pointsIfNow === 1 ? 'punto' : 'puntos'}
              </span>
              {cluesShown < q.clues.length && (
                <button type="button" onClick={() => setCluesShown(cluesShown + 1)} className="min-h-[40px] rounded-btn border-2 border-almagre px-3 text-sm font-semibold text-almagre hover:bg-ochre-soft">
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
        <p className="rounded-card bg-ground p-3 text-sm text-muted">
          {tapped ? ACCEPT_TEXT[body.accept].chosen : ACCEPT_TEXT[body.accept].ask} Puedes acercar y girar el mapa con los dedos.
        </p>
      )}

      {result && (
        <div className={`rounded-card border-2 p-3 text-sm ${result.correct ? 'border-emerald-600 bg-emerald-50' : 'border-rose-400 bg-rose-50'}`} role="status">
          <p className={`flex items-center gap-1.5 text-base font-bold ${result.correct ? 'text-emerald-800' : 'text-rose-800'}`}>
            <Mark ok={result.correct} className="h-5 w-5" /> {result.correct ? '¡Correcto!' : 'No era así'}
            {result.correct && <span className="ml-auto text-sm font-semibold">+{result.points} {result.points === 1 ? 'punto' : 'puntos'}</span>}
          </p>
          {!result.correct && body.mode !== 'order' && (
            <p className="mt-1 text-ink-soft">
              Respondiste: {answerText(ctx, q, result.answer)}. {body.mode === 'map' ? 'En el mapa está resaltada la respuesta correcta.' : `Era: ${answerText(ctx, q, body.answer)}.`}
            </p>
          )}
          <p className="mt-1 text-ink-soft">{q.explanation}</p>
        </div>
      )}
    </div>
  )

  // El botón queda siempre a la vista, abajo del panel.
  const action = (
    <div className="border-t border-line-soft bg-white p-3">
      <button
        type="button" disabled={!checked && !ready}
        onClick={checked ? onNext : check}
        className="btn-wall min-h-[48px] w-full rounded-btn px-4 font-bold"
      >
        {checked ? (current === total ? (trial ? trial.finishLabel : lesson ? 'Terminar la lección →' : 'Ver el resumen →') : 'Siguiente →') : 'Comprobar'}
      </button>
    </div>
  )

  const map = showMap && (
    <section className="relative min-h-0 min-w-0 flex-1" aria-label="Mapa">
      <QuizMap
        key={`${q.id}-${checked}`}
        model={model} perspective={perspective} freeRotation={home === 'free' ? freeRotation : 0}
        names={checked || !!spec?.names} places={checked || !!spec?.places}
        onlyNames={checked && body.mode === 'order' ? body.answer : undefined}
        selection={!checked ? (tapped?.target ?? null) : null}
        highlights={highlights} focusEntries={focusEntries}
        missedAt={result && !result.correct && body.mode === 'map' ? tapped?.at : null}
        accept={body.mode === 'map' && !checked ? body.accept : undefined}
        onTap={(target, at) => {
          setTapped({ target, at })
          // Al tocar algo, el panel se abre solo (para ver lo elegido y el botón).
          if (wide) setOpen(true)
          else if (sheet === 0) setSheet(1)
        }}
        // En Practicar difícil se esconden los puntos de referencia; en las lecciones, siempre se ven.
        references={lesson || q.difficulty !== 'dificil'}
        accesses={lesson}
        leftTab={wide}
        controls={lesson ? { onPerspective: setPerspective, home } : undefined}
      />
    </section>
  )

  return (
    <main className="flex h-dvh flex-col bg-ground">
      <QuizHeader current={current} total={total} onExit={onExit} exitLabel={trial?.exitLabel ?? (lesson ? 'Salir de la lección' : undefined)} title={trial?.title} />
      {!showMap ? (
        // Sin mapa: la pregunta en una tarjeta centrada.
        <section
          aria-label="Pregunta"
          className="mx-auto my-0 flex w-full max-w-xl flex-1 flex-col bg-white sm:my-6 sm:flex-none sm:rounded-card sm:border sm:border-line sm:shadow-sm"
        >
          <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
          {action}
        </section>
      ) : wide ? (
        <div className="flex min-h-0 flex-1">
          <SideColumn open={open} onToggle={() => setOpen(!open)} width={400} label="Pregunta">
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
            {action}
          </SideColumn>
          {map}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {map}
          <SplitSheet index={sheet} onIndexChange={setSheet} minHeight={150} label="Pregunta" footer={action}>
            <div className="px-4 pb-4">{panel}</div>
          </SplitSheet>
        </div>
      )}
    </main>
  )
}

/** Un botón de opción: neutro, elegido, o (al comprobar) correcto / equivocado. */
function OptionButton({ label, selected, disabled, state, onClick }: { label: string; selected: boolean; disabled: boolean; state: 'idle' | 'right' | 'wrong'; onClick: () => void }) {
  const tone =
    state === 'right' ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
    : state === 'wrong' ? 'border-rose-500 bg-rose-50 text-rose-900'
    : selected ? 'border-wall bg-wall text-on-wall'
    : 'border-line bg-white text-ink hover:border-line-strong'
  return (
    <button
      type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onClick}
      className={`flex min-h-[48px] items-center gap-2 rounded-card border-2 px-3 text-left font-semibold ${tone}`}
    >
      <span className="flex-1">{label}</span>
      {state !== 'idle' && <Mark ok={state === 'right'} className="h-5 w-5" />}
    </button>
  )
}

/** Barra de arriba: salir, "Pregunta X de 10" y una barra de avance. */
export function QuizHeader({ current, total, onExit, exitLabel = 'Salir de la ronda', title }: { current: number; total: number; onExit: () => void; exitLabel?: string; title?: string }) {
  if (title) {
    return (
      <TopBar onBack={onExit} backLabel={exitLabel} backIcon="✕">
        <p className="mr-2 flex-1 text-sm font-bold">{title}</p>
      </TopBar>
    )
  }
  return (
    <TopBar onBack={onExit} backLabel={exitLabel} backIcon="✕">
      <div className="mr-2 flex-1">
        <p className="text-xs font-bold">Pregunta {current} de {total}</p>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label="Avance de la ronda" aria-valuemin={0} aria-valuemax={total} aria-valuenow={current - 1}>
          <div className="h-full rounded-full bg-ochre" style={{ width: `${((current - 1) / total) * 100}%` }} />
        </div>
      </div>
    </TopBar>
  )
}

export default QuestionView
