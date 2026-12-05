// Portada de la app. Diseño "mobile first": primero para celular,
// y con prefijos sm:/md: se agranda en pantallas más anchas.
function HomeScreen() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-stone-50 px-6 text-center">
      <h1 className="text-5xl font-extrabold tracking-tight text-amber-800 sm:text-6xl md:text-7xl">
        Intramuros
      </h1>
      <p className="mt-4 max-w-md text-lg text-stone-600 sm:text-xl">
        Domina el Centro de Trujillo
      </p>
    </main>
  )
}

export default HomeScreen
