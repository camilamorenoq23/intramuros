import type { ReactNode } from 'react'
import type { CityMapModel } from '../logic/cityMap.ts'
import { cornerInfo, cornerName, landmarkInfo, streetInfo, type ExploreData, type MapTarget } from '../logic/explore.ts'
import { entryOrientation, type PerspectiveId } from '../logic/perspective.ts'
import { CATEGORY_LABELS } from './categories.ts'
import { glyphFor } from './glyphs.ts'
import { GlyphBadge } from './mapIcons.tsx'
import MapLegend from './MapLegend.tsx'

// Contenido del panel de "Explorar": lo que se sabe de lo que tocaste.
// Todo lo que se nombra (una calle, un lugar, una esquina) se puede tocar para ir ahí.

interface PanelProps {
  selection: MapTarget | null
  data: ExploreData
  model: CityMapModel
  perspective: PerspectiveId
  onSelect: (target: MapTarget) => void
  onEnter: (entryId: string) => void
}

/** Cabecera: título y subtítulo (se ven aunque el panel esté asomado) y el botón para cerrar. */
export function PanelHeader({ selection, data, onClose }: { selection: MapTarget | null; data: ExploreData; onClose: () => void }) {
  let title = 'Toca una calle, un lugar o una esquina'
  let subtitle = ''
  let icon: ReactNode = null
  if (selection?.kind === 'street') {
    const s = data.streets.find((x) => x.id === selection.id)
    title = s?.name ?? selection.id
    subtitle = s?.axis === 'ring' ? 'Avenida que rodea el centro' : 'Calle'
    icon = <StreetBadge />
  } else if (selection?.kind === 'landmark') {
    const l = data.landmarks.find((x) => x.id === selection.id)!
    title = l.name
    subtitle = CATEGORY_LABELS[l.category]
    icon = <GlyphBadge glyph={glyphFor(l.id, l.category)} size={30} />
  } else if (selection?.kind === 'corner') {
    title = cornerName(selection.id, data)
    subtitle = 'Esquina'
    icon = <CornerBadge size={30} />
  } else if (selection?.kind === 'entry') {
    title = data.entries.find((x) => x.id === selection.id)?.name ?? selection.id
    subtitle = 'Entrada al óvalo'
    icon = <EntryBadge size={30} />
  }
  return (
    <div className="flex h-10 items-center gap-2.5">
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className={`truncate font-bold text-stone-900 ${selection ? 'text-base' : 'text-sm'}`}>{title}</h2>
        {subtitle && <p className="-mt-0.5 truncate text-xs text-stone-500">{subtitle}</p>}
      </div>
      {selection && (
        <button
          type="button" onClick={onClose} aria-label="Quitar la selección" title="Cerrar"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg text-stone-500 hover:bg-stone-100"
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function PanelBody({ selection, data, model, perspective, onSelect, onEnter }: PanelProps) {
  return (
    <div className="space-y-4 text-sm text-stone-700">
      {!selection && <Welcome />}
      {selection?.kind === 'street' && <StreetDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
      {selection?.kind === 'landmark' && <LandmarkDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
      {selection?.kind === 'corner' && <CornerDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
      {selection?.kind === 'entry' && (
        <EntryDetails id={selection.id} data={data} model={model} perspective={perspective} onSelect={onSelect} onEnter={onEnter} />
      )}
      <MapLegend landmarks={data.landmarks} />
    </div>
  )
}

function Welcome() {
  return (
    <div className="space-y-2">
      <p>Arrastra para moverte, pellizca con dos dedos para acercar (o usa la rueda del mouse) y toca dos veces para acercar rápido.</p>
      <p>Gira el mapa con dos dedos o elige una <b>perspectiva</b>: por ejemplo, entrar por una avenida como si caminaras hacia el centro.</p>
    </div>
  )
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-stone-500">{children}</h3>
}

/** Botón con forma de "chip" para ir a una calle, lugar o esquina. */
function Chip({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" onClick={onClick}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-left text-[13px] font-medium text-stone-800 hover:border-amber-400 hover:bg-amber-50"
    >
      {children}
    </button>
  )
}

function LandmarkChips({ items, onSelect }: { items: { id: string; name: string; category: Parameters<typeof glyphFor>[1] }[]; onSelect: PanelProps['onSelect'] }) {
  if (items.length === 0) return <p className="text-stone-500">No hay lugares de referencia aquí.</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((l) => (
        <Chip key={l.id} onClick={() => onSelect({ kind: 'landmark', id: l.id })}>
          <GlyphBadge glyph={glyphFor(l.id, l.category)} size={20} />
          {l.name}
        </Chip>
      ))}
    </div>
  )
}

function StreetDetails({ id, data, model, onSelect }: { id: string; data: ExploreData; model: CityMapModel; onSelect: PanelProps['onSelect'] }) {
  const info = streetInfo(id, data, model)
  if (!info) return null
  return (
    <>
      <p>
        <b>Sentido:</b> {info.directionText}
      </p>
      <section>
        <Heading>Cruces en orden{info.isRing ? ' (dando la vuelta)' : ''}</Heading>
        <ol>
          {info.crossings.map((c, i) => (
            <li key={`${c.cornerId}-${i}`}>
              <button
                type="button" onClick={() => onSelect({ kind: 'corner', id: c.cornerId })}
                className="-ml-1 flex min-h-[30px] w-full items-center gap-2 rounded px-1 text-left hover:bg-amber-50"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#1f2d4d] bg-white" />
                <span className="font-semibold text-stone-900">{c.name}</span>
                {c.entryName && <span className="text-xs text-stone-500">· sale {c.entryName}</span>}
              </button>
              {c.nextFlow && !info.isRing && (
                <div className="ml-[9px] flex h-5 items-center gap-2 border-l-2 border-stone-300 pl-3 text-[11px] leading-none">
                  {c.nextFlow === 'oneway' && <span className="text-stone-400" aria-label="un sentido">↓</span>}
                  {c.nextFlow === 'twoway' && <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold text-amber-900">⇅ doble sentido</span>}
                  {c.nextFlow === 'pedestrian' && <span className="rounded bg-orange-100 px-1.5 py-0.5 font-bold text-orange-900">peatonal</span>}
                </div>
              )}
            </li>
          ))}
        </ol>
      </section>
      <section>
        <Heading>Lugares sobre {info.name}</Heading>
        <LandmarkChips items={info.landmarks} onSelect={onSelect} />
      </section>
    </>
  )
}

function LandmarkDetails({ id, data, model, onSelect }: { id: string; data: ExploreData; model: CityMapModel; onSelect: PanelProps['onSelect'] }) {
  const info = landmarkInfo(id, data, model)
  if (!info) return null
  return (
    <>
      <section>
        <Heading>Las calles de su manzana</Heading>
        <p className="mb-2 text-stone-600">{info.blockText}</p>
        <div className="flex flex-wrap gap-1.5">
          {info.streets.map((s) => (
            <Chip key={s.id} onClick={() => onSelect({ kind: 'street', id: s.id })}>{s.name}</Chip>
          ))}
        </div>
      </section>
      {info.nearestCorner && (
        <section>
          <Heading>Esquina más cercana</Heading>
          <Chip onClick={() => onSelect({ kind: 'corner', id: info.nearestCorner!.id })}>
            <CornerBadge />
            {info.nearestCorner.name}
          </Chip>
        </section>
      )}
    </>
  )
}

function CornerDetails({ id, data, model, onSelect }: { id: string; data: ExploreData; model: CityMapModel; onSelect: PanelProps['onSelect'] }) {
  const info = cornerInfo(id, data, model)
  const corner = data.intersections.find((c) => c.id === id)
  if (!info || !corner) return null
  const entry = data.entries.find((e) => e.intersectionId === id)
  return (
    <>
      <section>
        <Heading>Calles que se cruzan</Heading>
        <div className="flex flex-wrap gap-1.5">
          {corner.streets.map((s) => (
            <Chip key={s} onClick={() => onSelect({ kind: 'street', id: s })}>{data.streets.find((x) => x.id === s)?.name}</Chip>
          ))}
          {entry && (
            <Chip onClick={() => onSelect({ kind: 'entry', id: entry.id })}>
              <EntryBadge />
              Aquí sale {entry.name}
            </Chip>
          )}
        </div>
      </section>
      <section>
        <Heading>Lugares alrededor</Heading>
        <LandmarkChips items={info.landmarks} onSelect={onSelect} />
      </section>
    </>
  )
}

function EntryDetails(props: Omit<PanelProps, 'selection'> & { id: string }) {
  const { id, data, model, perspective, onSelect, onEnter } = props
  const entry = data.entries.find((e) => e.id === id)
  const orientation = entryOrientation(id, data, model)
  if (!entry || !orientation) return null
  const active = perspective === `entry:${id}`
  return (
    <>
      {active ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[15px] leading-relaxed text-stone-800">
          <Heading>En primera persona</Heading>
          {orientation.sentences.map((s) => (
            <p key={s} className="mb-1.5 last:mb-0">{s}</p>
          ))}
        </section>
      ) : (
        <section className="space-y-2">
          <p>
            {entry.name} llega a la Av. España y sigue como <b>{orientation.streetName}</b>.
          </p>
          <button
            type="button" onClick={() => onEnter(id)}
            className="min-h-[40px] rounded-xl bg-[#1f2d4d] px-4 py-2 font-semibold text-white hover:bg-[#2c3e66]"
          >
            Entrar por aquí
          </button>
        </section>
      )}
      <section>
        <Heading>Calles</Heading>
        <div className="flex flex-wrap gap-1.5">
          <Chip onClick={() => onSelect({ kind: 'street', id: orientation.streetId })}>{orientation.streetName}</Chip>
          <Chip onClick={() => onSelect({ kind: 'corner', id: entry.intersectionId })}>
            <CornerBadge />
            Esquina con la Av. España
          </Chip>
        </div>
      </section>
    </>
  )
}

// ── Pequeños íconos para el panel ─────────────────────────────────
function StreetBadge() {
  return (
    <svg viewBox="0 0 30 30" className="h-[30px] w-[30px] shrink-0" aria-hidden="true">
      <circle cx={15} cy={15} r={14} fill="#a32f2a" />
      <path d="M 4 19 L 26 11" stroke="#fdfaf3" strokeWidth={6} />
      <path d="M 12 16 L 19 13.5" stroke="#1d1d1f" strokeWidth={1.6} />
    </svg>
  )
}

function CornerBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <path d="M 10 1 V 19 M 1 10 H 19" stroke="#1f2d4d" strokeWidth={3.5} />
      <circle cx={10} cy={10} r={4} fill="#ffc93c" stroke="#1f2d4d" strokeWidth={1.5} />
    </svg>
  )
}

function EntryBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <path d="M 10 19 V 4 M 5 9 L 10 3 L 15 9" fill="none" stroke="#1f2d4d" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
