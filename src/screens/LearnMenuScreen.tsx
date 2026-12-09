import { LessonThumb } from '../components/LessonThumb.tsx'
import { Guardian } from '../components/tour/Guardian.tsx'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { appModel } from '../logic/appModel.ts'
import { LESSONS, lessonMinutes } from '../logic/lessons.ts'
import { lessonState, useProgress } from '../logic/questions/progress.ts'

// Lista de lecciones de "Aprender" (Ajustes 2, Paso 5): un camino a lo largo de la muralla,
// con estaciones numeradas unidas por una línea. Cada estación tiene una miniatura de su mapa,
// el tiempo estimado y su estado (pendiente, siguiente o completada, con el mejor resultado).
// Arriba, "Continuar" lleva a la siguiente lección pendiente; debajo, el recorrido guiado
// con Balú (Fase 6), para hacerlo (o repetirlo) cuando quieras.

const model = appModel

interface LearnMenuScreenProps {
  onOpen: (n: number) => void
  onTour: () => void
  onBack: () => void
}

/** Alto del círculo de cada estación (px): la línea pasa por su centro. */
const STATION = 44

function LearnMenuScreen({ onOpen, onTour, onBack }: LearnMenuScreenProps) {
  const lessons = useProgress((s) => s.lessons)
  const toursDone = useProgress((s) => s.tour.finished)
  // Completada: con 2 de 3 o más. Con menos: "Para repasar" (no traba; "Continuar" sigue a la siguiente).
  const finished = LESSONS.filter((l) => lessonState(lessons[l.id]) === 'done').length
  const nextUp = LESSONS.find((l) => !lessons[l.id])
  const toReview = LESSONS.find((l) => lessonState(lessons[l.id]) === 'review')
  const firstVisit = LESSONS.every((l) => !lessons[l.id])
  const lower = (t: string) => t[0].toLowerCase() + t.slice(1)

  return (
    <main className="min-h-dvh bg-ground">
      <div className="sticky top-0 z-40"><TopBar title="Aprender" onBack={onBack} /></div>
      <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-5">
        <p className="text-[17px] leading-relaxed text-ink">
          {LESSONS.length} lecciones cortas, una tras otra. Cada una tiene un mapa, una explicación y 3 preguntas.
        </p>
        <p className="mt-1 text-sm text-muted">
          {firstVisit ? 'Empieza por la primera.' : `Completaste ${finished} de ${LESSONS.length}.`} Una lección queda completada con 2 de 3 aciertos o más. Tu avance se guarda en este navegador.
        </p>

        <button
          type="button" onClick={() => onOpen((nextUp ?? toReview ?? LESSONS[0]).number)}
          className="btn-wall mt-4 flex min-h-[56px] w-full items-center gap-3 rounded-btn px-4 text-left font-bold"
        >
          <span className="flex-1">
            {nextUp
              ? `${firstVisit ? 'Empezar' : 'Continuar'}: lección ${nextUp.number}, ${lower(nextUp.title)}`
              : toReview
                ? `Repasar: lección ${toReview.number}, ${lower(toReview.title)}`
                : `Completaste las ${LESSONS.length}. Repasar desde la lección 1`}
          </span>
          <span aria-hidden="true" className="text-xl">→</span>
        </button>

        <button
          type="button" onClick={onTour}
          className="mt-3 flex min-h-[56px] w-full items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 text-left text-ink hover:border-line-strong"
        >
          <Guardian pose="saluda" size={44} decorative />
          <span className="flex-1">
            <span className="block font-bold">Paseo guiado con Balú</span>
            <span className="block text-sm text-muted">
              {toursDone > 0 ? 'Haz otro paseo, desde otro lugar.' : 'Recorre el centro calle por calle, desde un lugar que ya conoces.'}
            </span>
          </span>
          <span aria-hidden="true" className="text-xl">→</span>
        </button>

        <ol className="mt-6" aria-label="Camino de las lecciones">
          {LESSONS.map((l, i) => {
            const record = lessons[l.id]
            const tried = lessonState(record)
            const state = tried !== 'untried' ? tried : nextUp?.id === l.id ? 'next' : 'pending'
            const last = i === LESSONS.length - 1
            return (
              <li key={l.id} className="relative grid grid-cols-[52px_minmax(0,1fr)] gap-2 pb-3">
                {/* La línea de la muralla, hasta la estación siguiente (llena si esta lección ya se hizo) */}
                {!last && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[23px] w-1.5 rounded-full ${record ? 'bg-wall' : 'bg-[repeating-linear-gradient(to_bottom,var(--color-line-strong)_0_8px,transparent_8px_14px)]'}`}
                    style={{ top: STATION / 2 + 10, height: '100%' }}
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-2.5 flex items-center justify-center rounded-full text-lg font-bold ${
                    state === 'done' ? 'bg-ochre text-ink'
                    : state === 'review' ? 'border-2 border-ochre bg-ochre-soft text-ink'
                    : state === 'next' ? 'bg-wall text-on-wall ring-4 ring-ochre/50'
                    : 'border-2 border-line-strong bg-surface text-muted'
                  }`}
                  style={{ width: STATION, height: STATION }}
                >
                  {l.number}
                  {state === 'done' && (
                    <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-ground bg-wall text-[11px] text-on-wall">✓</span>
                  )}
                </span>
                <button
                  type="button" onClick={() => onOpen(l.number)}
                  className={`flex w-full items-center gap-3 rounded-card border-2 p-3 text-left ${
                    state === 'next' ? 'border-wall bg-surface shadow-sm' : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <span className="rounded-btn bg-ground p-0.5"><LessonThumb model={model} lesson={l} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold leading-snug text-ink">{l.number}. {l.title}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-muted">{l.summary}</span>
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                      <span className="rounded-btn bg-sand px-2 py-0.5 text-ink-soft">⏱ {lessonMinutes(l)} min</span>
                      {state === 'done' && (
                        <span className="rounded-btn bg-ochre-soft px-2 py-0.5 text-ink">
                          Completada · {record!.bestCorrect}/{record!.total}
                        </span>
                      )}
                      {state === 'review' && (
                        <span className="rounded-btn border border-ochre px-2 py-0.5 text-ink">
                          Para repasar · {record!.bestCorrect}/{record!.total}
                        </span>
                      )}
                      {state === 'next' && <span className="rounded-btn bg-wall px-2 py-0.5 text-on-wall">{firstVisit ? 'Empieza aquí' : 'Siguiente'}</span>}
                      {state === 'pending' && <span className="rounded-btn border border-line px-2 py-0.5 text-muted">Pendiente</span>}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-xl text-wall">→</span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
    </main>
  )
}

export default LearnMenuScreen
