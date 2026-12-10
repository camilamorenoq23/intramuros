import { lazy, Suspense, useEffect, useState } from 'react'
import type { MapTarget } from './logic/explore.ts'
import type { SessionConfig, SessionLevel } from './logic/questions/engine.ts'
import { QUESTION_TYPES, type QuestionType } from './logic/questions/types.ts'
import { LESSONS, lessonByNumber } from './logic/lessons.ts'
import { parsePerspective } from './logic/perspective.ts'
import { useProgress } from './logic/questions/progress.ts'
import type { ExploreInitial } from './screens/ExploreScreen.tsx'
import HomeScreen from './screens/HomeScreen.tsx'

// Carga diferida (Fase 7, Paso A): la portada llega sola, sin el código de las demás pantallas.
// Cada pantalla se baja la primera vez que se abre (Explorar, Aprender, Practicar, Recorrido...).
const ExploreScreen = lazy(() => import('./screens/ExploreScreen.tsx'))
const LearnMenuScreen = lazy(() => import('./screens/LearnMenuScreen.tsx'))
const LessonScreen = lazy(() => import('./screens/LessonScreen.tsx'))
const PracticeMenuScreen = lazy(() => import('./screens/PracticeMenuScreen.tsx'))
const QuizScreen = lazy(() => import('./screens/QuizScreen.tsx'))
const TourScreen = lazy(() => import('./screens/TourScreen.tsx'))
const VerifyScreen = lazy(() => import('./screens/VerifyScreen.tsx'))

// Galería interna de fichas (Fase 5, Paso B): SOLO en desarrollo (npm run dev). En la versión
// publicada esta línea queda en null y la pantalla ni siquiera se incluye.
const ReviewCardsScreen = import.meta.env.DEV ? lazy(() => import('./screens/ReviewCardsScreen.tsx')) : null
// Galería de Balú, el Guardián del recorrido (Fase 6): también SOLO en desarrollo (#revisar-balu).
const GuardianGalleryScreen = import.meta.env.DEV ? lazy(() => import('./screens/GuardianGalleryScreen.tsx')) : null

// Componente raíz: decide qué pantalla mostrar.
// La pantalla se guarda en el "hash" de la dirección (lo que va después de #),
// así cada pantalla tiene su propio enlace. Explorar acepta además un estado
// inicial (sirve para compartir un enlace y para las capturas):
//   #explorar/calle/pizarro · #explorar/lugar/catedral-de-trujillo
//   #explorar/esquina/junin-pizarro · #explorar/entrada/av-peru · #explorar/acceso/av-28-de-julio
//   #explorar/perspectiva/norte (o av-peru, u otra entrada) · #explorar/fantasma
// Practicar (Fase 3): #practicar es el menú; una ronda es #practicar/<tipo>/<nivel>/<semilla>,
// por ejemplo #practicar/mezcla/medio/1234 o #practicar/detective/dificil/7 (la semilla
// decide qué preguntas salen: la misma semilla da la misma ronda).
// Aprender (Fase 4, Paso 4): #aprender es la lista de lecciones; #aprender/1 a #aprender/8, cada lección.
// Recorrido guiado (Fase 6): #recorrido, un paseo a pie con Balú desde los lugares que conoces.

type Route =
  | { screen: 'home' }
  | { screen: 'verify' }
  | { screen: 'review'; id?: string }
  | { screen: 'guardian' }
  | { screen: 'tour'; key: string }
  | { screen: 'practice' }
  | { screen: 'learn' }
  | { screen: 'lesson'; number: number; key: string }
  | { screen: 'quiz'; config: SessionConfig; seed: number; key: string }
  | { screen: 'explore'; initial: ExploreInitial; key: string }

/** Adónde vuelve Explorar si se abrió desde "Ver en el mapa" de una ronda. */
const BACK_KEY = 'intramuros-volver'

const TARGET_KINDS: Record<string, MapTarget['kind']> = {
  calle: 'street', lugar: 'landmark', esquina: 'corner', entrada: 'entry', acceso: 'access', referencia: 'reference',
}

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  const [screen, kind, id] = hash.split('/')
  if (screen === 'verificar') return { screen: 'verify' }
  if (screen === 'revisar-fichas' && ReviewCardsScreen) return { screen: 'review', id: kind }
  if (screen === 'revisar-balu' && GuardianGalleryScreen) return { screen: 'guardian' }
  // Recorrido guiado (Fase 6): #recorrido. ("#maqueta-recorrido", la maqueta del Paso A, lleva ahí.)
  if (screen === 'recorrido' || screen === 'maqueta-recorrido') return { screen: 'tour', key: String(Date.now()) }
  if (screen === 'aprender') {
    const n = Number(kind)
    return lessonByNumber(n) ? { screen: 'lesson', number: n, key: hash } : { screen: 'learn' }
  }
  if (screen === 'practicar') {
    const levels: SessionLevel[] = ['facil', 'medio', 'dificil', 'mezcla']
    const type = kind === 'mezcla' ? 'mezcla' : QUESTION_TYPES.find((t) => t === kind)
    const level = levels.find((l) => l === id)
    if (!type || !level) return { screen: 'practice' }
    const seed = Number(hash.split('/')[3]) || 1
    return { screen: 'quiz', config: { type: type as QuestionType | 'mezcla', level }, seed, key: hash }
  }
  // "#maqueta" era la maqueta de los Pasos A y B: ahora lleva a Explorar.
  if (screen === 'explorar' || screen === 'maqueta') {
    const initial: ExploreInitial = {}
    if (kind && id && TARGET_KINDS[kind]) initial.target = { kind: TARGET_KINDS[kind], id } as MapTarget
    if (kind === 'perspectiva' && id) {
      // Los enlaces viejos de la "Vista clásica" (clasica, imagen) llevan a "Norte arriba".
      initial.perspective = parsePerspective(id)
    }
    if (kind === 'fantasma') initial.ghost = true
    return { screen: 'explore', initial, key: hash }
  }
  return { screen: 'home' }
}

