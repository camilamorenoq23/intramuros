import { useEffect, useState } from 'react'
import type { MapTarget } from './logic/explore.ts'
import type { SessionConfig, SessionLevel } from './logic/questions/engine.ts'
import { QUESTION_TYPES, type QuestionType } from './logic/questions/types.ts'
import { parsePerspective } from './logic/perspective.ts'
import ExploreScreen, { type ExploreInitial } from './screens/ExploreScreen.tsx'
import HomeScreen from './screens/HomeScreen.tsx'
import PracticeMenuScreen from './screens/PracticeMenuScreen.tsx'
import QuizScreen from './screens/QuizScreen.tsx'
import StylesScreen from './screens/StylesScreen.tsx'
import VerifyScreen from './screens/VerifyScreen.tsx'

// Componente raíz: decide qué pantalla mostrar.
// La pantalla se guarda en el "hash" de la dirección (lo que va después de #),
// así cada pantalla tiene su propio enlace. Explorar acepta además un estado
// inicial (sirve para compartir un enlace y para las capturas):
//   #explorar/calle/pizarro · #explorar/lugar/catedral-de-trujillo
//   #explorar/esquina/junin-pizarro · #explorar/entrada/av-peru
//   #explorar/perspectiva/norte (o av-peru, u otra entrada) · #explorar/fantasma
// Practicar (Fase 3): #practicar es el menú; una ronda es #practicar/<tipo>/<nivel>/<semilla>,
// por ejemplo #practicar/mezcla/medio/1234 o #practicar/detective/dificil/7 (la semilla
// decide qué preguntas salen: la misma semilla da la misma ronda).
// Estilos (Fase 4, interna, sin botón): #estilos compara las 3 propuestas de identidad;
// #estilos/<a|b|c>/<portada|explorar|pregunta> muestra una maqueta.

type Route =
  | { screen: 'home' }
  | { screen: 'verify' }
  | { screen: 'styles'; direction?: string; page?: string; key: string }
  | { screen: 'practice' }
  | { screen: 'quiz'; config: SessionConfig; seed: number; key: string }
  | { screen: 'explore'; initial: ExploreInitial; key: string }

/** Adónde vuelve Explorar si se abrió desde "Ver en el mapa" de una ronda. */
const BACK_KEY = 'intramuros-volver'

const TARGET_KINDS: Record<string, MapTarget['kind']> = {
  calle: 'street', lugar: 'landmark', esquina: 'corner', entrada: 'entry',
}

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  const [screen, kind, id] = hash.split('/')
  if (screen === 'verificar') return { screen: 'verify' }
  if (screen === 'estilos') return { screen: 'styles', direction: kind, page: id, key: hash }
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

function App() {
  const [route, setRoute] = useState<Route>(readRoute)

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
  if (route.screen === 'styles') return <StylesScreen key={route.key} direction={route.direction} screen={route.page} />
  if (route.screen === 'explore') {
    const back = () => {
      const to = sessionStorage.getItem(BACK_KEY)
      sessionStorage.removeItem(BACK_KEY)
      go(to ?? '')
    }
    return <ExploreScreen key={route.key} initial={route.initial} onBack={back} />
  }
  return <HomeScreen onExplore={() => go('explorar')} onPractice={() => go('practicar')} />
}

export default App
