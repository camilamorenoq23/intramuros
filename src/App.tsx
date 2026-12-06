import { useEffect, useState } from 'react'
import type { MapTarget } from './logic/explore.ts'
import type { PerspectiveId } from './logic/perspective.ts'
import ExploreScreen, { type ExploreInitial } from './screens/ExploreScreen.tsx'
import HomeScreen from './screens/HomeScreen.tsx'
import QuizMockupScreen, { type QuizMockVariant } from './screens/QuizMockupScreen.tsx'
import VerifyScreen from './screens/VerifyScreen.tsx'

// Componente raíz: decide qué pantalla mostrar.
// La pantalla se guarda en el "hash" de la dirección (lo que va después de #),
// así cada pantalla tiene su propio enlace. Explorar acepta además un estado
// inicial (sirve para compartir un enlace y para las capturas):
//   #explorar/calle/pizarro · #explorar/lugar/catedral-de-trujillo
//   #explorar/esquina/junin-pizarro · #explorar/entrada/av-peru
//   #explorar/perspectiva/clasica (o norte, o av-peru) · #explorar/fantasma
// Maqueta de las preguntas (Fase 3, Paso A; sin botón en la portada):
//   #maqueta-preguntas/escalera · …/escalera-respondida · …/cruces · …/cruces-respondida · …/resumen

type Route =
  | { screen: 'home' }
  | { screen: 'verify' }
  | { screen: 'quiz-mock'; variant: QuizMockVariant }
  | { screen: 'explore'; initial: ExploreInitial; key: string }

const TARGET_KINDS: Record<string, MapTarget['kind']> = {
  calle: 'street', lugar: 'landmark', esquina: 'corner', entrada: 'entry',
}

function readRoute(): Route {
  const hash = window.location.hash.replace(/^#\/?/, '')
  const [screen, kind, id] = hash.split('/')
  if (screen === 'verificar') return { screen: 'verify' }
  if (screen === 'maqueta-preguntas') {
    const variants: QuizMockVariant[] = ['escalera', 'escalera-respondida', 'cruces', 'cruces-respondida', 'resumen']
    return { screen: 'quiz-mock', variant: variants.find((v) => v === kind) ?? 'escalera' }
  }
  // "#maqueta" era la maqueta de los Pasos A y B: ahora lleva a Explorar.
  if (screen === 'explorar' || screen === 'maqueta') {
    const initial: ExploreInitial = {}
    if (kind && id && TARGET_KINDS[kind]) initial.target = { kind: TARGET_KINDS[kind], id } as MapTarget
    if (kind === 'perspectiva' && id) {
      // "imagen" es el nombre viejo de "clasica": se acepta para no romper enlaces guardados.
      const classic = id === 'clasica' || id === 'imagen'
      initial.perspective = (classic ? 'classic' : id === 'norte' ? 'north' : `entry:${id}`) as PerspectiveId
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

  if (route.screen === 'quiz-mock') return <QuizMockupScreen variant={route.variant} onExit={() => go('')} />
  if (route.screen === 'verify') return <VerifyScreen onBack={() => go('')} />
  if (route.screen === 'explore') return <ExploreScreen key={route.key} initial={route.initial} onBack={() => go('')} />
  return <HomeScreen onExplore={() => go('explorar')} />
}

export default App
