// Portada de la app. Diseño "mobile first": primero para celular,
// y con prefijos sm:/md: se agranda en pantallas más anchas.

// La herramienta interna "Verificar" no tiene botón aquí: se abre escribiendo #verificar.

interface HomeScreenProps {
  onExplore: () => void
  onPractice: () => void
}

function HomeScreen({ onExplore, onPractice }: HomeScreenProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <h1 className="text-5xl font-extrabold tracking-tight text-amber-800 sm:text-6xl md:text-7xl">
        Intramuros
      </h1>
      <p className="mt-4 max-w-md text-lg text-stone-600 sm:text-xl">
        Domina el Centro de Trujillo
      </p>
      <div className="mt-10 flex w-full max-w-xs flex-col gap-3">
        <button
          type="button"
          onClick={onPractice}
          className="min-h-[52px] rounded-xl bg-[#1f2d4d] px-5 py-3 text-lg font-semibold text-white hover:bg-[#2c3e66]"
        >
          Practicar
        </button>
        <button
          type="button"
          onClick={onExplore}
          className="min-h-[52px] rounded-xl border-2 border-[#1f2d4d] bg-white px-5 py-3 font-semibold text-[#1f2d4d] hover:bg-stone-100"
        >
          Explorar el mapa
        </button>
      </div>
    </main>
  )
}

export default HomeScreen
