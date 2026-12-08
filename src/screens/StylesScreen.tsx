import { useLayoutEffect, useState } from 'react'
import { contrast, contrastPairs, directionById, DIRECTIONS, type Direction } from '../components/identity/directions.ts'
import { Band, OvalPicture, Wordmark } from '../components/identity/IdentityParts.tsx'
import { buttonStyle, cardStyle, displayFont, textFont, useDirectionFonts } from '../components/identity/identityStyle.ts'
import { setMapPalette } from '../components/mapStyle.ts'
import QuizMap from '../components/quiz/QuizMap.tsx'
import { useMediaQuery, WIDE_SCREEN } from '../components/useMediaQuery.ts'
import * as data from '../data/index.ts'
import { buildCityMap } from '../logic/cityMap.ts'

// Página INTERNA "#estilos" (Fase 4, Paso 3): las 3 propuestas de identidad visual
// aplicadas a las mismas 3 pantallas. No tiene botón en la app (como Verificar).
//   #estilos                    → ficha que compara las 3 direcciones
//   #estilos/<a|b|c>/<pantalla> → maqueta: portada, explorar o pregunta
//   #estilos/leccion            → maqueta de la lección 1 de "Aprender" (Fase 4, Paso 4: solo el plan)
// Las maquetas usan el mapa de verdad con los colores de cada dirección.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings })

type StyleScreen = 'portada' | 'explorar' | 'pregunta'
const STYLE_SCREENS: StyleScreen[] = ['portada', 'explorar', 'pregunta']

interface StylesScreenProps {
  direction?: string
  screen?: string
}

function StylesScreen({ direction, screen }: StylesScreenProps) {
  if (direction === 'leccion') return <LessonMock />
  const d = direction ? directionById(direction) : undefined
  if (!d) return <Sheet />
  return <Mock key={`${d.id}-${screen}`} d={d} screen={STYLE_SCREENS.includes(screen as StyleScreen) ? (screen as StyleScreen) : 'portada'} />
}

/** Una maqueta: pone los colores de la dirección en el mapa mientras está abierta. */
function Mock({ d, screen }: { d: Direction; screen: StyleScreen }) {
  useDirectionFonts([d])
  const wide = useMediaQuery(WIDE_SCREEN)
  // Primero se cambian los colores del mapa y recién después se dibuja; al salir, vuelven los de siempre.
  const [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const restore = setMapPalette(d.map)
    setReady(true)
    return restore
  }, [d])
  if (!ready) return null
  return (
    <div className="flex h-dvh flex-col" style={{ ...textFont(d), background: d.colors.ground, color: d.colors.ink }}>
      {screen === 'portada' && <HomeMock d={d} wide={wide} />}
      {screen === 'explorar' && <ExploreMock d={d} wide={wide} />}
      {screen === 'pregunta' && <QuestionMock d={d} wide={wide} />}
    </div>
  )
}

// ── Portada ─────────────────────────────────────────────────────
const PATHS = [
  { id: 'aprende', title: 'Aprende', text: 'Lecciones cortas con el mapa. Recomendado si empiezas de cero.', badge: 'Empieza aquí' },
  { id: 'explora', title: 'Explora', text: 'Recorre el mapa a tu ritmo: toca calles, lugares y esquinas.' },
  { id: 'practica', title: 'Practica', text: 'Rondas de 10 preguntas para ponerte a prueba.' },
]

