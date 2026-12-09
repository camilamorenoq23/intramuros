import { useMemo, useState, type ReactNode } from 'react'
import * as data from '../data/index.ts'
import type { ImageSide } from '../data/types.ts'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { SideColumn, SplitSheet } from '../components/PanelParts.tsx'
import QuestionView, { type QuestionResult } from '../components/quiz/QuestionView.tsx'
import QuizMap from '../components/quiz/QuizMap.tsx'
import { GUARDIAN_NAME, Guardian, SpeechBubble, type GuardianPose } from '../components/tour/Guardian.tsx'
import TourMap from '../components/tour/TourMap.tsx'
import { WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import { appModel, quizCtx } from '../logic/appModel.ts'
import { lessonByNumber } from '../logic/lessons.ts'
import { photoFrame, placePhoto } from '../logic/placePhotos.ts'
import { makeAttempt, useProgress } from '../logic/questions/progress.ts'
import type { Question } from '../logic/questions/types.ts'
import { buildTour, legSeen, tourQuestion, tourSeed, TOUR_GRID, type Tour } from '../logic/tour.ts'

// RECORRIDO GUIADO (Fase 6, Paso B): "Un paseo desde tu lugar", con Balú, el Guardián de la muralla.
// #recorrido. En 5 momentos:
// 1. Las 4 caras de la muralla (unos 30 segundos; se puede saltar).
// 2. ¿Qué lugares conoces? (12 fotos, "No conozco ninguno" y "Ya conozco el centro").
// 3. El paseo: un tramo (una calle) por pantalla, como un GPS; el mapa gira para que avances hacia arriba.
// 4. Una mini pregunta cada 2 paradas (las mismas pantallas de las lecciones).
// 5. El final: las calles y los lugares que viste quedan guardados, y "¿Seguimos con la Lección 1?".
// El cálculo del paseo está en src/logic/tour.ts.

type Stage =
  | { step: 'intro'; n: number }
  | { step: 'known' }
  | { step: 'walk'; leg: number; run: number }
  | { step: 'question'; after: number; q: Question }
  | { step: 'done' }

interface TourScreenProps {
  /** Salir a la portada. */
  onExit: () => void
  /** "Ya conozco el centro": ir a Aprende. */
  onSkip: () => void
  /** Al final: "¿Seguimos con la Lección 1?". */
  onLesson: () => void
  onExplore: () => void
}

const ctx = quizCtx
const nameOf = (id: string) => data.landmarks.find((l) => l.id === id)?.name ?? id
const streetName = (id: string) => data.streets.find((s) => s.id === id)?.name ?? id

function TourScreen({ onExit, onSkip: goSkip, onLesson, onExplore }: TourScreenProps) {
  const [stage, setStage] = useState<Stage>({ step: 'intro', n: 1 })
  const [known, setKnown] = useState<string[]>([])
  const [seed, setSeed] = useState<number | null>(null)
  const tour = useMemo(() => buildTour(ctx, known, seed ?? tourSeed(known)), [known, seed])
  const [sessionId, setSessionId] = useState(() => `recorrido-${Date.now().toString(36)}`)
  const addAttempt = useProgress((s) => s.addAttempt)
  const markSeen = useProgress((s) => s.markSeen)
  const finishTour = useProgress((s) => s.finishTour)
  const skipTour = useProgress((s) => s.skipTour)
  /** "Ya conozco el centro": se anota (la portada deja de proponer el recorrido) y se va a Aprende. */
  const onSkip = () => {
    skipTour()
    goSkip()
  }

  const start = (places: string[]) => {
    setKnown(places)
    setStage({ step: 'walk', leg: 0, run: 0 })
  }
  /** Después de llegar a una parada: mini pregunta, la parada siguiente o el final. */
  const arrived = (leg: number) => {
    // Lo visto en este tramo queda guardado aunque la persona no termine el paseo.
    const seen = legSeen(tour.legs[leg])
    markSeen(seen.streets, seen.places)
    const q = tour.questionAfter.includes(leg + 1) ? tourQuestion(ctx, tour, leg + 1, tourSeed(known) + leg + 1) : null
    if (q) return setStage({ step: 'question', after: leg + 1, q })
    if (leg + 1 < tour.legs.length) return setStage({ step: 'walk', leg: leg + 1, run: 0 })
    finishTour()
    setStage({ step: 'done' })
  }

  if (stage.step === 'intro') return <IntroFace n={stage.n} known={known} onNext={() => setStage(stage.n < 4 ? { step: 'intro', n: stage.n + 1 } : { step: 'known' })} onSkipIntro={() => setStage({ step: 'known' })} onSkip={onSkip} onExit={onExit} />
  if (stage.step === 'known') return <KnownPicker initial={known} onStart={start} onSkip={onSkip} onExit={onExit} />
  if (stage.step === 'question') {
    const { q } = stage
    const continueWalk = () => setStage({ step: 'walk', leg: stage.after, run: 0 })
    const k = tour.questionAfter.indexOf(stage.after) + 1
    return (
      <QuestionView
        key={`${sessionId}-${stage.after}`} q={q} ctx={ctx} model={appModel} current={1} total={1} lesson
        trial={{ title: `Pregunta del paseo · ${k} de ${tour.questionAfter.length}`, finishLabel: 'Seguir el paseo →', exitLabel: 'Salir del recorrido' }}
        onAnswered={(r: QuestionResult) => addAttempt(makeAttempt(q, r.answer, r.correct, { sessionId, ms: r.ms, cluesSeen: r.cluesSeen }))}
        onNext={continueWalk} onExit={onExit}
      />
    )
  }
  if (stage.step === 'done') {
    return (
      <Finish
        tour={tour} onLesson={onLesson} onExplore={onExplore} onExit={onExit}
        onAnother={() => {
          // Otro paseo: los mismos lugares conocidos (se pueden cambiar) y otra semilla (otras paradas nuevas).
          setSeed((seed ?? tourSeed(known)) + 1)
          setSessionId(`recorrido-${Date.now().toString(36)}`)
          setStage({ step: 'known' })
        }}
      />
    )
  }
  return <Walk tour={tour} leg={stage.leg} run={stage.run} onExit={onExit} onBack={() => setStage(stage.run > 0 ? { ...stage, run: stage.run - 1 } : stage.leg > 0 ? { step: 'walk', leg: stage.leg - 1, run: tour.legs[stage.leg - 1].runs.length - 1 } : { step: 'known' })} onNext={() => (stage.run + 1 < tour.legs[stage.leg].runs.length ? setStage({ ...stage, run: stage.run + 1 }) : arrived(stage.leg))} />
}

// ── Piezas comunes ───────────────────────────────────────────────

/** Mapa y panel, como en las lecciones: en la compu, el panel a la izquierda (plegable); en el celular, abajo. */
function MapAndPanel({ map, panel, footer, onExit, label }: { map: ReactNode; panel: ReactNode; footer: ReactNode; onExit: () => void; label: string }) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const [open, setOpen] = useState(true)
  const [sheet, setSheet] = useState(1)
  const mapSection = <section className="relative min-h-0 min-w-0 flex-1" aria-label="Mapa">{map}</section>
  return (
    <main className="flex h-dvh flex-col bg-ground">
      <TopBar title="Recorrido" onBack={onExit} backIcon="✕" backLabel="Salir del recorrido" />
      {wide ? (
        <div className="flex min-h-0 flex-1">
          <SideColumn open={open} onToggle={() => setOpen(!open)} width={420} label={label}>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-3">{panel}</div>
            <div className="shrink-0 border-t border-line-soft bg-surface p-3">{footer}</div>
          </SideColumn>
          {mapSection}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {mapSection}
          <SplitSheet index={sheet} onIndexChange={setSheet} minHeight={150} label={label} footer={<div className="border-t border-line-soft bg-surface p-3">{footer}</div>}>
            <div className="px-4 pb-3">{panel}</div>
          </SplitSheet>
        </div>
      )}
    </main>
  )
}

