// Portada de la app. Diseño "mobile first": primero para celular,
// y con prefijos sm:/md: se agranda en pantallas más anchas.

interface HomeScreenProps {
  onVerify: () => void
  onExplore: () => void
}

function HomeScreen({ onVerify, onExplore }: HomeScreenProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <h1 className="text-5xl font-extrabold tracking-tight text-amber-800 sm:text-6xl md:text-7xl">
        Intramuros
      </h1>
      <p className="mt-4 max-w-md text-lg text-stone-600 sm:text-xl">
        Domina el Centro de Trujillo
      </p>
      <button
        type="button"
        onClick={onExplore}
        className="mt-10 rounded-xl bg-[#1f2d4d] px-5 py-3 font-semibold text-white hover:bg-[#2c3e66]"
      >
        Explorar el mapa
      </button>
      <button
        type="button"
        onClick={onVerify}
        className="mt-6 text-sm font-semibold text-stone-500 underline hover:text-amber-800"
      >
        Verificar datos del mapa (herramienta interna)
      </button>
    </main>
  )
}

export default HomeScreen