/** Mientras baja una pantalla: el fondo de la app, sin nada que salte. */
const Loading = () => <div className="min-h-dvh bg-ground" aria-busy="true" />

function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Screens />
    </Suspense>
  )
}

function Screens() {
  const [route, setRoute] = useState<Route>(readRoute)
  // Dos selectores simples (números): así la portada solo se vuelve a dibujar si cambian.
  const lessonsDone = useProgress((s) => LESSONS.filter((l) => s.lessons[l.id]).length)
  const attemptCount = useProgress((s) => s.attempts.length)
  const tourTouched = useProgress((s) => s.tour.finished > 0 || s.tour.skippedAt !== null)

  useEffect(() => {
    const onChange = () => setRoute(readRoute())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const go = (hash: string) => {
    window.location.hash = hash
  }

  const newSeed = () => Math.floor(Math.random() * 1e6)
  const start = (c: SessionConfig) => go(`practicar/${c.type}/${c.level}/${newSeed()}`)
  if (route.screen === 'learn') return <LearnMenuScreen onOpen={(n) => go(`aprender/${n}`)} onTour={() => go('recorrido')} onBack={() => go('')} />
  if (route.screen === 'lesson') {
    return (
      <LessonScreen
        key={route.key} lesson={lessonByNumber(route.number)!}
        onExit={() => go('aprender')} onOpen={(n) => go(`aprender/${n}`)} onPractice={() => go('practicar')}
      />
    )
  }
  if (route.screen === 'practice') return <PracticeMenuScreen onStart={start} onBack={() => go('')} />
  if (route.screen === 'quiz') {
    return (
      <QuizScreen
        key={route.key} config={route.config} seed={route.seed} routeKey={route.key}
        onExit={() => go('practicar')}
        onAnotherRound={() => start(route.config)}
        onShowOnMap={(link) => {
          // Al volver de Explorar ("←"), se regresa al resumen de esta ronda.
          sessionStorage.setItem(BACK_KEY, route.key)
          go(link)
        }}
      />
    )
  }
  if (route.screen === 'verify') return <VerifyScreen onBack={() => go('')} />
  if (route.screen === 'review' && ReviewCardsScreen) {
    return <ReviewCardsScreen id={route.id} onGo={(id) => go(`revisar-fichas/${id}`)} />
  }
  if (route.screen === 'guardian' && GuardianGalleryScreen) return <GuardianGalleryScreen />
  if (route.screen === 'tour') {
    return (
      <TourScreen
        key={route.key} onExit={() => go('')} onSkip={() => go('aprender')} onLesson={() => go('aprender/1')} onExplore={() => go('explorar')}
      />
    )
  }
  if (route.screen === 'explore') {
    const back = () => {
      const to = sessionStorage.getItem(BACK_KEY)
      sessionStorage.removeItem(BACK_KEY)
      go(to ?? '')
    }
    return <ExploreScreen key={route.key} initial={route.initial} onBack={back} />
  }
  // Primera visita (sin lecciones, respuestas ni recorrido guardados): se recomienda empezar
  // por Aprender, y "Empieza aquí" abre primero el recorrido guiado (Fase 6, Paso B), que
  // termina proponiendo la Lección 1.
  const firstVisit = lessonsDone === 0 && attemptCount === 0 && !tourTouched
  const lessonsLeft = LESSONS.length - lessonsDone
  return (
    <HomeScreen
      paths={[
        { id: 'explorar', title: 'Explorar', text: 'Recorre el mapa a tu ritmo: toca calles, lugares y esquinas.', onClick: () => go('explorar') },
        {
          id: 'aprender', title: 'Aprender',
          text: firstVisit
            ? `Empieza con un paseo guiado por el centro, desde un lugar que ya conoces. Después, ${LESSONS.length} lecciones cortas.`
            : lessonsLeft > 0
              ? `${LESSONS.length} lecciones cortas. Terminaste ${lessonsDone} de ${LESSONS.length}.`
              : `Terminaste las ${LESSONS.length} lecciones. Puedes repasarlas cuando quieras.`,
          badge: firstVisit ? 'Empieza aquí' : undefined,
          onClick: () => go(firstVisit ? 'recorrido' : 'aprender'),
        },
        { id: 'practicar', title: 'Practicar', text: 'Rondas de 10 preguntas para ponerte a prueba.', onClick: () => go('practicar') },
      ]}
    />
  )
}

export default App