/** Balú con su globo de diálogo. */
function Says({ pose, children, size = 72 }: { pose: GuardianPose; children: ReactNode; size?: number }) {
  return (
    <div className="flex items-start gap-2.5">
      <Guardian pose={pose} size={size} className="shrink-0" />
      <SpeechBubble className="mt-1 min-w-0 flex-1">{children}</SpeechBubble>
    </div>
  )
}

const Primary = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="btn-wall min-h-[48px] w-full rounded-btn px-4 font-bold">{children}</button>
)
const Secondary = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="min-h-[44px] w-full rounded-btn px-4 font-semibold text-muted underline">{children}</button>
)

/** Barrita de avance (1 de 4…). */
function Dots({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={`h-2 flex-1 rounded-full ${i + 1 === current ? 'bg-almagre' : i + 1 < current ? 'bg-ochre' : 'bg-line-soft'}`} />
      ))}
    </ol>
  )
}

// ── 1. Las 4 caras de la muralla ─────────────────────────────────
const FACES: { side: ImageSide; name: string; entry: string; text: string }[] = [
  { side: 'top', name: 'Larco', entry: 'av-larco', text: 'La Av. España rodea el centro, por donde iba la antigua muralla. Tiene 4 lados; empezamos por el lado de Larco.' },
  { side: 'bottom', name: 'El Recreo', entry: 'av-peru', text: 'Del otro extremo del óvalo está el lado de El Recreo.' },
  { side: 'left', name: 'Moche', entry: 'av-huayna-capac', text: 'Entre esos dos, de un costado, está el lado de Moche.' },
  { side: 'right', name: 'Mansiche', entry: 'av-mansiche', text: 'Y del otro costado, el lado de Mansiche. Estos 4 nombres no cambian aunque gires el mapa: así te voy a guiar.' },
]

