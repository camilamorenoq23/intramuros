import { useState } from 'react'
import HomeScreen from './screens/HomeScreen.tsx'
import VerifyScreen from './screens/VerifyScreen.tsx'

// Componente raíz: decide qué pantalla mostrar.
// (Por ahora basta con una variable de estado; no hace falta un "router".)
type Screen = 'home' | 'verify'

function App() {
  const [screen, setScreen] = useState<Screen>('home')

  if (screen === 'verify') return <VerifyScreen onBack={() => setScreen('home')} />
  return <HomeScreen onVerify={() => setScreen('verify')} />
}

export default App