function HomeMock({ d, wide }: { d: Direction; wide: boolean }) {
  const c = d.colors
  const paths = (
    <div className="flex flex-col gap-3">
      {PATHS.map((p, i) => (
        <button key={p.id} type="button" className="flex items-start gap-3 p-4 text-left" style={{ ...cardStyle(d), ...(i === 0 ? { background: c.primary, color: c.onPrimary, border: `1px solid ${c.primary}` } : {}) }}>
          <span className="flex-1">
            <span className="flex items-center gap-2">
              <span style={{ ...displayFont(d), fontSize: 21 }}>{p.title}</span>
              {p.badge && (
                <span className="px-2 py-0.5 text-xs font-bold" style={{ background: c.support, color: d.id === 'b' ? '#ffffff' : c.ink, borderRadius: d.radius.button }}>{p.badge}</span>
              )}
            </span>
            <span className="mt-1 block text-[15px] leading-snug" style={{ color: i === 0 ? c.onPrimary : c.muted, opacity: i === 0 ? 0.92 : 1 }}>{p.text}</span>
          </span>
          <span aria-hidden="true" className="text-xl">→</span>
        </button>
      ))}
    </div>
  )
  const title = (
    <div>
      <h1 style={{ ...displayFont(d), fontSize: wide ? 44 : d.displayUpper ? 25 : 30 }}>El Centro Histórico de Trujillo, calle por calle</h1>
      <p className="mt-3 text-[17px] leading-relaxed" style={{ color: c.muted }}>
        Aprende el orden de las calles, sus sentidos, sus cruces y sus lugares, dentro de la Av. España.
      </p>
    </div>
  )
  return (
    <>
      <header style={{ background: c.field }} className="px-5 py-4">
        <Wordmark d={d} size={wide ? 30 : 26} inverse />
      </header>
      <Band d={d} />
      {wide ? (
        <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-center gap-12 px-10 py-8">
          <div className="flex flex-col gap-8">{title}{paths}</div>
          <div className="h-full max-h-[620px]"><OvalPicture d={d} model={model} width={480} height={600} /></div>
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-5 overflow-y-auto px-5 py-5">
          {title}
          <div className="h-[210px] shrink-0"><OvalPicture d={d} model={model} width={340} height={210} /></div>
          {paths}
        </main>
      )}
      <p className="px-5 pb-2 text-right text-[11px]" style={{ color: c.muted }}>Mapa: © OpenStreetMap contributors</p>
    </>
  )
}

// ── Explorar ────────────────────────────────────────────────────
function TopBar({ d, title }: { d: Direction; title: string }) {
  const c = d.colors
  return (
    <>
      <header className="flex items-center gap-3 px-3 py-2.5" style={{ background: c.field, color: c.onField }}>
        <span aria-hidden="true" className="text-xl">←</span>
        <span style={{ ...displayFont(d), fontSize: 19 }}>{title}</span>
        <span className="ml-2 flex-1 truncate px-4 py-2 text-[15px]" style={{ background: c.surface, color: c.muted, borderRadius: d.radius.button === '0px' ? '0px' : '999px' }}>
          Buscar calle, lugar o esquina…
        </span>
      </header>
      <Band d={d} />
    </>
  )
}

function ExploreMock({ d, wide }: { d: Direction; wide: boolean }) {
  const c = d.colors
  const intro = (
    <>
      <h2 style={{ ...displayFont(d), fontSize: 20 }}>Toca una calle, un lugar o una esquina</h2>
      <p className="mt-2 text-[15px] leading-relaxed" style={{ color: c.muted }}>
        Arrastra para moverte y pellizca para acercar. Las 8 portadas son las entradas al óvalo: elige una para mirar el mapa como si entraras por ahí.
      </p>
      <span className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 text-sm font-semibold" style={{ border: `1.5px solid ${c.primary}`, color: c.primary, borderRadius: d.radius.button }}>
        Perspectiva: Norte arriba ▾
      </span>
    </>
  )
  return (
    <>
      <TopBar d={d} title="Explorar" />
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[360px_minmax(0,1fr)]">
          <aside className="m-4 p-5" style={cardStyle(d)}>{intro}</aside>
          <section className="min-h-0"><MapBox selection /></section>
        </div>
      ) : (
        <>
          <section className="min-h-0 flex-1"><MapBox selection /></section>
          <aside className="p-4 pt-2" style={{ ...cardStyle(d), borderRadius: 0, borderLeft: 0, borderRight: 0 }}>
            <div className="mx-auto mb-2 h-1.5 w-12 rounded-full" style={{ background: c.line }} />
            {intro}
          </aside>
        </>
      )}
    </>
  )
}

function MapBox({ selection, question }: { selection?: boolean; question?: boolean }) {
  return (
    <QuizMap
      model={model}
      perspective={question ? 'entry:av-el-ejercito' : 'north'}
      names={!question} places
      selection={selection ? { kind: 'street', id: 'pizarro' } : question ? { kind: 'corner', id: 'junin-pizarro' } : null}
      focusEntries={question ? ['av-el-ejercito', 'av-mansiche'] : undefined}
    />
  )
}

