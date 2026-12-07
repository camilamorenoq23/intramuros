import { useMemo, useState } from 'react'
import type { MapTarget } from '../logic/explore.ts'
import { search, type SearchItem } from '../logic/search.ts'

// Buscador de calles, lugares, entradas y esquinas (funciona sin tildes).
// Al elegir un resultado, el mapa viaja hasta él y lo resalta.

interface SearchBoxProps {
  index: SearchItem[]
  onPick: (target: MapTarget) => void
}

const KIND_MARK: Record<MapTarget['kind'], string> = { street: '▬', landmark: '●', corner: '✚', entry: '↑', block: '■' }

function SearchBox({ index, onPick }: SearchBoxProps) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const results = useMemo(() => search(index, query), [index, query])

  const pick = (item: SearchItem) => {
    onPick(item.target)
    setQuery('')
    setOpen(false)
    ;(document.activeElement as HTMLElement | null)?.blur() // cierra el teclado del celular
  }

  return (
    <div className="relative min-w-0 flex-1">
      <input
        type="search" value={query} placeholder="Buscar calle, lugar o esquina…"
        aria-label="Buscar calle, lugar o esquina" autoComplete="off"
        onChange={(e) => {
          setQuery(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setActive((a) => Math.min(results.length - 1, a + 1))
          else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1))
          else if (e.key === 'Enter' && results[active]) pick(results[active])
          else if (e.key === 'Escape') setQuery('')
        }}
        className="h-9 w-full rounded-full border border-stone-300 bg-stone-50 px-3.5 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-amber-500 focus:bg-white"
      />
      {open && query.trim() && (
        <ul className="absolute left-0 right-0 top-11 z-40 max-h-[60vh] overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-xl" role="listbox">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-stone-500">No encontré nada con “{query}”.</li>}
          {results.map((r, i) => (
            <li key={`${r.target.kind}-${r.target.id}`} role="option" aria-selected={i === active}>
              <button
                type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(r)}
                className={`flex min-h-[44px] w-full items-center gap-3 px-3 text-left ${i === active ? 'bg-amber-50' : 'hover:bg-stone-50'}`}
              >
                <span className="w-4 text-center text-xs text-[#1f2d4d]" aria-hidden="true">{KIND_MARK[r.target.kind]}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-stone-900">{r.label}</span>
                  <span className="block truncate text-xs text-stone-500">{r.detail}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default SearchBox
