import type { ReactNode } from 'react'
import type { EntryPoint, Segment } from '../data/types.ts'
import { portalType } from '../logic/portalType.ts'
import type { PerspectiveId } from '../logic/perspective.ts'
import type { MapLayers } from '../logic/settingsStore.ts'

// Menús flotantes del mapa: "Perspectiva" y "Capas".

/** Ventanita que se cierra al tocar afuera. */
export function Popover({ onClose, className = '', children }: { onClose: () => void; className?: string; children: ReactNode }) {
  return (
    <>
      <div data-ui className="fixed inset-0 z-30" onClick={onClose} aria-hidden="true" />
      <div data-ui role="dialog" className={`absolute z-40 rounded-card border border-line-soft bg-white p-2 shadow-xl ${className}`}>
        {children}
      </div>
    </>
  )
}

interface PerspectiveMenuProps {
  value: PerspectiveId
  entries: EntryPoint[]
  /** Cuadras (para saber si cada portada es entrada o salida). */
  segments: Segment[]
  /** Accesos a la Av. España: van en un grupo aparte, después de las portadas. */
  accesses?: { id: string; name: string }[]
  onPick: (id: PerspectiveId) => void
  onClose: () => void
}

const NO_ACCESSES: { id: string; name: string }[] = []

export function PerspectiveMenu({ value, entries, segments, accesses = NO_ACCESSES, onPick, onClose }: PerspectiveMenuProps) {
  // Portadas en dos grupos: por dónde entran los autos (las de doble sentido también) y por dónde salen.
  const typed = entries.map((e) => ({ e, type: portalType(e, segments) }))
  const ins = typed.filter((x) => x.type === 'entrada' || x.type === 'doble')
  const outs = typed.filter((x) => x.type === 'salida' || x.type === 'peatonal')
  const option = (id: PerspectiveId, label: string, hint?: string) => (
    <button
      key={id} type="button" role="menuitemradio" aria-checked={value === id}
      onClick={() => {
        onPick(id)
        onClose()
      }}
      className={`flex min-h-[40px] w-full items-center justify-between gap-3 rounded-btn px-3 text-left text-sm ${
        value === id ? 'bg-wall font-semibold text-on-wall' : 'text-ink hover:bg-sand'
      }`}
    >
      <span>{label}</span>
      {hint && <span className={`text-xs ${value === id ? 'text-on-wall/80' : 'text-muted'}`}>{hint}</span>}
    </button>
  )
  return (
    <Popover onClose={onClose} className="left-2 top-14 max-h-[70vh] w-64 overflow-y-auto">
      <div role="menu" aria-label="Perspectiva">
        {option('north', 'Norte arriba', 'como los mapas del celular')}
        <p className="px-3 pb-0.5 pt-3 text-[13px] font-bold text-muted">Entradas</p>
        <p className="px-3 pb-1 text-[11px] leading-snug text-muted">Portadas por donde los autos entran al centro.</p>
        {ins.map(({ e, type }) => option(`entry:${e.id}`, e.name, type === 'doble' ? 'doble sentido' : undefined))}
        <p className="px-3 pb-0.5 pt-3 text-[13px] font-bold text-muted">Salidas</p>
        <p className="px-3 pb-1 text-[11px] leading-snug text-muted">Portadas por donde los autos salen; a pie sí se entra.</p>
        {outs.map(({ e }) => option(`entry:${e.id}`, e.name))}
        {accesses.length > 0 && (
          <>
            <p className="px-3 pb-0.5 pt-3 text-[13px] font-bold text-muted">Accesos</p>
            <p className="px-3 pb-1 text-[11px] leading-snug text-muted">Vías que llegan a la Av. España sin seguir de frente hacia el centro.</p>
            {accesses.map((a) => option(`entry:${a.id}`, a.name))}
          </>
        )}
        {/* El giro libre no se elige de la lista: se hace con los dedos o con "Girar". */}
        <p className={`mx-1 mt-2 rounded-btn px-2 py-2 text-xs ${value === 'free' ? 'bg-wall font-semibold text-on-wall' : 'bg-ground text-muted'}`}>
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
  ['references', 'Puntos de referencia'],
  ['context', 'Calles de afuera'],
  ['traffic', 'Tránsito animado'],
]

export function LayersMenu({ layers, reducedMotion, ghost, onLayer, onGhost, onClose }: LayersMenuProps) {
  return (
    <Popover onClose={onClose} className="right-2 top-14 w-64">
      <p className="px-2 pb-1 pt-1 text-[13px] font-bold text-muted">Capas</p>
      {LAYER_LABELS.map(([key, label]) => {
        const disabled = key === 'traffic' && reducedMotion
        return (
          <Switch key={key} label={label} checked={layers[key] && !disabled} disabled={disabled} onChange={(on) => onLayer(key, on)}>
            {disabled && <span className="block text-[11px] text-faint">Apagado: tu dispositivo pide reducir el movimiento.</span>}
          </Switch>
        )
      })}
      <div className="my-1 border-t border-line-soft" />
      <Switch label="Modo fantasma" checked={ghost} onChange={onGhost}>
        <span className="block text-[11px] text-muted">Oculta los nombres de las calles para practicar.</span>
      </Switch>
    </Popover>
  )
}

function Switch({ label, checked, disabled, onChange, children }: { label: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return (
    <label className={`flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-btn px-2 ${disabled ? 'opacity-60' : 'hover:bg-ground'}`}>
      <span className="text-sm text-ink">
        {label}
        {children}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full bg-line transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-wall peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-almagre"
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
        active ? 'border-wall bg-wall text-on-wall' : 'border-line bg-white text-wall hover:bg-ground'
      }`}
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-full mr-2 hidden whitespace-nowrap rounded-btn bg-wall px-2 py-1 text-xs font-semibold text-on-wall shadow group-hover:block group-focus-visible:block"
      >
        {label}
      </span>
    </button>
  )
}