// ── Una pregunta ────────────────────────────────────────────────
function QuestionMock({ d, wide }: { d: Direction; wide: boolean }) {
  const c = d.colors
  const chip = (text: string, strong = false) => (
    <span className="px-2.5 py-1 text-xs font-bold" style={{ background: strong ? c.field : c.surface, color: strong ? c.onField : c.ink, border: `1px solid ${strong ? c.field : c.line}`, borderRadius: d.radius.button }}>{text}</span>
  )
  const panel = (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex gap-1.5">{chip('Detective', true)}{chip('Medio')}</div>
      {/* Las preguntas van con la letra de texto: se leen mejor que la de títulos (sobre todo en A, que es en mayúsculas). */}
      <h2 className="font-bold leading-snug" style={{ ...textFont(d), fontSize: wide ? 22 : 19 }}>
        ¿Qué esquina es? Las pistas aparecen una por una. Toca la esquina cuando lo tengas claro.
      </h2>
      <p className="text-sm" style={{ color: c.muted }}>Mapa entrando por Av. El Ejército · sin nombres de calles</p>
      <div className="p-3" style={cardStyle(d)}>
        <ol className="flex flex-col gap-1.5 text-[15px]">
          <li><b style={{ color: c.accent }}>1.</b> Una de mis calles va hacia el lado de Mansiche.</li>
          <li><b style={{ color: c.accent }}>2.</b> Una de mis calles es Pizarro.</li>
        </ol>
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="text-sm font-semibold" style={{ color: c.muted }}>Si aciertas ahora: +3 puntos</span>
          <span className="w-auto"><button type="button" style={{ ...buttonStyle(d, 'secondary'), width: 'auto', minHeight: 40, fontSize: 14, padding: '6px 12px', whiteSpace: 'nowrap' }}>Ver otra pista (2 más)</button></span>
        </div>
      </div>
      <p className="p-3 text-[15px]" style={{ background: c.ground, border: `1px dashed ${c.line}`, borderRadius: d.radius.button }}>
        Elegiste una esquina. Si quieres cambiarla, toca otra.
      </p>
    </div>
  )
  const progress = (
    <header className="flex items-center gap-3 px-3 py-2" style={{ background: c.field, color: c.onField }}>
      <span aria-hidden="true" className="text-lg">✕</span>
      <div className="flex-1">
        <p className="text-xs font-bold">Pregunta 3 de 10</p>
        <div className="mt-1 h-2 overflow-hidden" style={{ background: 'rgba(255,255,255,0.3)', borderRadius: d.radius.button === '0px' ? 0 : 99 }}>
          <div className="h-full" style={{ width: '20%', background: d.id === 'b' ? c.primary : c.support }} />
        </div>
      </div>
    </header>
  )
  const action = (
    <div className="p-3" style={{ borderTop: `1px solid ${c.line}`, background: c.surface }}>
      <button type="button" style={buttonStyle(d, 'primary')}>Comprobar</button>
    </div>
  )
  return (
    <>
      {progress}
      <Band d={d} />
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[420px_minmax(0,1fr)]">
          <section className="flex min-h-0 flex-col" style={{ background: c.surface, borderRight: `1px solid ${c.line}` }}>
            <div className="flex-1 overflow-y-auto">{panel}</div>
            {action}
          </section>
          <section className="min-h-0"><MapBox question /></section>
        </div>
      ) : (
        <>
          <section className="h-[44vh] shrink-0"><MapBox question /></section>
          <section className="min-h-0 flex-1 overflow-y-auto" style={{ background: c.surface }}>{panel}</section>
          {action}
        </>
      )}
    </>
  )
}

