import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import BottomSheet from '../components/BottomSheet.tsx'
import { CATEGORY_LABELS } from '../components/categories.ts'
import { LandmarkCover, PanelBody, PanelHeader } from '../components/ExplorePanel.tsx'
import { PlacePreview } from '../components/PlaceCardParts.tsx'
import { placePhoto } from '../logic/placePhotos.ts'
import MapCanvas, { type MapCanvasApi } from '../components/MapCanvas.tsx'
import { PanelTab } from '../components/PanelParts.tsx'
import { TopBar } from '../components/identity/IdentityParts.tsx'
import { LayersMenu, PerspectiveMenu, RoundButton } from '../components/MapMenus.tsx'
import SearchBox from '../components/SearchBox.tsx'
import { REDUCED_MOTION, WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import * as data from '../data/index.ts'
import type { LandmarkCategory } from '../data/types.ts'
import { buildCityMap, type Pt } from '../logic/cityMap.ts'
import type { MapTarget } from '../logic/explore.ts'
import {
  angleDelta, clampView, fitView, focusView, lerpView, panBy, rotateAt, toScreen, zoomAt, type MapView, type ViewLimits,
} from '../logic/mapView.ts'
import { normalizeDeg, perspectiveLabel, rotationText, perspectiveRotation, type PerspectiveId } from '../logic/perspective.ts'
import { buildSearchIndex } from '../logic/search.ts'
import type { ScreenRect } from '../logic/screenBox.ts'
import {
  CARD_LEFT, CARD_WIDTH, cardSpace, freeFor, overviewView as exploreOverview, paddingFor, perspectiveLeft, reservedFor,
  sheetSnaps, tipBox, type ExploreChrome,
} from '../logic/exploreLayout.ts'
import { useSettings } from '../logic/settingsStore.ts'

// Pantalla "Explorar" (Fase 2, Pasos C y D): el mapa interactivo y giratorio.
// Aquí vive el "estado" de la pantalla (qué está seleccionado, la cámara, los
// menús abiertos); el dibujo está en MapCanvas y la lógica en src/logic.

const model = buildCityMap({
  ...data,
  areas: data.mapAreas,
  buildings: data.landmarkBuildings,
  references: data.referencePoints,
})
const searchIndex = buildSearchIndex(data, (c) => CATEGORY_LABELS[c as LandmarkCategory])

const FLY_MS = 650 // duración de los viajes y giros animados

/** Dónde termina cada control flotante (px desde arriba del mapa), para saber si el panel lo taparía. */
const FLOAT = {
  perspective: 8 + 44, // top-2 + alto del botón
  compass: 8 + 48, // top-2 + brújula de 48 px
  rightColumn: 64 + 3 * 44 + 2 * 8, // top-16 + 3 botones + 2 espacios
  ghostBanner: 60 + 40,
}

/** Lo que puede venir en la dirección, para abrir el mapa ya en un estado (capturas, enlaces). */
export interface ExploreInitial {
  target?: MapTarget
  perspective?: PerspectiveId
  ghost?: boolean
}

interface ExploreScreenProps {
  initial: ExploreInitial
  onBack: () => void
}

/** ¿La perspectiva "entry:<id>" es un acceso a la Av. España (y no una de las portadas)? */
const isAccess = (id: string) => model.accesses.some((a) => a.id === id)
/** Lo que se selecciona al elegir una perspectiva de entrada: la portada o el acceso. */
const targetOfPerspective = (id: PerspectiveId): MapTarget | null =>
  id.startsWith('entry:') ? { kind: isAccess(id.slice(6)) ? 'access' : 'entry', id: id.slice(6) } : null

/** Puntos para encuadrar algo seleccionado. */
function pointsOf(target: MapTarget): Pt[] {
  if (target.kind === 'street') return model.labelCandidates.filter((c) => c.streetId === target.id).flatMap((c) => c.points)
  if (target.kind === 'landmark') return [model.landmarks.find((l) => l.id === target.id)!.at]
  if (target.kind === 'corner') return [model.corners.find((c) => c.id === target.id)!.at]
  if (target.kind === 'block') return model.blocks.find((b) => b.id === target.id)!.points
  if (target.kind === 'access') {
    const a = model.accesses.find((x) => x.id === target.id)!
    return [a.from, a.to]
  }
  if (target.kind === 'reference') {
    const r = model.references.find((x) => x.id === target.id)!
    // Con forma (estadio, coliseo…): toda su forma; si no, su punto.
    return r.points && r.points.length > 2 ? r.points : [r.at]
  }
  const e = model.entries.find((x) => x.id === target.id)!
  return [e.from, e.to]
}

// ── Cuentas de la pantalla: en src/logic/exploreLayout.ts ──
const overviewView = (
  wide: boolean, W: number, H: number, rotationDeg: number, sheetIndex: number, perspective?: PerspectiveId, chrome: ExploreChrome = {},
) => exploreOverview(model, wide, W, H, rotationDeg, sheetIndex, perspective, chrome)

/** Lo que flota sobre el mapa según las preferencias guardadas (tarjeta plegada, consejo). */
const savedChrome = (wide: boolean): ExploreChrome => {
  const s = useSettings.getState()
  return { collapsed: wide && s.panelCollapsed, tip: !s.tipClosed }
}

/** Límites para no perderse fuera del mapa. */
function viewLimits(W: number, H: number): ViewLimits {
  const fit = fitView(model.ovalExtent, 0, W, H, 0).scale
  const xs = model.extent.map((p) => p.x)
  const ys = model.extent.map((p) => p.y)
  const m = 150 // metros de margen alrededor
  return {
    minScale: fit * 0.6,
    maxScale: 8,
    box: { minX: Math.min(...xs) - m, maxX: Math.max(...xs) + m, minY: Math.min(...ys) - m, maxY: Math.max(...ys) + m },
  }
}

/** Cámara para mostrar algo seleccionado (con el panel a media altura). */
function targetView(target: MapTarget, rotationDeg: number, wide: boolean, W: number, H: number, collapsed = false): MapView {
  const pts = pointsOf(target)
  const pad = paddingFor(wide, H, 1, collapsed)
  const shaped = target.kind === 'reference' && pts.length > 2
  const view =
    target.kind === 'street'
      ? fitView(pts, rotationDeg, W, H, pad)
      : shaped
        ? (() => {
            // Toda su forma, con aire alrededor para ver qué tiene cerca.
            const v = fitView(pts, rotationDeg, W, H, pad)
            return { ...v, scale: v.scale * 0.6 }
          })()
      : focusView(pts[0], target.kind === 'entry' || target.kind === 'access' ? 170 : 110, rotationDeg, W, H, pad)
  // En pantallas grandes no se acerca de más: se ve la manzana y sus vecinas.
  const limits = viewLimits(W, H)
  return clampView(view, { ...limits, maxScale: target.kind === 'street' ? limits.maxScale : 2 })
}

function ExploreScreen({ initial, onBack }: ExploreScreenProps) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvas = useRef<MapCanvasApi>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const wide = useMediaQuery(WIDE_SCREEN)
  const reducedMotion = useMediaQuery(REDUCED_MOTION)
  const settings = useSettings()
  // Perspectiva con la que se abre: la de la dirección (si viene) o la última guardada.
  const [startPerspective] = useState(() => initial.perspective ?? useSettings.getState().perspective)

  const [view, setView] = useState<MapView | null>(null)
  // Si se abre "entrando" por una avenida, el panel la explica en primera persona.
  // Lugar bajo el cursor (compu): su vista previa (Fase 5).
  const [hover, setHover] = useState<{ id: string; at: Pt } | null>(null)
  const [selection, setSelection] = useState<MapTarget | null>(
    () => initial.target ?? targetOfPerspective(startPerspective),
  )
  const [ghost, setGhost] = useState(initial.ghost ?? false)
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set())
  const startSheet = initial.target || startPerspective.startsWith('entry:') ? 1 : 0
  const [sheet, setSheet] = useState(startSheet)
  const [menu, setMenu] = useState<'perspective' | 'layers' | null>(null)

  // Mide el espacio disponible para el mapa (y lo vuelve a medir si cambia).
  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => {
      const [w, h] = [el.clientWidth, el.clientHeight]
      setSize({ width: w, height: h })
      setView((v) => {
        if (v) return { ...v, width: w, height: h }
        // Primera cámara: lo pedido en la dirección, o el óvalo completo con la perspectiva guardada.
        const isWide = window.matchMedia(WIDE_SCREEN).matches
        const rot = perspectiveRotation(startPerspective, model, useSettings.getState().freeRotation)
        const chrome = savedChrome(isWide)
        return initial.target
          ? targetView(initial.target, rot, isWide, w, h, chrome.collapsed)
          : overviewView(isWide, w, h, rot, startSheet, startPerspective, chrome)
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [initial.target, startPerspective, startSheet])

  // ── Geometría de la pantalla: panel, zonas libres y reservadas ──
  const W = size?.width ?? 0
  const H = size?.height ?? 0
  const snaps = useMemo(() => sheetSnaps(H), [H])
  const sheetHeight = wide ? 0 : snaps[sheet]
  // En la compu, la tarjeta se puede plegar en una pestaña delgada (y se recuerda).
  const collapsed = wide && settings.panelCollapsed
  // Consejo junto al botón de perspectiva: hasta que se cierre (también se cierra al elegir una avenida).
  const tip = !settings.tipClosed
  const chrome: ExploreChrome = useMemo(() => ({ collapsed, tip, ghost }), [collapsed, tip, ghost])
  const free: ScreenRect = useMemo(() => freeFor(wide, W, H, sheetHeight, collapsed), [wide, W, H, sheetHeight, collapsed])
  const reserved: ScreenRect[] = useMemo(() => reservedFor(wide, W, H, sheetHeight, chrome), [W, H, wide, sheetHeight, chrome])

  // En el celular, el panel de abajo puede subir hasta los botones flotantes.
  // Un botón que quedaría debajo del panel se esconde (con un fundido) en vez de
  // tapar su texto. "bottom" = dónde termina el botón, medido desde arriba.
  const sheetTop = H - sheetHeight
  const hiddenUnderSheet = (bottom: number) => !wide && bottom + 8 > sheetTop
  const hideClass = (bottom: number) => (hiddenUnderSheet(bottom) ? 'pointer-events-none opacity-0' : '')

  const overview = (rotationDeg: number, sheetIndex = 0, c: ExploreChrome = chrome) => overviewView(wide, W, H, rotationDeg, sheetIndex, undefined, c)
  const limits = useMemo(() => (size ? viewLimits(W, H) : null), [size, W, H])
  const viewFor = (target: MapTarget, rotationDeg: number, isCollapsed = collapsed) => targetView(target, rotationDeg, wide, W, H, isCollapsed)

  // Al abrir con una perspectiva en la dirección, queda guardada como la última elegida.
  useEffect(() => {
    if (initial.perspective) useSettings.getState().setPerspective(initial.perspective)
  }, [initial.perspective])

  // ── Animaciones (viajar, girar) ──────────────────────────────────
  const animation = useRef(0)
  const flyTo = useCallback(
    (target: MapView) => {
      cancelAnimationFrame(animation.current)
      const from = canvas.current?.getLive() ?? view
      if (!from || reducedMotion) {
        setView(target)
        return
      }
      const t0 = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, (now - t0) / FLY_MS)
        const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2 // suave al empezar y al terminar
        if (t < 1) {
          canvas.current?.applyLive(lerpView(from, target, ease))
          animation.current = requestAnimationFrame(step)
        } else {
          setView(target)
        }
      }
      animation.current = requestAnimationFrame(step)
    },
    [view, reducedMotion],
  )
  useEffect(() => () => cancelAnimationFrame(animation.current), [])

  // ── Acciones ─────────────────────────────────────────────────────
  /**
   * Pliega o abre la tarjeta de la compu. El mapa se corre junto con ella para que
   * lo que mirabas siga en el mismo lugar del espacio libre (y lo tocado no quede debajo).
   */
  const setCollapsed = (next: boolean, keepVisible?: MapTarget) => {
    settings.setPanelCollapsed(next)
    const live = canvas.current?.getLive() ?? view
    if (!live) return
    // El centro del espacio libre se corre la mitad de lo que cambia su borde izquierdo.
    const delta = freeFor(true, W, H, 0, false).x - freeFor(true, W, H, 0, true).x
    let shift = next ? -delta / 2 : delta / 2
    if (!next && keepVisible && keepVisible.kind !== 'street' && keepVisible.kind !== 'block') {
      const x = toScreen(live, pointsOf(keepVisible)[0]).x
      shift = Math.max(shift, CARD_WIDTH + 70 - x)
    }
    flyTo(panBy(live, shift, 0))
  }

  /**
   * En el celular el consejo flota sobre el mapa: se cierra solo con la primera interacción
   * (tocar, arrastrar o elegir una perspectiva). Pulido final de la Fase 4.
   */
  const firstTouch = () => {
    if (!wide && tip) settings.closeTip()
  }

  const select = (target: MapTarget | null, travel: boolean) => {
    setSelection(target)
    if (target?.kind === 'street' && ghost) setRevealed((r) => new Set(r).add(target.id))
    if (!target) {
      setSheet(0)
      return
    }
    if (!wide && sheet === 0) setSheet(1)
    // Al tocar algo con la tarjeta plegada, se abre sola.
    const opening = collapsed
    if (travel && view) {
      if (opening) settings.setPanelCollapsed(false)
      flyTo(viewFor(target, view.rotationDeg, false))
    } else if (opening) {
      setCollapsed(false, target)
    }
  }

  /**
   * El panel del celular cambia de altura (con la manija). Si no hay nada elegido, el óvalo se
   * vuelve a encuadrar en lo que queda a la vista (en la altura completa, el mapa no se mueve).
   */
  const changeSheet = (index: number) => {
    setSheet(index)
    if (!selection && index < 2 && view) flyTo(overview(view.rotationDeg, index))
  }

  const choosePerspective = (id: PerspectiveId) => {
    settings.setPerspective(id)
    firstTouch()
    const rot = perspectiveRotation(id, model, settings.freeRotation)
    if (id.startsWith('entry:')) {
      // Ya se entendió la idea del consejo: no hace falta mostrarlo más.
      if (tip) settings.closeTip()
      // El panel explica la entrada en primera persona: se abre.
      if (collapsed) settings.setPanelCollapsed(false)
      setSelection(targetOfPerspective(id))
      if (!wide) setSheet(1)
      flyTo(overviewView(wide, W, H, rot, wide ? 0 : 1, id, { ...chrome, tip: false, collapsed: false }))
    } else {
      if (selection?.kind === 'entry' || selection?.kind === 'access') setSelection(null)
      flyTo(overview(rot, wide ? 0 : sheet))
    }
  }

  const onCommit = (next: MapView, info: { rotated: boolean }) => {
    setView(next)
    firstTouch()
    if (info.rotated) settings.setFreeRotation(normalizeDeg(next.rotationDeg))
  }

  /** Giro con el control de la compu (alrededor del centro del espacio libre). */
  const rotateBy = (deltaDeg: number) => {
    const live = canvas.current?.getLive() ?? view
    if (!live) return
    const center = { x: free.x + free.width / 2, y: free.y + free.height / 2 }
    const next = rotateAt(live, center, deltaDeg)
    settings.setFreeRotation(normalizeDeg(next.rotationDeg))
    flyTo(next)
  }

  const layers = { ...settings.layers, traffic: settings.layers.traffic && !reducedMotion }
  const rotation = view?.rotationDeg ?? 0

  const panel = (
    <PanelBody
      selection={selection} data={data} model={model} perspective={settings.perspective}
      onSelect={(t) => select(t, true)} onEnter={(id) => choosePerspective(`entry:${id}`)}
      coverInBody={!wide}
    />
  )
  const hovered = hover && hover.id !== (selection?.kind === 'landmark' ? selection.id : null)
    ? data.landmarks.find((l) => l.id === hover.id)
    : undefined
  const header = <PanelHeader selection={selection} data={data} onClose={() => select(null, false)} />

  return (
    <main className="flex h-dvh flex-col bg-ground">
      <TopBar onBack={onBack}>
        <h1 className="title-display mr-2 hidden shrink-0 text-[19px] sm:block">Explorar</h1>
        <SearchBox index={searchIndex} onPick={(t) => select(t, true)} />
      </TopBar>

      <div ref={boxRef} className="relative flex-1 overflow-hidden">
        {view && size && limits && (
          <MapCanvas
            model={model} streets={data.streets} view={view} limits={limits} layers={layers}
            ghost={ghost} revealed={revealed} selection={selection} reserved={reserved} free={free}
            pinnedPortal={settings.perspective.startsWith('entry:') ? settings.perspective.slice(6) : undefined}
            onHoverLandmark={wide ? setHover : undefined}
            apiRef={canvas}
            onCommit={onCommit}
            onTap={(t) => {
              firstTouch()
              select(t, false)
            }}
            onReveal={(id) => setRevealed((r) => new Set(r).add(id))}
            onDoubleTap={(at) => {
              firstTouch()
              const live = canvas.current?.getLive() ?? view
              flyTo(clampView(zoomAt(live, at, 2), limits!))
            }}
            onCompass={() => choosePerspective('north')}
            compassHidden={hiddenUnderSheet(FLOAT.compass)}
          />
        )}

        {/* Perspectiva (arriba a la izquierda; en la compu, a la derecha de la tarjeta) */}
        <button
          type="button" data-ui onClick={() => setMenu(menu === 'perspective' ? null : 'perspective')}
          aria-haspopup="menu" aria-expanded={menu === 'perspective'}
          aria-hidden={hiddenUnderSheet(FLOAT.perspective) || undefined} tabIndex={hiddenUnderSheet(FLOAT.perspective) ? -1 : undefined}
          className={`absolute top-2 z-20 flex min-h-[44px] max-w-[220px] items-center gap-2 rounded-full border border-line bg-white px-3.5 text-sm font-semibold text-ink shadow transition-opacity ${hideClass(FLOAT.perspective)}`}
          style={{ left: perspectiveLeft(wide, collapsed) }}
        >
          <span aria-hidden="true">🧭</span>
          <span className="truncate">{perspectiveLabel(settings.perspective, data.entries, data.accesses, data.segments)}</span>
          <span aria-hidden="true" className="text-faint">▾</span>
        </button>
        {tip && !hiddenUnderSheet(tipBox(wide, W, collapsed).y + tipBox(wide, W, collapsed).height) && (
          <PerspectiveTip box={tipBox(wide, W, collapsed)} onClose={settings.closeTip} />
        )}
        {menu === 'perspective' && (
          <div className="absolute inset-0 z-30" style={{ left: wide ? cardSpace(collapsed) + 20 : 0 }}>
            <PerspectiveMenu value={settings.perspective} entries={data.entries} segments={data.segments} accesses={data.accesses} onPick={choosePerspective} onClose={() => setMenu(null)} />
          </div>
        )}

        {/* Botones de la derecha, debajo de la brújula */}
        <div
          className={`absolute right-2 top-16 z-20 flex flex-col gap-2 transition-opacity ${hideClass(FLOAT.rightColumn)}`}
          aria-hidden={hiddenUnderSheet(FLOAT.rightColumn) || undefined}
          inert={hiddenUnderSheet(FLOAT.rightColumn)}
        >
          <RoundButton label="Capas" active={menu === 'layers'} onClick={() => setMenu(menu === 'layers' ? null : 'layers')}>
            <LayersIcon />
          </RoundButton>
          <RoundButton label={ghost ? 'Salir del modo fantasma' : 'Modo fantasma'} active={ghost} onClick={() => setGhost(!ghost)}>
            <GhostIcon />
          </RoundButton>
          <RoundButton label="Centrar el mapa" onClick={() => flyTo(overview(rotation, wide ? 0 : Math.min(sheet, 1)))}>
            <CenterIcon />
          </RoundButton>
        </div>
        {menu === 'layers' && (
          <div className="absolute inset-0 z-30">
            <LayersMenu
              layers={settings.layers} reducedMotion={reducedMotion} ghost={ghost}
              onLayer={settings.setLayer} onGhost={setGhost} onClose={() => setMenu(null)}
            />
          </div>
        )}

        {/* Modo fantasma: aviso y "Revelar todo" */}
        {ghost && (
          <div
            data-ui
            className={`absolute top-[60px] z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-wall bg-white py-1 pl-3 pr-1 text-xs font-semibold text-ink shadow transition-opacity ${hideClass(FLOAT.ghostBanner)}`}
            style={{ left: free.x + free.width / 2 }}
          >
            <span>👻 Toca un nombre oculto</span>
            <button type="button" onClick={() => setRevealed(new Set(data.streets.map((s) => s.id)))} className="min-h-[32px] rounded-full bg-wall px-3 text-on-wall">
              Revelar todo
            </button>
            {revealed.size > 0 && (
              <button type="button" onClick={() => setRevealed(new Set())} className="min-h-[32px] rounded-full px-2 text-muted hover:bg-sand">
                Ocultar
              </button>
            )}
          </div>
        )}

        {/* Giro libre en la compu (sin grados: no le dicen nada a quien recién empieza) */}
        {wide && view && (
          <div data-ui className="absolute bottom-8 right-2 z-20 flex items-center gap-1 rounded-full border border-line bg-white py-1 pl-3 pr-1.5 shadow">
            <span className="text-xs font-semibold text-muted">Girar</span>
            <button type="button" onClick={() => rotateBy(-15)} aria-label="Girar a la izquierda" title="Girar a la izquierda" className="flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-sand">⟲</button>
            <input
              type="range" min={0} max={359} step={1} aria-label="Giro del mapa"
              aria-valuetext={rotationText(rotation, model, [...data.entries, ...data.accesses])} title={rotationText(rotation, model, [...data.entries, ...data.accesses])}
              value={Math.round(normalizeDeg(rotation))}
              onChange={(e) => rotateBy(angleDelta(rotation, Number(e.target.value)))}
              className="w-32 accent-wall"
            />
            <button type="button" onClick={() => rotateBy(15)} aria-label="Girar a la derecha" title="Girar a la derecha" className="flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-sand">⟳</button>
          </div>
        )}

        <p
          className="absolute right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-muted"
          style={{ bottom: (wide ? 0 : sheetHeight) + 4 }}
        >
          © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
        </p>

        {wide && hovered && hover && (
          <PlacePreview
            id={hovered.id} name={hovered.name} category={hovered.category} photo={placePhoto(hovered.id, hovered)}
            at={hover.at} bounds={free}
          />
        )}

        {wide ? (
          // La tarjeta se desliza hacia la izquierda al plegarse; la pestaña va pegada a su borde
          // derecho, a media altura, y con la tarjeta plegada queda en el borde del mapa.
          <aside
            className="absolute bottom-3 top-3 z-20 transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ left: CARD_LEFT, width: CARD_WIDTH, transform: collapsed ? `translateX(${-(CARD_LEFT + CARD_WIDTH)}px)` : undefined }}
            aria-label="Panel"
          >
            <div data-ui inert={collapsed} className="flex h-full flex-col overflow-hidden rounded-card border border-line bg-white shadow-lg">
              {/* Ficha de un lugar (Fase 5): su foto, arriba de todo; después el nombre y el tipo. */}
              {selection?.kind === 'landmark' && <LandmarkCover id={selection.id} data={data} model={model} />}
              <div className="border-b border-line-soft px-4 py-3">{header}</div>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{panel}</div>
            </div>
            <PanelTab open={!collapsed} onToggle={() => setCollapsed(!collapsed)} className="absolute left-full top-1/2 -translate-y-1/2" />
          </aside>
        ) : (
          size && (
            <BottomSheet snaps={snaps} index={sheet} onIndexChange={changeSheet} header={header}>
              <div className="pt-2">{panel}</div>
            </BottomSheet>
          )
        )}
      </div>
    </main>
  )
}