function IntroFace({ n, known, onNext, onSkipIntro, onSkip, onExit }: { n: number; known: string[]; onNext: () => void; onSkipIntro: () => void; onSkip: () => void; onExit: () => void }) {
  const face = FACES[n - 1] ?? FACES[0]
  // Las portadas de ese lado, en el orden de sus calles (como se ven a lo largo del lado).
  const orderOf = (id?: string) => data.streets.find((st) => st.id === id)?.order ?? 0
  const onSide = data.entries.filter((e) => e.side === face.side).sort((a, b) => orderOf(a.continuationOf) - orderOf(b.continuationOf))
  const portals = onSide.map((e) => e.name)
  return (
    <MapAndPanel
      onExit={onExit} label="Las 4 caras de la muralla"
      map={
        <QuizMap
          model={appModel} perspective={`entry:${face.entry}`} names={false} places={known.length > 0}
          selection={null} focusEntries={onSide.map((e) => e.id)} accesses references={false}
        />
      }
      panel={
        <div className="flex flex-col gap-3">
          <Dots current={n} total={4} label={`Lado ${n} de 4`} />
          <p className="text-sm font-bold text-almagre">Las 4 caras de la muralla · {n} de 4</p>
          <h2 className="title-display text-[24px] leading-tight">Lado de {face.name}</h2>
          <Says pose={n === 1 ? 'saluda' : 'senala'}>
            {n === 1 && <b>¡Hola! Soy {GUARDIAN_NAME}, el guardián de la muralla. </b>}
            {face.text}
          </Says>
          <p className="text-[15px] text-ink-soft">
            El mapa está girado con el lado de {face.name} abajo: es el que tienes más cerca.{' '}
            {portals.length === 1 ? `Su portada es la ${portals[0]}.` : `Sus portadas: ${portals.slice(0, -1).join(', ')} y ${portals.at(-1)}.`}
          </p>
        </div>
      }
      footer={
        <div className="flex flex-col gap-0.5">
          <Primary onClick={onNext}>{n < 4 ? 'Siguiente lado →' : 'Elegir mis lugares →'}</Primary>
          <div className="flex gap-1">
            <Secondary onClick={onSkipIntro}>Saltar la introducción</Secondary>
            <Secondary onClick={onSkip}>Ya conozco el centro</Secondary>
          </div>
        </div>
      }
    />
  )
}

