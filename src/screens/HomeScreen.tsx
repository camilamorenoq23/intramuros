import { useState } from 'react'
import { HomeOval, type HomeHighlight } from '../components/identity/HomeOval.tsx'
import { ArchMark, Band, Wordmark } from '../components/identity/IdentityParts.tsx'
import { useMediaQuery, WIDE_SCREEN } from '../components/useMediaQuery.ts'
import * as data from '../data/index.ts'
import { buildCityMap } from '../logic/cityMap.ts'

// Portada de la app, con la identidad "Ciudad amurallada": la banda de la muralla con el
// logotipo, el óvalo con sus portadas y los caminos para empezar (Explorar, Aprender, Practicar).
// Al pasar el cursor (o enfocar con el teclado) un camino, el óvalo muestra de qué se trata.
// La herramienta interna "Verificar" no tiene botón aquí: se abre escribiendo #verificar.

const model = buildCityMap({ ...data, areas: data.mapAreas, buildings: data.landmarkBuildings, references: data.referencePoints })

export interface HomePath {
  id: 'explorar' | 'aprender' | 'practicar'
  title: string
  text: string
  /** El camino recomendado se ve destacado y lleva una etiqueta ("Empieza aquí"). */
  badge?: string
  onClick: () => void
}

function HomeScreen({ paths }: { paths: HomePath[] }) {
  const wide = useMediaQuery(WIDE_SCREEN)
  const [highlight, setHighlight] = useState<HomeHighlight>(null)
  const list = (
    <nav className="flex flex-col gap-3" aria-label="Caminos">
      {paths.map((p) => {
        const strong = !!p.badge
        return (
          <button
            key={p.id} type="button" onClick={p.onClick}
            onMouseEnter={() => setHighlight(p.id)} onMouseLeave={() => setHighlight(null)}
            onFocus={() => setHighlight(p.id)} onBlur={() => setHighlight(null)}
            className={`flex items-start gap-3 rounded-card border p-4 text-left ${
              strong ? 'btn-wall border-wall' : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-ground'
            }`}
          >
            <span className="flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="title-display text-[21px]">{p.title}</span>
                {p.badge && <span className="rounded-btn bg-ochre px-2 py-0.5 text-xs font-bold text-ink">{p.badge}</span>}
              </span>
              <span className={`mt-1 block text-[15px] leading-snug ${strong ? 'text-on-wall' : 'text-muted'}`}>{p.text}</span>
            </span>
            <span aria-hidden="true" className="text-xl">→</span>
          </button>
        )
      })}
    </nav>
  )
  const title = (
    <div>
      <h1 className="title-display text-ink" style={{ fontSize: wide ? 44 : 25 }}>El Centro Histórico de Trujillo, calle por calle</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-muted">
        Aprende el orden de las calles, sus sentidos, sus cruces y sus lugares, dentro de la Av. España.
      </p>
    </div>
  )
  return (
    <div className="flex min-h-dvh flex-col bg-ground text-ink">
      <header className="bg-wall px-5 py-4">
        <Wordmark size={wide ? 30 : 26} inverse />
      </header>
      <Band />
      {wide ? (
        <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-10 px-10 py-6">
          <div className="flex flex-col gap-8">{title}{list}</div>
          {/* El óvalo, lo más grande que quepa, centrado en su columna */}
          <div className="flex h-[min(calc(100dvh-150px),780px)] min-h-[420px] items-center justify-center"><HomeOval model={model} highlight={highlight} /></div>
        </main>
      ) : (
        <main className="flex flex-1 flex-col gap-5 px-5 py-5">
          {title}
          <div className="mx-auto h-[350px] w-full max-w-[360px] shrink-0"><HomeOval model={model} highlight={highlight} /></div>
          {list}
        </main>
      )}
      <footer className="flex items-center justify-end gap-1.5 px-5 pb-3 text-[11px] text-muted">
        <ArchMark size={12} />
        <span>Mapa: © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors</span>
      </footer>
    </div>
  )
}

export default HomeScreen
