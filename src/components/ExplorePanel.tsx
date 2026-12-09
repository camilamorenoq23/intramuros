import { portalType } from '../logic/portalType.ts'
import type { ReactNode } from 'react'
import type { CityMapModel } from '../logic/cityMap.ts'
import { accessInfo } from '../logic/accesses.ts'
import { cornerInfo, cornerName, landmarkInfo, referenceInfo, streetInfo, type ExploreData, type MapTarget } from '../logic/explore.ts'
import { entryOrientation, type PerspectiveId } from '../logic/perspective.ts'
import { CATEGORY_LABELS } from './categories.ts'
import { glyphFor } from './glyphs.ts'
import { GlyphBadge } from './mapIcons.tsx'
import { ArchMark } from './identity/IdentityParts.tsx'
import { MAP_STYLE } from './mapStyle.ts'
import MapLegend from './MapLegend.tsx'
import { PhotoCredit, PhotoImage, PlaceAbout, PlaceCover, StreetViewButton } from './PlaceCardParts.tsx'
import { doorsText, placeAddress, walkText } from '../logic/placeCard.ts'
import { streetViewLink } from '../logic/streetView.ts'
import { placeDescription, placePhoto } from '../logic/placePhotos.ts'

// Contenido del panel de "Explorar": lo que se sabe de lo que tocaste.
// Todo lo que se nombra (una calle, un lugar, una esquina) se puede tocar para ir ahí.

