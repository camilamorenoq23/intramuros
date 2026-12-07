import type { ReactNode } from 'react'
import type { EntryPoint } from '../data/types.ts'
import type { PerspectiveId } from '../logic/perspective.ts'
import type { MapLayers } from '../logic/settingsStore.ts'

// Menús flotantes del mapa: "Perspectiva" y "Capas".

/** Ventanita que se cierra al tocar afuera. */
export function Popover({ onClose, className = '', children }: { onClose: () => void; className?: string; children: ReactNode }) {
  return (
    <>
      <div data-ui className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div data-ui role="dialog" className={`absolute z-40 rounded-2xl border border-stone-200 bg-white p-2 shadow-xl ${className}`}>
        {children}
      </div>
    </>
  )
}

interface PerspectiveMenuProps {
  value: PerspectiveId
  entries: EntryPoint[]
  onPick: (id: PerspectiveId) => void
  onClose: () => void
}

export function PerspectiveMenu({ value, entries, onPick, onClose }: PerspectiveMenuProps) {
  const option = (id: PerspectiveId, label: string, hint?: string) => (
    <button
      key={id} type="button" role="menuitemradio" aria-checked={value === id}
      onClick={() => {
        onPick(id)
        onClose()
      }}
      className={`flex min-h-[40px] w-full items-center justify-between gap-3 rounded-lg px-3 text-left text-sm ${
        value === id ? 'bg-[#1f2d4d] font-semibold text-white' : 'text-stone-800 hover:bg-stone-100'
      }`}
    >
      <span>{label}</span>
      {hint && <span className={`text-xs ${value === id ? 'text-white/70' : 'text-stone-400'}`}>{hint}</span>}
    </button>
  )
  return (
    <Popover onClose={onClose} className="left-2 top-14 max-h-[70vh] w-64 overflow-y-auto">
      <div role="menu" aria-label="Perspectiva">
        {option('north', 'Norte arriba', 'como los mapas del celular')}
        <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-wide text-stone-500">Entrar por…</p>
        {entries.map((e) => option(`entry:${e.id}`, e.name))}
        {/* El giro libre no se elige de la lista: se hace con los dedos o con "Girar". */}
        <p className={`mx-1 mt-2 rounded-lg px-2 py-2 text-xs ${value === 'free' ? 'bg-[#1f2d4d] font-semibold text-white' : 'bg-stone-50 text-stone-600'}`}>
          <span className="font-semibold">Giro libre:</span> gira el mapa con dos dedos (en la compu, con el control "Girar").
        </p>
      </div>
    </Popover>
  )
}

interface LayersMenuProps {
  layers: MapLayers
  reducedMotion: boolean
  ghost: boolean
  onLayer: (layer: keyof MapLayers, on: boolean) => void
  onGhost: (on: boolean) => void
  onClose: () => void
}

const LAYER_LABELS: [keyof MapLayers, string][] = [
  ['names', 'Nombres de calles'],
  ['arrows', 'Flechas de sentido'],
  ['places', 'Lugares'],
  ['buildings', 'Edificios'],
  ['context', 'Contexto exterior'],
  ['traffic', 'Tránsito animado'],
]

export function LayersMenu({ layers, reducedMotion, ghost, onLayer, onGhost, onClose }: LayersMenuProps) {
  return (
    <Popover onClose={onClose} className="right-2 top-14 w-64">
      <p className="px-2 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wide text-stone-500">Capas</p>
      {LAYER_LABELS.map(([key, label]) => {
        const disabled = key === 'traffic' && reducedMotion
        return (
          <Switch key={key} label={label} checked={layers[key] && !disabled} disabled={disabled} onChange={(on) => onLayer(key, on)}>
            {disabled && <span className="block text-[11px] text-stone-400">Apagado: tu dispositivo pide reducir el movimiento.</span>}
          </Switch>
        )
      })}
      <div className="my-1 border-t border-stone-200" />
      <Switch label="Modo fantasma" checked={ghost} onChange={onGhost}>
        <span className="block text-[11px] text-stone-500">Oculta los nombres de las calles para practicar.</span>
      </Switch>
    </Popover>
  )
}

function Switch({ label, checked, disabled, onChange, children }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-lg px-2 ${disabled ? 'opacity-60' : 'hover:bg-stone-50'}`}>
      <span className="text-sm text-stone-800">
        {label}
        {children}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-stone-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#1f2d4d] peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-amber-600"
      />
    </label>
  )
}

/** Botón redondo para la columna de la derecha (capas, fantasma, centrar). */
/**
 * Botón redondo con solo un ícono. Su nombre se lee de dos formas:
 * - aria-label: lo que anuncia el lector de pantalla;
 * - una etiqueta que aparece a la izquierda al pasar el mouse o al llegar con el teclado.
 */
export function RoundButton({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" data-ui onClick={onClick} aria-label={label} aria-pressed={active}
      className={`group relative flex h-11 w-11 items-center justify-center rounded-full border shadow ${
        active ? 'border-[#1f2d4d] bg-[#1f2d4d] text-white' : 'border-stone-300 bg-white text-[#1f2d4d] hover:bg-stone-50'
      }`}
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-full mr-2 hidden whitespace-nowrap rounded-md bg-[#1f2d4d] px-2 py-1 text-xs font-semibold text-white shadow group-hover:block group-focus-visible:block"
      >
        {label}
      </span>
    </button>
  )
}