// ── 2. ¿Qué lugares conoces? ─────────────────────────────────────
function KnownPicker({ initial, onStart, onSkip, onExit }: { initial: string[]; onStart: (known: string[]) => void; onSkip: () => void; onExit: () => void }) {
  const [picked, setPicked] = useState<string[]>(initial)
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  return (
    <main className="flex min-h-dvh flex-col bg-ground">
      <TopBar title="Recorrido" onBack={onExit} backLabel="Volver a la portada" />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 pt-4">
        <Says pose="saluda" size={66}>
          <b>¿Qué lugares conoces?</b> Toca los que ya hayas visto, aunque sea de pasada. Tu paseo empieza desde ahí y termina en la Plaza de Armas.
        </Says>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {TOUR_GRID.map((id) => {
            const photo = placePhoto(id)!
            const frame = photoFrame(photo)
            const on = picked.includes(id)
            return (
              <li key={id} className="flex flex-col">
                <button
                  type="button" aria-pressed={on} onClick={() => toggle(id)}
                  className={`relative flex w-full flex-1 flex-col overflow-hidden rounded-card border-2 bg-surface text-left ${on ? 'border-almagre ring-2 ring-almagre/30' : 'border-line hover:border-line-strong'}`}
                >
                  <img
                    src={photo.url} alt="" loading="lazy"
                    className={`aspect-[4/3] w-full ${frame.fit === 'contain' ? 'bg-sand object-contain' : 'object-cover'}`} style={{ objectPosition: frame.position }}
                  />
                  <span className="flex min-h-[44px] flex-1 items-center px-2 py-1.5 text-[14px] font-semibold leading-tight text-ink">{nameOf(id)}</span>
                  <span className={`absolute right-1.5 top-1.5 flex h-7 items-center rounded-full px-2 text-xs font-bold shadow ${on ? 'bg-almagre text-white' : 'bg-white/90 text-ink'}`}>
                    {on ? '✓ Lo conozco' : 'Lo conozco'}
                  </span>
                </button>
                <p className="mt-0.5 truncate px-1 text-[10px] text-muted" title={`Foto: ${photo.author}${photo.license ? ` · ${photo.license}` : ''}`}>
                  Foto: {photo.source ? <a href={photo.source} className="underline">{photo.author}</a> : photo.author}
                  {photo.license && <> · {photo.license}</>}
                </p>
              </li>
            )
          })}
        </ul>
        <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-1.5 border-t border-line bg-surface p-3 sm:flex-row sm:items-center sm:gap-3">
          <button type="button" disabled={!picked.length} onClick={() => onStart(picked)} className="btn-wall min-h-[48px] whitespace-nowrap rounded-btn px-5 font-bold disabled:opacity-50">
            {picked.length ? `Empezar mi paseo (${picked.length}) →` : 'Marca al menos uno'}
          </button>
          <button type="button" onClick={() => onStart([])} className="min-h-[48px] whitespace-nowrap rounded-btn border-2 border-wall bg-surface px-5 font-semibold text-wall hover:bg-sand">
            No conozco ninguno
          </button>
          <button type="button" onClick={onSkip} className="min-h-[44px] whitespace-nowrap rounded-btn px-3 font-semibold text-muted underline sm:ml-auto">
            Ya conozco el centro: ir a Aprende
          </button>
        </div>
      </div>
    </main>
  )
}