interface PanelProps {
  selection: MapTarget | null
  data: ExploreData
  model: CityMapModel
  perspective: PerspectiveId
  onSelect: (target: MapTarget) => void
  onEnter: (entryId: string) => void
  /** ¿La foto del lugar va dentro del cuerpo? (Celular sí; en la compu va arriba de todo el panel.) */
  coverInBody?: boolean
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
    const e = data.entries.find((x) => x.id === selection.id)
    title = e?.name ?? selection.id
    const type = e ? portalType(e, data.segments) : 'entrada'
    subtitle = {
      entrada: 'Portada de entrada (los autos entran)',
      salida: 'Portada de salida (los autos salen)',
      doble: 'Portada de doble sentido',
      peatonal: 'Portada peatonal',
    }[type]
    icon = <EntryBadge size={30} />
  } else if (selection?.kind === 'access') {
    title = data.accesses?.find((x) => x.id === selection.id)?.name ?? selection.id
    subtitle = 'Acceso a la Av. España'
    icon = <AccessBadge size={30} />
  } else if (selection?.kind === 'reference') {
    const r = data.referencePoints?.find((x) => x.id === selection.id)
    title = r?.name ?? selection.id
    subtitle = r && r.kind !== 'building' ? 'Resto de la muralla' : 'Punto de referencia'
    icon = r && r.kind !== 'building' ? <BastionBadge size={30} /> : <ReferenceBadge size={30} />
  }
  return (
    <div className="flex min-h-10 items-center gap-2.5">
      {icon}
      <div className="min-w-0 flex-1">
        <h2 className={`font-bold text-ink ${selection ? 'truncate text-base' : 'text-sm leading-tight'}`}>{title}</h2>
        {subtitle && <p className="-mt-0.5 truncate text-xs text-muted">{subtitle}</p>}
      </div>
      {selection && (
        <button
          type="button" onClick={onClose} aria-label="Quitar la selección" title="Cerrar"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg text-muted hover:bg-sand"
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function PanelBody({ selection, data, model, perspective, onSelect, onEnter, coverInBody = false }: PanelProps) {
  return (
    <div className="space-y-4 text-sm text-ink-soft">
      {!selection && <Welcome />}
      {selection?.kind === 'street' && <StreetDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
      {selection?.kind === 'landmark' && <LandmarkDetails id={selection.id} data={data} model={model} onSelect={onSelect} cover={coverInBody} />}
      {selection?.kind === 'corner' && <CornerDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
      {selection?.kind === 'entry' && (
        <EntryDetails id={selection.id} data={data} model={model} perspective={perspective} onSelect={onSelect} onEnter={onEnter} />
      )}
      {selection?.kind === 'access' && (
        <AccessDetails id={selection.id} data={data} model={model} perspective={perspective} onSelect={onSelect} onEnter={onEnter} />
      )}
      {selection?.kind === 'reference' && <ReferenceDetails id={selection.id} data={data} model={model} onSelect={onSelect} />}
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
  return <h3 className="mb-1.5 text-[13px] font-bold text-muted">{children}</h3>
}

/** Botón con forma de "chip" para ir a una calle, lugar o esquina. */
function Chip({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button" onClick={onClick}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-line-soft bg-ground px-2.5 py-1 text-left text-[13px] font-medium text-ink hover:border-ochre hover:bg-ochre-soft"
    >
      {children}
    </button>
  )
}

function LandmarkChips({ items, onSelect }: { items: { id: string; name: string; category: Parameters<typeof glyphFor>[1] }[]; onSelect: PanelProps['onSelect'] }) {
  if (items.length === 0) return <p className="text-muted">No hay lugares de referencia aquí.</p>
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
                className="-ml-1 flex min-h-[30px] w-full items-center gap-2 rounded px-1 text-left hover:bg-ochre-soft"
              >
                <span className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-wall bg-white" />
                <span className="font-semibold text-ink">{c.name}</span>
                {c.entryName && <span className="text-xs text-muted">· sale {c.entryName}</span>}
              </button>
              {c.nextFlow && !info.isRing && (
                <div className="ml-[9px] flex h-5 items-center gap-2 border-l-2 border-line pl-3 text-[11px] leading-none">
                  {c.nextFlow === 'oneway' && <span className="text-faint" aria-label="un sentido">↓</span>}
                  {c.nextFlow === 'twoway' && <span className="rounded bg-almagre-soft px-1.5 py-0.5 font-bold text-almagre">⇅ doble sentido</span>}
                  {c.nextFlow === 'pedestrian' && <span className="rounded bg-ochre-soft px-1.5 py-0.5 font-bold text-almagre">peatonal</span>}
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

/** Portada de la ficha de un lugar (foto o "Foto pendiente"), para ponerla arriba del panel. */
export function LandmarkCover({ id, data, model, className }: { id: string; data: ExploreData; model: CityMapModel; className?: string }) {
  const l = data.landmarks.find((x) => x.id === id)
  if (!l) return null
  return (
    <PlaceCover
      id={l.id} name={l.name} category={l.category} photo={placePhoto(l.id, l)} className={className}
      streetView={streetViewLink({ data, model }, l.id)}
    />
  )
}

function LandmarkDetails({ id, data, model, onSelect, cover }: { id: string; data: ExploreData; model: CityMapModel; onSelect: PanelProps['onSelect']; cover: boolean }) {
  const info = landmarkInfo(id, data, model)
  if (!info) return null
  // Ficha (Fase 5): dirección, descripción y cómo llegar desde la Plaza de Armas.
  const card = data.landmarks.find((x) => x.id === id)
  const ctx = { data, model }
  const address = placeAddress(ctx, id)
  const doors = doorsText(address)
  const description = placeDescription(id, card)
  const walk = walkText(ctx, id)
  const photo = placePhoto(id, card)
  const streetView = streetViewLink(ctx, id)
  return (
    <>
      {cover && <LandmarkCover id={id} data={data} model={model} className="rounded-card" />}
      {address && (
        <section>
          <Heading>Dirección</Heading>
          {doors ? (
            // Varias puertas (cierre de la Fase 5): cuál es la principal y, debajo, la cuadra de cada una.
            <>
              <p className="font-semibold text-ink">{doors.replace(/(Jr|Av)\. /g, '$1.\u00a0')}</p>
              {address.doors.map((d) => d.between && <p key={d.name} className="text-muted">{d.name}: {d.between}</p>)}
            </>
          ) : (
            <>
              {address.street && <p className="font-semibold text-ink">{address.street}</p>}
              {address.between && (
                <p className={address.street ? 'text-muted' : 'font-semibold text-ink'}>{address.between[0].toUpperCase() + address.between.slice(1)}</p>
              )}
            </>
          )}
        </section>
      )}
      {description && <PlaceAbout {...description} />}
      {walk && (
        <section>
          <Heading>Cómo llegar desde la Plaza de Armas</Heading>
          <p className="text-ink">{walk.replace(/^Desde la Plaza de Armas: /, '').replace(/^./, (c) => c.toUpperCase())}</p>
        </section>
      )}
      <section>
        <Heading>{info.category === 'walk' ? 'Su recorrido' : 'Las calles de su manzana'}</Heading>
        <p className="mb-2 text-muted">{info.blockText}</p>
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
      {streetView && <StreetViewButton href={streetView} />}
      {photo && <PhotoCredit photo={photo} />}
    </>
  )
}

function ReferenceDetails({ id, data, model, onSelect }: { id: string; data: ExploreData; model: CityMapModel; onSelect: PanelProps['onSelect'] }) {
  const info = referenceInfo(id, data, model)
  if (!info) return null
  // Ficha (Fase 5): foto si la tiene, descripción, Street View y crédito.
  const card = data.referencePoints?.find((r) => r.id === id)
  const photo = placePhoto(id, card)
  const description = placeDescription(id, card)
  const streetView = streetViewLink({ data, model }, id)
  return (
    <>
      {photo && <PhotoImage photo={photo} alt={`Foto: ${info.name}`} className="rounded-card" />}
      {description && <PlaceAbout {...description} />}
      <section className="space-y-1.5">
        {info.sentences.map((t) => <p key={t}>{t}</p>)}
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
      {streetView && <StreetViewButton href={streetView} />}
      {photo && <PhotoCredit photo={photo} />}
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
        <section className="rounded-card border border-ochre bg-ochre-soft p-3 text-[15px] leading-relaxed text-ink">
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
            className="btn-wall min-h-[44px] rounded-btn px-4 py-2 font-bold"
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

function AccessDetails(props: Omit<PanelProps, 'selection'> & { id: string }) {
  const { id, data, model, perspective, onSelect, onEnter } = props
  const info = data.accesses ? accessInfo(id, { ...data, accesses: data.accesses }, model) : null
  if (!info) return null
  const active = perspective === `entry:${id}`
  return (
    <>
      <section className="space-y-1.5 text-[15px] leading-relaxed text-ink">
        {info.sentences.map((s) => <p key={s}>{s}</p>)}
      </section>
      {!active && (
        <button type="button" onClick={() => onEnter(id)} className="btn-wall min-h-[44px] rounded-btn px-4 py-2 font-bold">
          Mirar el mapa llegando por aquí
        </button>
      )}
      <section>
        <Heading>Calles más cercanas</Heading>
        <div className="flex flex-wrap gap-1.5">
          {info.nearest.map((n) => <Chip key={n.streetId} onClick={() => onSelect({ kind: 'street', id: n.streetId })}>{n.name}</Chip>)}
          {info.portal && (
            <Chip onClick={() => onSelect({ kind: 'entry', id: info.portal!.id })}>
              <EntryBadge />
              Portada {info.portal.name}
            </Chip>
          )}
        </div>
      </section>
    </>
  )
}

// ── Pequeños íconos para el panel ─────────────────────────────────
function StreetBadge() {
  return (
    <svg viewBox="0 0 30 30" className="h-[30px] w-[30px] shrink-0" aria-hidden="true">
      <circle cx={15} cy={15} r={14} fill={MAP_STYLE.block} />
      <path d="M 4 19 L 26 11" stroke={MAP_STYLE.street} strokeWidth={6} />
      <path d="M 12 16 L 19 13.5" stroke={MAP_STYLE.arrow} strokeWidth={1.6} />
    </svg>
  )
}

function CornerBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <path d="M 10 1 V 19 M 1 10 H 19" stroke={MAP_STYLE.portal} strokeWidth={3.5} />
      <circle cx={10} cy={10} r={4} fill={MAP_STYLE.highlight} stroke={MAP_STYLE.portal} strokeWidth={1.5} />
    </svg>
  )
}

/** Portada: el arco, como en el mapa. */
function EntryBadge({ size = 20 }: { size?: number }) {
  return <ArchMark size={size} fill={MAP_STYLE.portal} arch={MAP_STYLE.portalArch} />
}

/** Acceso a la Av. España: la marca chica del mapa (círculo con un punto). */
/** Punto de referencia: una forma suave (como se ve en el mapa). */
function ReferenceBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <rect x={-7.5} y={-6} width={15} height={12} rx={2} fill={MAP_STYLE.outsideArea} stroke={MAP_STYLE.referenceText} strokeWidth={1.2} />
    </svg>
  )
}

/** Resto de la muralla: la marca de baluarte del mapa. */
function BastionBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <path d="M0 -8.2L7.5 -1.9L5.6 7.5H-5.6L-7.5 -1.9Z" fill={MAP_STYLE.wallRemain} stroke="#ffffff" strokeWidth={1.2} strokeLinejoin="round" />
      <path d="M-3.4 2.6H3.4" stroke={MAP_STYLE.portalArch} strokeWidth={1.4} strokeLinecap="round" />
    </svg>
  )
}

function AccessBadge({ size = 20 }: { size?: number }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} className="shrink-0" aria-hidden="true">
      <circle r={7.5} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.5} />
      <circle r={2.8} fill={MAP_STYLE.portalArch} />
    </svg>
  )
}
