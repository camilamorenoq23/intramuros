import { useState } from 'react'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { SideColumn, SplitSheet } from '../components/PanelParts.tsx'
import { Mark } from '../components/quiz/Mark.tsx'
import QuestionView, { type QuestionResult } from '../components/quiz/QuestionView.tsx'
import QuizMap from '../components/quiz/QuizMap.tsx'
import { WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import { appModel, guidedPerspective, quizCtx } from '../logic/appModel.ts'
import { boldParts, LESSONS, type Lesson } from '../logic/lessons.ts'
import { lessonQuestions } from '../logic/lessonQuestions.ts'
import { lessonPassed, lessonState, makeAttempt, useProgress, type LessonRecordV2, type LessonState } from '../logic/questions/progress.ts'
import { useSettings } from '../logic/settingsStore.ts'
import type { Question } from '../logic/questions/types.ts'

// Una lección de "Aprender" (Fase 4, Paso 4), en 3 momentos:
// 1. Leer: el mapa resalta el tema y un texto corto lo explica.
// 2. Responder 3 preguntas de ese tema (las mismas pantallas de Practicar).
// 3. Terminar: cuántas acertaste y el camino a la lección siguiente.
// Al terminar, la lección queda marcada en el progreso (intramuros-progreso, versión 2).

const model = appModel
const ctx = quizCtx

/** Las preguntas cambian cada vez que haces la lección. */
const newQuestions = (lesson: Lesson) => lessonQuestions(ctx, lesson, Math.floor(Math.random() * 1e6))
const newSessionId = (lesson: Lesson) => `leccion-${lesson.id}-${Date.now().toString(36)}`

type Stage = { step: 'read' } | { step: 'question'; index: number } | { step: 'done' }

interface LessonScreenProps {
  lesson: Lesson
  /** Volver a la lista de lecciones. */
  onExit: () => void
  /** Abrir otra lección (por número). */
  onOpen: (n: number) => void
  onPractice: () => void
}

function LessonScreen({ lesson, onExit, onOpen, onPractice }: LessonScreenProps) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const [questions, setQuestions] = useState<Question[]>(() => newQuestions(lesson))
  const [sessionId, setSessionId] = useState(() => newSessionId(lesson))
  const [stage, setStage] = useState<Stage>({ step: 'read' })
  const [results, setResults] = useState<boolean[]>([])
  // Panel plegable (Ajustes 2, Paso 2): abierto en la compu; en el celular, a media altura.
  const [open, setOpen] = useState(true)
  const [sheet, setSheet] = useState(1)
  // El mapa empieza con la perspectiva elegida en Explorar (o "Norte arriba") y se puede girar
  // (Ajustes 2, Paso 3). Lo que elijas aquí también queda como tu última perspectiva.
  const perspective = guidedPerspective(useSettings((s) => s.perspective))
  const freeRotation = useSettings((s) => s.freeRotation)
  const setPerspective = useSettings((s) => s.setPerspective)
  /** Repetir la lección: otras 3 preguntas del mismo tema. */
  const restart = () => {
    setQuestions(newQuestions(lesson))
    setSessionId(newSessionId(lesson))
    setResults([])
    setStage({ step: 'read' })
  }
  const addAttempt = useProgress((s) => s.addAttempt)
  const finishLesson = useProgress((s) => s.finishLesson)
  const done = useProgress((s) => s.lessons)

  const next = LESSONS.find((l) => l.number === lesson.number + 1)

  // ── 2. Las preguntas ──
  if (stage.step === 'question') {
    const q = questions[stage.index]
    const onAnswered = (r: QuestionResult) => {
      addAttempt(makeAttempt(q, r.answer, r.correct, { sessionId, ms: r.ms, cluesSeen: r.cluesSeen }))
      setResults([...results, r.correct])
    }
    const onNext = () => {
      if (stage.index + 1 < questions.length) return setStage({ step: 'question', index: stage.index + 1 })
      finishLesson(lesson.id, results.filter(Boolean).length, questions.length)
      setStage({ step: 'done' })
    }
    return (
      <QuestionView
        key={`${sessionId}-${stage.index}`} lesson
        q={q} ctx={ctx} model={model} current={stage.index + 1} total={questions.length}
        onAnswered={onAnswered} onNext={onNext} onExit={onExit}
      />
    )
  }

  // ── 3. Lección terminada ──
  if (stage.step === 'done') {
    const correct = results.filter(Boolean).length
    return (
      <main className="flex min-h-dvh flex-col bg-ground">
        <TopBar title="Aprender" onBack={onExit} backLabel="Volver a las lecciones" />
        <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
          <LessonSteps current={lesson.number} done={done} />
          <section className="rounded-card border border-line bg-surface p-5 text-ink">
            <p className="text-sm font-bold text-almagre">
              Lección {lesson.number} de {LESSONS.length}: {lessonPassed(correct, questions.length) ? 'completada' : 'para repasar'}
            </p>
            <h2 className="title-display mt-1 text-[24px]">{lesson.title}</h2>
            <p className="mt-3 text-lg">
              Acertaste <b>{correct} de {questions.length}</b> preguntas.
            </p>
            <ul className="mt-2 flex gap-2" aria-label="Resultado de cada pregunta">
              {results.map((ok, i) => (
                <li key={i} className={`flex h-9 w-9 items-center justify-center rounded-full text-white ${ok ? 'bg-emerald-600' : 'bg-rose-500'}`}>
                  <Mark ok={ok} className="h-5 w-5" />
                  <span className="sr-only">Pregunta {i + 1}: {ok ? 'correcta' : 'incorrecta'}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-muted">
              {correct === questions.length
                ? '¡Muy bien! Ya puedes pasar a la siguiente.'
                : lessonPassed(correct, questions.length)
                  ? 'Puedes repetir la lección para afianzarla: las preguntas cambian cada vez.'
                  : 'Queda para repasar: se completa con 2 de 3 aciertos. Puedes repetirla ahora (las preguntas cambian) o seguir con la siguiente y volver después.'}
            </p>
          </section>
          <div className="flex flex-col gap-2">
            {next ? (
              <button type="button" onClick={() => onOpen(next.number)} className="btn-wall min-h-[52px] rounded-btn px-4 text-left font-bold">
                Siguiente: lección {next.number}, {lowerFirst(next.title)} →
              </button>
            ) : (
              <button type="button" onClick={onPractice} className="btn-wall min-h-[52px] rounded-btn px-4 font-bold">
                Terminaste las {LESSONS.length} lecciones. Ir a Practicar →
              </button>
            )}
            <button type="button" onClick={restart} className="min-h-[48px] rounded-btn border-2 border-wall bg-surface px-4 font-semibold text-wall hover:bg-sand">
              Repetir esta lección
            </button>
            <button type="button" onClick={onExit} className="min-h-[48px] rounded-btn px-4 font-semibold text-muted underline">
              Ver todas las lecciones
            </button>
          </div>
        </div>
      </main>
    )
  }

  // ── 1. Leer ──
  const m = lesson.map
  const map = (
    <section className="relative min-h-0 min-w-0 flex-1" aria-label="Mapa">
      <QuizMap
        model={model} perspective={perspective} freeRotation={freeRotation}
        names={m.names} places={m.places} onlyNames={m.onlyNames}
        selection={null} highlights={m.highlights}
        focusEntries={m.focusEntries === 'all' ? undefined : (m.focusEntries ?? (perspective.startsWith('entry:') ? [perspective.slice(6)] : []))}
        accesses references traffic={!!m.traffic} leftTab={wide}
        controls={{ onPerspective: setPerspective }}
      />
    </section>
  )
  const text = (
    <article className="flex flex-col gap-3 px-4 pb-4 pt-3 text-[16px] leading-relaxed text-ink">
      <p className="text-sm font-bold text-almagre">Lección {lesson.number} de {LESSONS.length}</p>
      <h2 className="title-display text-[24px] leading-tight">{lesson.title}</h2>
      {lesson.paragraphs.map((p) => (
        <p key={p}>
          {boldParts(p).map((part, i) => (part.bold ? <b key={i}>{part.text}</b> : <span key={i}>{part.text}</span>))}
        </p>
      ))}
    </article>
  )
  const action = (
    <div className="shrink-0 border-t border-line-soft bg-surface p-3">
      <button
        type="button" disabled={questions.length === 0}
        onClick={() => setStage({ step: 'question', index: 0 })}
        className="btn-wall min-h-[48px] w-full rounded-btn px-4 font-bold"
      >
        Siguiente: {questions.length} preguntas →
      </button>
    </div>
  )
  return (
    <main className="flex h-dvh flex-col bg-ground">
      <TopBar title="Aprender" onBack={onExit} backLabel="Volver a las lecciones" />
      {wide ? (
        <div className="flex min-h-0 flex-1">
          <SideColumn open={open} onToggle={() => setOpen(!open)} width={440} label="Lección">
            <LessonSteps current={lesson.number} done={done} className="px-4 pt-3" />
            <div className="min-h-0 flex-1 overflow-y-auto">{text}</div>
            {action}
          </SideColumn>
          {map}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {map}
          <SplitSheet index={sheet} onIndexChange={setSheet} minHeight={150} label="Lección" footer={action}>
            <LessonSteps current={lesson.number} done={done} className="px-4" />
            {text}
          </SplitSheet>
        </div>
      )}
    </main>
  )
}

const STATE_NOTE: Record<LessonState, string> = { done: ' (completada)', review: ' (para repasar)', untried: '' }
const STATE_BAR: Record<LessonState, string> = { done: 'bg-ochre', review: 'bg-ochre-soft', untried: 'bg-line-soft' }

/** Barra de las lecciones: la actual en almagre, las completadas en ocre, las para repasar en ocre claro. */
export function LessonSteps({ current, done, className = '' }: { current: number; done: Record<string, LessonRecordV2 | undefined>; className?: string }) {
  return (
    <ol className={`flex items-center gap-1.5 ${className}`} aria-label={`Lección ${current} de ${LESSONS.length}`}>
      {LESSONS.map((l) => (
        <li
          key={l.id} title={`${l.number}. ${l.title}${STATE_NOTE[lessonState(done[l.id])]}`}
          className={`h-2 flex-1 rounded-full ${l.number === current ? 'bg-almagre' : STATE_BAR[lessonState(done[l.id])]}`}
        />
      ))}
    </ol>
  )
}

const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1)

export default LessonScreen