/** Consejo para quien recién llega: elegir su avenida para girar el mapa. Se puede cerrar. */
function PerspectiveTip({ box, onClose }: { box: ScreenRect; onClose: () => void }) {
  return (
    <div
      data-ui role="note"
      className="absolute z-20 flex items-start gap-1 rounded-card border border-ochre bg-white py-2 pl-3 pr-1 text-[13px] leading-snug text-ink shadow"
      style={{ left: box.x, top: box.y, width: box.width }}
    >
      <p className="flex-1"><strong>Consejo:</strong> elige la avenida por la que sueles llegar al centro y el mapa girará para verlo como tú lo ves.</p>
      <button
        type="button" onClick={onClose} aria-label="Cerrar el consejo" title="Cerrar"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-sand"
      >
        ✕
      </button>
    </div>
  )
}

// ── Íconos de los botones ─────────────────────────────────────────
function LayersIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 2 8l10 5 10-5-10-5Z" />
      <path d="m2 13 10 5 10-5" />
    </svg>
  )
}
function GhostIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" aria-hidden="true">
      <path d="M5 21V11a7 7 0 0 1 14 0v10l-2.5-2-2.3 2-2.2-2-2.2 2-2.3-2Z" />
      <circle cx={9.5} cy={11} r={1} fill="currentColor" />
      <circle cx={14.5} cy={11} r={1} fill="currentColor" />
    </svg>
  )
}
function CenterIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
      <circle cx={12} cy={12} r={6} />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </svg>
  )
}

export default ExploreScreen
