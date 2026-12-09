import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as data from '../data/index.ts'
import type { ImageSide } from '../data/types.ts'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import MapCanvas, { type MapCanvasApi } from '../components/MapCanvas.tsx'
import { MAP_STYLE } from '../components/mapStyle.ts'
import QuestionView from '../components/quiz/QuestionView.tsx'
import QuizMap from '../components/quiz/QuizMap.tsx'
import { GUARDIAN_DESIGNS, GUARDIAN_POSES, Guardian, SpeechBubble, type GuardianDesign, type GuardianPose } from '../components/tour/Guardian.tsx'
import { WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import { appModel, quizCtx } from '../logic/appModel.ts'
import type { Pt } from '../logic/cityMap.ts'
import { fitView, toScreen, type MapView, type ViewLimits } from '../logic/mapView.ts'
import { photoFrame, placePhoto } from '../logic/placePhotos.ts'
import { buildTour, tourQuestion, TOUR_GRID, type Tour } from '../logic/tour.ts'

// MAQUETA del recorrido guiado (Fase 6, Paso A). SOLO en desarrollo (npm run dev), sin botón ni
// enlace: #maqueta-recorrido/<vista>. Sirve para que Camila vea cómo se vería antes de construirlo.
//   guardian · intro/1 a intro/4 · conoces · parada/<tramo>/<calle> · pregunta · final
// El paseo de la maqueta es el de "alguien que conoce El Recreo" (referencia/recorrido-ejemplos.md).
// Nada de esto se guarda en el progreso.

const KNOWN = ['plazuela-el-recreo']
const DESIGN: GuardianDesign = 'sereno'
const NAME = 'el Guardián'

const nameOf = (id: string) => data.landmarks.find((l) => l.id === id)?.name ?? id
const streetName = (id: string) => data.streets.find((s) => s.id === id)?.name ?? id

export default function TourMockScreen({ view, onGo }: { view?: string; onGo: (hash: string) => void }) {
  const tour = useMemo(() => buildTour(quizCtx, KNOWN), [])
  const [step, a, b] = (view ?? 'guardian').split('/')
  const go = (v: string) => onGo(`maqueta-recorrido/${v}`)
  if (step === 'intro') return <IntroFace n={Number(a) || 1} go={go} />
  if (step === 'conoces') return <KnownPicker go={go} />
  if (step === 'parada') return <Stop tour={tour} leg={Number(a) || 1} run={Number(b) || 1} go={go} />
  if (step === 'pregunta') return <MiniQuestion tour={tour} go={go} />
  if (step === 'final') return <Finish tour={tour} go={go} />
  return <Gallery go={go} />
}

// ── Diseños del Guardián ─────────────────────────────────────────
function Gallery({ go }: { go: (v: string) => void }) {
  return (
    <main className="min-h-dvh bg-ground">
      <TopBar title="El Guardián" />
      <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-5">
        <p className="text-muted">Tres propuestas de personaje, cada una en sus 3 poses. Los nombres son propuestas y se pueden cambiar.</p>
        {GUARDIAN_DESIGNS.map((d, i) => (
          <section key={d.id} className="rounded-card border border-line bg-surface p-4">
            <h2 className="text-lg font-bold text-ink">
              {i + 1}. {d.title} <span className="font-normal text-muted">· nombre propuesto: </span><span className="text-almagre">{d.name}</span>
            </h2>
            <p className="text-muted">{d.idea}</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {GUARDIAN_POSES.map((p) => (
                <figure key={p.id} className="flex flex-col items-center rounded-card bg-sand/60 py-2">
                  <Guardian design={d.id} pose={p.id} size={104} />
                  <figcaption className="text-sm font-semibold text-ink-soft">{p.label}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        ))}
        <MockNav go={go} />
      </div>
    </main>
  )
}

/** Atajos de la maqueta (no son parte del diseño). */
function MockNav({ go }: { go: (v: string) => void }) {
  const views = ['guardian', 'intro/1', 'intro/2', 'intro/3', 'intro/4', 'conoces', 'parada/1', 'parada/4', 'parada/4/2', 'pregunta', 'final']
  return (
    <nav className="flex flex-wrap gap-2 text-sm" aria-label="Vistas de la maqueta">
      {views.map((v) => (
        <button key={v} type="button" onClick={() => go(v)} className="rounded-full border border-line bg-surface px-3 py-1 text-muted hover:bg-sand">
          {v}
        </button>
      ))}
    </nav>
  )
}

// ── Estructura común: mapa + panel (en la compu, panel a la izquierda; en el celular, abajo) ──
function MapAndPanel({ title, map, panel, footer }: { title: string; map: ReactNode; panel: ReactNode; footer: ReactNode }) {
  const wide = useMediaQuery(WIDE_SCREEN)
  return (
    <main className="flex h-dvh flex-col bg-ground">
      <TopBar title={title} onBack={() => {}} backIcon="✕" backLabel="Salir del recorrido" />
      {wide ? (
        <div className="flex min-h-0 flex-1">
          <aside className="flex w-[440px] shrink-0 flex-col border-r border-line bg-surface">
            <div className="min-h-0 flex-1 overflow-y-auto p-4">{panel}</div>
            <div className="shrink-0 border-t border-line-soft p-3">{footer}</div>
          </aside>
          <section className="relative min-w-0 flex-1" aria-label="Mapa">{map}</section>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <section className="relative min-h-0 flex-1" aria-label="Mapa">{map}</section>
          <div className="shrink-0 rounded-t-2xl border-t border-line bg-surface shadow-[0_-4px_16px_rgba(34,24,15,0.12)]">
            <div className="max-h-[46dvh] overflow-y-auto px-4 pb-2 pt-3">{panel}</div>
            <div className="border-t border-line-soft p-3">{footer}</div>
          </div>
        </div>
      )}
    </main>
  )
}

/** El Guardián con su globo de diálogo. */
function Says({ pose, children, size = 76 }: { pose: GuardianPose; children: ReactNode; size?: number }) {
  return (
    <div className="flex items-start gap-3">
      <Guardian design={DESIGN} pose={pose} size={size} className="shrink-0" label={`${NAME}, ${pose === 'senala' ? 'señalando' : pose === 'celebra' ? 'celebrando' : 'saludando'}`} />
      <SpeechBubble className="mt-1 flex-1">{children}</SpeechBubble>
    </div>
  )
}

const Primary = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="btn-wall min-h-[48px] w-full rounded-btn px-4 font-bold">{children}</button>
)
const Secondary = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="min-h-[44px] w-full rounded-btn px-4 font-semibold text-muted underline">{children}</button>
)

/** Puntitos de avance (1 de 4…). */
function Dots({ current, total, label }: { current: number; total: number; label: string }) {
  return (
    <ol className="flex items-center gap-1.5" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <li key={i} className={`h-2 flex-1 rounded-full ${i + 1 === current ? 'bg-almagre' : i + 1 < current ? 'bg-ochre' : 'bg-line-soft'}`} />
      ))}
    </ol>
  )
}