// ── Maqueta de la lección 1 de "Aprender" (con el estilo actual de la app) ──
function LessonMock() {
  const wide = useMediaQuery(WIDE_SCREEN)
  const text = (
    <div className="flex flex-col gap-3 p-4 text-[16px] leading-relaxed text-stone-800">
      <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Lección 1 de 7</p>
      <h1 className="text-2xl font-extrabold text-stone-900">El óvalo y la muralla</h1>
      <p>El Centro Histórico de Trujillo es todo lo que queda dentro de la <b>Av. España</b>: el óvalo resaltado en el mapa.</p>
      <p>Esa avenida sigue el trazo de la muralla que rodeó la ciudad desde fines del siglo XVII. Por eso esta app se llama <b>Intramuros</b>: «dentro de los muros».</p>
      <p>La Av. España es de doble sentido, y a ella llegan 8 avenidas de afuera: son las <b>portadas</b>, las puertas del óvalo.</p>
    </div>
  )
  const steps = (
    <div className="flex items-center gap-1.5 px-4" aria-label="Lección 1 de 7">
      {Array.from({ length: 7 }, (_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i === 0 ? 'bg-amber-600' : 'bg-stone-200'}`} />)}
    </div>
  )
  const action = (
    <div className="flex gap-2 border-t border-stone-200 bg-white p-3">
      <button type="button" className="min-h-[48px] flex-1 rounded-xl bg-[#1f2d4d] px-4 font-semibold text-white">Siguiente: 3 preguntas →</button>
    </div>
  )
  const map = (
    <QuizMap model={model} perspective="entry:av-el-ejercito" names places={false} onlyNames={['av-espana']} selection={null} highlights={[{ kind: 'street', id: 'av-espana' }]} />
  )
  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <header className="flex items-center gap-3 border-b border-stone-300 bg-white px-3 py-2">
        <span aria-hidden="true" className="text-lg text-amber-900">✕</span>
        <span className="text-sm font-semibold text-stone-700">Aprender</span>
      </header>
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[440px_minmax(0,1fr)]">
          <section className="flex min-h-0 flex-col bg-white pt-3">{steps}<div className="flex-1 overflow-y-auto">{text}</div>{action}</section>
          <section className="min-h-0">{map}</section>
        </div>
      ) : (
        <>
          <section className="h-[42vh] shrink-0">{map}</section>
          <section className="min-h-0 flex-1 overflow-y-auto bg-white pt-3">{steps}{text}</section>
          {action}
        </>
      )}
    </main>
  )
}

// ── Ficha que compara las 3 ─────────────────────────────────────
function Sheet() {
  useDirectionFonts(DIRECTIONS)
  return (
    <main className="min-h-dvh bg-white px-4 py-6 text-stone-900 sm:px-8">
      <h1 className="text-2xl font-extrabold">Identidad visual: 3 propuestas</h1>
      <p className="mt-1 max-w-3xl text-stone-600">
        Página interna. Cada dirección se aplica a la portada, a Explorar y a una pregunta. Las tipografías son gratuitas (Google Fonts);
        para usarlas en la app se copian sus archivos al proyecto, sin instalar librerías.
      </p>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {DIRECTIONS.map((d) => <DirectionCard key={d.id} d={d} />)}
      </div>
    </main>
  )
}

function DirectionCard({ d }: { d: Direction }) {
  const c = d.colors
  const pairs = contrastPairs(d)
  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-stone-200" style={textFont(d)}>
      <div className="px-4 py-4" style={{ background: c.field }}><Wordmark d={d} size={26} inverse /></div>
      <Band d={d} />
      <div className="flex flex-col gap-4 p-4" style={{ background: c.ground, color: c.ink }}>
        <div>
          <h2 style={{ ...displayFont(d), fontSize: 22 }}>{d.letter} · {d.name}</h2>
          <p className="mt-1 text-[15px] leading-relaxed" style={{ color: c.muted }}>{d.idea}</p>
        </div>
        <div>
          <h3 className="text-sm font-bold">Paleta</h3>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {d.swatches.map((s) => (
              <li key={s.hex} className="flex items-center gap-2 text-sm">
                <span className="h-7 w-10 shrink-0 rounded border border-black/10" style={{ background: s.hex }} />
                <span><b>{s.name}</b> <span style={{ color: c.muted }}>{s.hex} · {s.use}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="text-sm font-bold">Tipografías (gratuitas, de Google Fonts)</h3>
          <p className="mt-1" style={{ ...displayFont(d), fontSize: 24 }}>{d.display.family}</p>
          <p className="text-[15px]">{d.text.family}: textos, botones y preguntas. «¿Hacia dónde puedes doblar en Pizarro?»</p>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">Botones y tarjetas</h3>
          <button type="button" style={buttonStyle(d, 'primary')}>Comprobar</button>
          <button type="button" style={buttonStyle(d, 'secondary')}>Ver otra pista</button>
          <div className="p-3 text-[15px]" style={cardStyle(d)}>Una tarjeta: aquí van las pistas, la explicación o un lugar.</div>
        </div>
        <div>
          <h3 className="text-sm font-bold">Mapa y portadas</h3>
          <div className="mt-1 h-[220px]" style={{ background: d.map.background }}><OvalPicture d={d} model={model} width={320} height={220} /></div>
        </div>
        <div>
          <h3 className="text-sm font-bold">Contraste (mínimo 4,5 en textos; 3 en formas del mapa)</h3>
          <ul className="mt-1 text-[13px]">
            {pairs.map((p) => (
              <li key={p.what}>{contrast(p.fg, p.bg) >= p.min ? '✓' : '✗'} {p.what}: {contrast(p.fg, p.bg).toFixed(1)}</li>
            ))}
          </ul>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm font-semibold">
          {(['portada', 'explorar', 'pregunta'] as const).map((s) => (
            <a key={s} href={`#estilos/${d.id}/${s}`} className="underline" style={{ color: c.accent }}>Ver {s}</a>
          ))}
        </nav>
      </div>
    </section>
  )
}

export default StylesScreen
