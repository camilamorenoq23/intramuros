import { useEffect, useState } from 'react'
import HomeScreen from './screens/HomeScreen.tsx'
import MockupScreen, { type MockupFocus, type MockupOption } from './screens/MockupScreen.tsx'
import VerifyScreen from './screens/VerifyScreen.tsx'

// Componente raíz: decide qué pantalla mostrar.
// La pantalla se guarda en el "hash" de la dirección (lo que va después de #),
// así cada pantalla tiene su propio enlace: por ejemplo …/#maqueta/plaza.
// (Por ahora basta con esto; no hace falta un "router".)

const FOCUSES: MockupFocus[] = ['completo', 'plaza', 'recreo', 'gamarra']
const OPTIONS: MockupOption[] = ['transito', 'panel']

type Route =
  | { screen: 'home' }
  | { screen: 'verify' }
  | { screen: 'mockup'; focus: MockupFocus; option?: MockupOption }

function readRoute(): Route {
  const [screen, detail, extra] = window.location.hash.replace(/^#\/?/, '').split('/')
  if (screen === 'verificar') return { screen: 'verify' }
  if (screen === 'maqueta') {
    const focus = FOCUSES.find((f) => f === detail) ?? 'completo'
    const option = OPTIONS.find((o) => o === extra)
    return { screen: 'mockup', focus, option }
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

  if (route.screen === 'verify') return <VerifyScreen onBack={() => go('')} />
  if (route.screen === 'mockup') {
    return (
      <MockupScreen
        focus={route.focus} option={route.option}
        onFocus={(f) => go(`maqueta/${f}`)} onBack={() => go('')}
      />
    )
  }
  return <HomeScreen onVerify={() => go('verificar')} onMockup={() => go('maqueta')} />
}

export default App