// ── 1. Introducción: las 4 caras de la muralla ───────────────────
const FACES: { side: ImageSide; name: string; entry: string }[] = [
  { side: 'top', name: 'Larco', entry: 'av-larco' },
  { side: 'bottom', name: 'El Recreo', entry: 'av-peru' },
  { side: 'left', name: 'Moche', entry: 'av-moche' },
  { side: 'right', name: 'Mansiche', entry: 'av-mansiche' },
]

/** Lado del óvalo más cercano a un lugar (el de la esquina del anillo más cercana). */
function sideOfPlace(id: string): ImageSide | undefined {
  const at = appModel.landmarks.find((l) => l.id === id)?.at
  if (!at) return undefined
  let best: { side: ImageSide; d: number } | undefined
  for (const c of appModel.corners) {
    const side = { arriba: 'top', abajo: 'bottom', izquierda: 'left', derecha: 'right' }[c.id.split('-').at(-1) ?? ''] as ImageSide | undefined
    if (!side) continue
    const d = Math.hypot(c.at.x - at.x, c.at.y - at.y)
    if (!best || d < best.d) best = { side, d }
  }
  return best?.side
}

function IntroFace({ n, go }: { n: number; go: (v: string) => void }) {
  const face = FACES[n - 1] ?? FACES[0]
  const onSide = data.entries.filter((e) => e.side === face.side)
  const entryName = data.entries.find((e) => e.id === face.entry)?.name ?? data.accesses.find((a) => a.id === face.entry)?.name
  const known = KNOWN.filter((id) => sideOfPlace(id) === face.side)
  const texts: Record<ImageSide, string> = {
    top: 'La Av. España rodea el centro, por donde iba la antigua muralla. Mira sus 4 lados: empezamos por el lado de Larco.',
    bottom: 'En el lado opuesto está el lado de El Recreo.',
    left: 'Entre esos dos, de un costado, está el lado de Moche.',
    right: 'Y del otro costado, el lado de Mansiche. Esos 4 nombres no cambian aunque gires el mapa.',
  }
  return (
    <MapAndPanel
      title="Recorrido"
      map={
        <QuizMap
          model={appModel} perspective={`entry:${face.entry}`} names={false} places={known.length > 0}
          selection={null} focusEntries={onSide.map((e) => e.id)} accesses references={false} leftTab={false}
          highlights={known.map((id) => ({ kind: 'landmark', id }))}
        />
      }
      panel={
        <div className="flex flex-col gap-3">
          <Dots current={n} total={4} label={`Lado ${n} de 4`} />
          <p className="text-sm font-bold text-almagre">Las 4 caras de la muralla · {n} de 4</p>
          <h2 className="title-display text-[24px] leading-tight">Lado de {face.name}</h2>
          <Says pose={n === 1 ? 'saluda' : 'senala'}>
            {n === 1 && <b>¡Hola! Soy {NAME} de la muralla. </b>}
            {texts[face.side]}
            {known.map((id) => <span key={id}> La {nameOf(id).replace(/^Plazuela /, 'Plazuela ')} que conoces está de este lado.</span>)}
          </Says>
          <p className="text-[15px] text-ink-soft">
            El mapa está girado como si entraras por la {entryName}: el lado de {face.name} es el que tienes más cerca.{' '}
            {onSide.length === 1 ? `Su portada es la ${onSide[0].name}.` : `Sus portadas: ${onSide.map((e) => e.name).join(', ').replace(/, ([^,]*)$/, ' y $1')}.`}
          </p>
        </div>
      }
      footer={
        <div className="flex flex-col gap-1">
          <Primary onClick={() => go(n < 4 ? `intro/${n + 1}` : 'conoces')}>{n < 4 ? 'Siguiente lado →' : 'Empezar mi paseo →'}</Primary>
          <Secondary onClick={() => go('conoces')}>Saltar la introducción</Secondary>
        </div>
      }
    />
  )
}

