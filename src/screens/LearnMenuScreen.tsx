import { TopBar } from '../components/identity/IdentityParts.tsx'
import { LESSONS } from '../logic/lessons.ts'
import { useProgress } from '../logic/questions/progress.ts'

// Lista de lecciones de "Aprender" (Fase 4, Paso 4). Cada lección muestra si ya la
// terminaste y con cuántos aciertos. La primera que falta lleva la etiqueta "Sigue aquí".

interface LearnMenuScreenProps {
  onOpen: (n: number) => void
  onBack: () => void
}

function LearnMenuScreen({ onOpen, onBack }: LearnMenuScreenProps) {
  const lessons = useProgress((s) => s.lessons)
  const finished = LESSONS.filter((l) => lessons[l.id]).length
  const nextUp = LESSONS.find((l) => !lessons[l.id])

  return (
    <main className="min-h-dvh bg-ground">
      <div className="sticky top-0 z-40"><TopBar title="Aprender" onBack={onBack} /></div>
      <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-5">
        <p className="text-[17px] leading-relaxed text-ink">
          {LESSONS.length} lecciones cortas, una tras otra. Cada una tiene un mapa, una explicación y 3 preguntas.
        </p>
        <p className="mt-1 text-sm text-muted">
          {finished === 0 ? 'Empieza por la primera.' : `Terminaste ${finished} de ${LESSONS.length}.`} Tu avance se guarda en este navegador.
        </p>
        <ol className="mt-4 flex flex-col gap-2">
          {LESSONS.map((l) => {
            const record = lessons[l.id]
            const isNext = nextUp?.id === l.id
            return (
              <li key={l.id}>
                <button
                  type="button" onClick={() => onOpen(l.number)}
                  className={`flex w-full items-center gap-3 rounded-card border-2 p-3 text-left ${
                    isNext ? 'border-wall bg-surface' : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-lg font-bold ${
                      record ? 'bg-ochre text-ink' : isNext ? 'bg-wall text-on-wall' : 'bg-sand text-muted'
                    }`}
                  >
                    {record ? '✓' : l.number}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-ink">{l.number}. {l.title}</span>
                      {isNext && <span className="rounded-btn bg-ochre px-2 py-0.5 text-xs font-bold text-ink">{finished === 0 ? 'Empieza aquí' : 'Sigue aquí'}</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-muted">{l.summary}</span>
                    {record && (
                      <span className="mt-0.5 block text-xs font-semibold text-ink-soft">
                        Terminada · mejor resultado: {record.bestCorrect} de {record.total}
                      </span>
                    )}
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