// ── 3. El paseo: un tramo por pantalla ───────────────────────────
function Walk({ tour, leg, run, onNext, onBack, onExit }: { tour: Tour; leg: number; run: number; onNext: () => void; onBack: () => void; onExit: () => void }) {
  const l = tour.legs[leg]
  const r = l.runs[run]
  const last = run === l.runs.length - 1
  const lastLeg = leg === tour.legs.length - 1
  const question = tour.questionAfter.includes(leg + 1)
  return (
    <MapAndPanel
      onExit={onExit} label="Paseo"
      map={<TourMap model={appModel} tour={tour} leg={leg} run={run} />}
      panel={
        <div className="flex flex-col gap-2.5">
          <Dots current={leg + 1} total={tour.legs.length} label={`Tramo ${leg + 1} de ${tour.legs.length}`} />
          <p className="text-sm font-bold text-almagre">
            Hacia {nameOf(l.to)}
            {l.runs.length > 1 && <span className="font-semibold text-muted"> · calle {run + 1} de {l.runs.length}</span>}
          </p>
          <Says pose="senala">
            <p className="font-bold">{r.lead}</p>
            <p>{r.detail}</p>
          </Says>
          <div className="flex flex-wrap gap-1.5">
            {r.seen && <p className="rounded-full border border-line bg-surface px-3 py-1 text-[14px] text-ink">👀 {r.seen}</p>}
            {r.traffic && <p className="rounded-full bg-sand px-3 py-1 text-[13px] text-ink-soft">🚗 {r.traffic}</p>}
          </div>
          {last && <p className="rounded-card border border-ochre bg-ochre-soft px-3 py-2 text-[15px] font-semibold text-ink">📍 {l.arrivalText}</p>}
        </div>
      }
      footer={
        <div className="flex gap-2">
          <button type="button" onClick={onBack} aria-label="Tramo anterior" title="Tramo anterior" className="min-h-[48px] shrink-0 rounded-btn border-2 border-line bg-surface px-3 font-bold text-muted hover:bg-sand">←</button>
          <Primary onClick={onNext}>{!last ? 'Siguiente tramo →' : question ? 'Llegué: una pregunta rápida →' : lastLeg ? 'Llegué: terminar el paseo →' : 'Llegué: siguiente parada →'}</Primary>
        </div>
      }
    />
  )
}

// ── 5. Final del paseo ───────────────────────────────────────────
function Finish({ tour, onLesson, onAnother, onExplore, onExit }: { tour: Tour; onLesson: () => void; onAnother: () => void; onExplore: () => void; onExit: () => void }) {
  const blocks = tour.legs.reduce((s, l) => s + l.blocks, 0)
  return (
    <main className="flex min-h-dvh flex-col bg-ground">
      <TopBar title="Recorrido" onBack={onExit} backLabel="Volver a la portada" />
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <Guardian pose="celebra" size={112} />
          <h2 className="title-display text-[26px] leading-tight">¡Terminaste tu paseo!</h2>
          <p className="text-ink-soft">
            Caminaste {String(blocks).replace('.', ',')} cuadras, de {nameOf(tour.stops[0])} a la Plaza de Armas, con {tour.stops.length} paradas.
          </p>
        </div>
        <section className="rounded-card border border-line bg-surface p-4">
          <h3 className="font-bold text-ink">Calles que ya viste</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {tour.streets.map((s) => <li key={s} className="rounded-full bg-sand px-3 py-1 text-[15px] font-semibold text-ink">✓ {streetName(s)}</li>)}
          </ul>
          <h3 className="mt-3 font-bold text-ink">Lugares que ya viste</h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {tour.places.map((id) => <li key={id} className="rounded-full bg-ochre-soft px-3 py-1 text-[14px] text-ink">{nameOf(id)}</li>)}
          </ul>
          <p className="mt-3 text-sm text-muted">Quedan guardados en este navegador.</p>
        </section>
        <Says pose="saluda" size={60}>¿Seguimos con la Lección 1, «{lessonByNumber(1)?.title}»? Ahí ves el óvalo completo, de una sola mirada.</Says>
        <div className="flex flex-col gap-2">
          <Primary onClick={onLesson}>Sí, ir a la Lección 1 →</Primary>
          <button type="button" onClick={onAnother} className="min-h-[48px] rounded-btn border-2 border-wall bg-surface px-4 font-semibold text-wall hover:bg-sand">
            Hacer otro paseo
          </button>
          <Secondary onClick={onExplore}>Ver el mapa en Explorar</Secondary>
        </div>
      </div>
    </main>
  )
}

export default TourScreen