// ── 2. ¿Qué lugares conoces? ─────────────────────────────────────
function KnownPicker({ go }: { go: (v: string) => void }) {
  const [picked, setPicked] = useState<string[]>(KNOWN)
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  return (
    <main className="flex min-h-dvh flex-col bg-ground">
      <TopBar title="Recorrido" onBack={() => {}} backLabel="Volver a la portada" />
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-4">
        <Says pose="saluda" size={70}>
          <b>¿Qué lugares conoces?</b> Toca los que ya hayas visto, aunque sea de pasada. Tu paseo empieza desde ahí.
        </Says>
        <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
          {TOUR_GRID.map((id) => {
            const photo = placePhoto(id)!
            const on = picked.includes(id)
            return (
              <li key={id}>
                <button
                  type="button" aria-pressed={on} onClick={() => toggle(id)}
                  className={`relative flex w-full flex-col overflow-hidden rounded-card border-2 bg-surface text-left ${on ? 'border-almagre ring-2 ring-almagre/30' : 'border-line'}`}
                >
                  <img src={photo.url} alt="" loading="lazy" className={`aspect-[4/3] w-full ${photoFrame(photo).fit === 'contain' ? 'bg-sand object-contain' : 'object-cover'}`} style={{ objectPosition: photoFrame(photo).position }} />
                  <span className="flex min-h-[44px] items-center px-2 py-1.5 text-[14px] font-semibold leading-tight text-ink">{nameOf(id)}</span>
                  <span className={`absolute right-1.5 top-1.5 flex h-7 items-center rounded-full px-2 text-xs font-bold shadow ${on ? 'bg-almagre text-white' : 'bg-white/90 text-ink'}`}>
                    {on ? '✓ Lo conozco' : 'Lo conozco'}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-muted">Si no conoces ninguno, el paseo empieza en la Plaza de Armas. Fotos de Wikimedia Commons: el crédito de cada una está en su ficha.</p>
        <div className="sticky bottom-0 -mx-4 mt-auto flex flex-col gap-1 border-t border-line bg-surface p-3 sm:flex-row sm:items-center sm:gap-3">
          <div className="whitespace-nowrap sm:min-w-[300px]"><Primary onClick={() => go('parada/1')}>{picked.length ? `Empezar mi paseo (${picked.length}) →` : 'Empezar mi paseo →'}</Primary></div>
          <button type="button" onClick={() => go('parada/1')} className="min-h-[48px] whitespace-nowrap rounded-btn border-2 border-wall bg-surface px-5 font-semibold text-wall hover:bg-sand">
            No conozco ninguno
          </button>
          <Secondary onClick={() => go('guardian')}>Ya conozco el centro: ir a Aprende</Secondary>
        </div>
      </div>
    </main>
  )
}

// ── 3. Una parada del paseo ──────────────────────────────────────
function Stop({ tour, leg, run, go }: { tour: Tour; leg: number; run: number; go: (v: string) => void }) {
  const l = tour.legs[leg - 1] ?? tour.legs[0]
  const [walk, traffic, arrive] = [l.sentences.filter((s) => !s.startsWith('En auto') && !s.startsWith('Aquí') && !s.startsWith('Llegaste')), l.sentences.filter((s) => s.startsWith('En auto') || s.startsWith('Aquí')), l.sentences.find((s) => s.startsWith('Llegaste'))]
  const total = tour.stops.length
  const next = leg < tour.legs.length ? (tour.questionAfter.includes(leg) ? 'pregunta' : `parada/${leg + 1}`) : 'final'
  return (
    <MapAndPanel
      title="Recorrido"
      map={<RouteMap tour={tour} leg={leg - 1} run={run - 1} />}
      panel={
        <div className="flex flex-col gap-3">
          <Dots current={leg + 1} total={total} label={`Parada ${leg + 1} de ${total}`} />
          <p className="text-sm font-bold text-almagre">Parada {leg + 1} de {total}: {nameOf(l.to)}</p>
          <Says pose="senala">
            {walk.map((s, i) => <p key={i} className={i ? 'mt-1.5' : ''}>{s}</p>)}
          </Says>
          {traffic.map((s) => (
            <p key={s} className="flex items-start gap-2 rounded-card bg-sand px-3 py-2 text-[15px] text-ink-soft">
              <span aria-hidden="true">🚗</span><span>{s}</span>
            </p>
          ))}
          {arrive && <p className="rounded-card border border-ochre bg-ochre-soft px-3 py-2 text-[15px] font-semibold text-ink">📍 {arrive}</p>}
          <p className="text-xs text-muted">El mapa gira para que siempre camines hacia arriba de la pantalla, como un GPS.</p>
        </div>
      }
      footer={<Primary onClick={() => go(next)}>{next === 'pregunta' ? 'Llegué: una pregunta rápida →' : next === 'final' ? 'Llegué: terminar el paseo →' : 'Llegué: siguiente parada →'}</Primary>}
    />
  )
}

/** Píxeles por metro, como máximo, en el mapa del paseo. */
const MAX_ROUTE_SCALE = 2.2

/** Mapa del paseo: girado según la calle por la que caminas, con el camino dibujado encima. */
function RouteMap({ tour, leg, run }: { tour: Tour; leg: number; run: number }) {
  const box = useRef<HTMLDivElement>(null)
  const api = useRef<MapCanvasApi>(null)
  const [view, setView] = useState<MapView | null>(null)
  const l = tour.legs[leg]
  const r = l.runs[run]
  const legPts = l.runs.flatMap((x) => x.path)
  const target = appModel.landmarks.find((x) => x.id === l.to)?.at
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      const pts = [...legPts, ...(target ? [target] : [])]
      const fitted = fitView(pts, r.rotation, w, h, { top: 110, bottom: 90, left: 80, right: 80 })
      // Un tramo corto no debe llenar toda la pantalla: se ven también las calles de alrededor.
      setView({ ...fitted, scale: Math.min(fitted.scale, MAX_ROUTE_SCALE) })
    }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [leg, run])
  const limits: ViewLimits | null = useMemo(() => {
    if (!view) return null
    const xs = appModel.extent.map((p) => p.x)
    const ys = appModel.extent.map((p) => p.y)
    return { minScale: 0.05, maxScale: 8, box: { minX: Math.min(...xs) - 150, maxX: Math.max(...xs) + 150, minY: Math.min(...ys) - 150, maxY: Math.max(...ys) + 150 } }
  }, [view?.width, view?.height])
  const line = (pts: Pt[]) => (view ? pts.map((p) => toScreen(view, p)).map((s) => `${s.x},${s.y}`).join(' ') : '')
  const done = tour.legs.slice(0, leg).flatMap((x) => x.runs.map((y) => y.path))
  const me = view ? toScreen(view, r.path[0]) : null
  const end = view ? toScreen(view, l.runs.at(-1)!.path.at(-1)!) : null
  return (
    <div ref={box} className="relative h-full w-full overflow-hidden" style={{ background: MAP_STYLE.background }}>
      {view && limits && (
        <MapCanvas
          model={appModel} streets={data.streets} view={view} limits={limits}
          layers={{ names: true, arrows: true, places: true, buildings: true, context: true, references: true, traffic: false }}
          ghost={false} revealed={new Set()} selection={{ kind: 'landmark', id: l.to }} reserved={[{ x: 0, y: view.height - 76, width: view.width, height: 76 }]}
          free={{ x: 0, y: 0, width: view.width, height: view.height }} apiRef={api}
          onCommit={(v) => setView(v)} onTap={() => {}} onReveal={() => {}} onDoubleTap={() => {}} onCompass={() => {}}
        />
      )}
      {view && (
        <svg className="pointer-events-none absolute inset-0 z-[5]" width={view.width} height={view.height} aria-hidden="true">
          {done.map((p, i) => <polyline key={i} points={line(p)} fill="none" stroke="#22180f" strokeOpacity={0.5} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="2 9" />)}
          {l.runs.map((x, i) => (
            <g key={i}>
              <polyline points={line(x.path)} fill="none" stroke="#22180f" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />
              <polyline points={line(x.path)} fill="none" stroke="#d9ad5f" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={i === run ? undefined : '10 7'} />
            </g>
          ))}
          {end && <circle cx={end.x} cy={end.y} r={9} fill="#a8391b" stroke="#fff" strokeWidth={3} />}
          {me && (
            <g transform={`translate(${me.x} ${me.y})`}>
              <circle r={13} fill="#4a3426" stroke="#fff" strokeWidth={3} />
              <path d="M0 -7 L6 5 L0 2 L-6 5 Z" fill="#f6efe4" />
            </g>
          )}
        </svg>
      )}
      <p className="absolute bottom-7 left-2 z-10 flex min-h-[40px] max-w-[calc(100%-1rem)] items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm font-semibold text-ink shadow">
        <span aria-hidden="true">🚶</span> Caminas por {streetName(r.streetId)} {r.toward}
      </p>
      <p className="absolute bottom-1 right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-muted">
        © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
      </p>
    </div>
  )
}

// ── 4. Mini pregunta (cada 2 paradas): la misma pantalla de las lecciones ──
function MiniQuestion({ tour, go }: { tour: Tour; go: (v: string) => void }) {
  const after = tour.questionAfter[1] ?? tour.questionAfter[0]
  const q = useMemo(() => tourQuestion(quizCtx, tour, after, 7), [tour, after])
  if (!q) return <p className="p-4">No hay pregunta para este tramo.</p>
  return (
    <QuestionView
      q={q} ctx={quizCtx} model={appModel} current={tour.questionAfter.indexOf(after) + 1} total={tour.questionAfter.length} lesson
      trial={{ title: 'Pregunta del paseo', finishLabel: 'Seguir el paseo →', exitLabel: 'Salir del recorrido' }}
      onAnswered={() => {}} onNext={() => go(`parada/${after + 1}`)} onExit={() => go('guardian')}
    />
  )
}

// ── 5. Final del paseo ───────────────────────────────────────────
function Finish({ tour, go }: { tour: Tour; go: (v: string) => void }) {
  return (
    <main className="flex min-h-dvh flex-col bg-ground">
      <TopBar title="Recorrido" onBack={() => {}} backLabel="Volver a la portada" />
      <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <Guardian design={DESIGN} pose="celebra" size={120} label={`${NAME}, celebrando`} />
          <h2 className="title-display text-[26px] leading-tight">¡Terminaste tu paseo!</h2>
          <p className="text-ink-soft">
            Caminaste {tour.legs.reduce((s, l) => s + l.blocks, 0).toString().replace('.', ',')} cuadras y pasaste por {tour.stops.length} paradas.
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
          <p className="mt-3 text-sm text-muted">Quedan guardados en este navegador. En Explorar los verás marcados.</p>
        </section>
        <div className="flex flex-col gap-2">
          <Primary onClick={() => go('guardian')}>Seguir con Aprende: lección 1 →</Primary>
          <button type="button" onClick={() => go('conoces')} className="min-h-[48px] rounded-btn border-2 border-wall bg-surface px-4 font-semibold text-wall hover:bg-sand">
            Hacer otro paseo
          </button>
          <Secondary onClick={() => go('guardian')}>Ver el mapa en Explorar</Secondary>
        </div>
      </div>
    </main>
  )
}
