import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import BottomSheet from '../components/BottomSheet.tsx'
import { CATEGORY_LABELS } from '../components/categories.ts'
import { PanelBody, PanelHeader } from '../components/ExplorePanel.tsx'
import MapCanvas, { type MapCanvasApi } from '../components/MapCanvas.tsx'
import { LayersMenu, PerspectiveMenu, RoundButton } from '../components/MapMenus.tsx'
import type { ScreenRect } from '../components/mapOverlay.tsx'
import SearchBox from '../components/SearchBox.tsx'
import { REDUCED_MOTION, WIDE_SCREEN, useMediaQuery } from '../components/useMediaQuery.ts'
import * as data from '../data/index.ts'
import type { LandmarkCategory } from '../data/types.ts'
import { buildCityMap, type Pt } from '../logic/cityMap.ts'
import type { MapTarget } from '../logic/explore.ts'
import {
  angleDelta, clampView, fitView, focusView, lerpView, rotateAt, zoomAt, type MapView, type Padding, type ViewLimits,
} from '../logic/mapView.ts'
import { normalizeDeg, perspectiveLabel, rotationText, perspectiveRotation, type PerspectiveId } from '../logic/perspective.ts'
import { buildSearchIndex } from '../logic/search.ts'
import { useSettings } from '../logic/settingsStore.ts'

// Pantalla "Explorar" (Fase 2, Pasos C y D): el mapa interactivo y giratorio.
// Aquí vive el "estado" de la pantalla (qué está seleccionado, la cámara, los
// menús abiertos); el dibujo está en MapCanvas y la lógica en src/logic.

const model = buildCityMap({
  ...data,
  areas: data.mapAreas,
  buildings: data.landmarkBuildings,
})
const searchIndex = buildSearchIndex(data, (c) => CATEGORY_LABELS[c as LandmarkCategory])

const PEEK = 58 // alto del panel asomado (celular)
const CARD_WIDTH = 320 // ancho de la tarjeta (compu)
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

/** Puntos para encuadrar algo seleccionado. */
function pointsOf(target: MapTarget): Pt[] {
  if (target.kind === 'street') return model.labelCandidates.filter((c) => c.streetId === target.id).flatMap((c) => c.points)
  if (target.kind === 'landmark') return [model.landmarks.find((l) => l.id === target.id)!.at]
  if (target.kind === 'corner') return [model.corners.find((c) => c.id === target.id)!.at]
  if (target.kind === 'block') return model.blocks.find((b) => b.id === target.id)!.points
  const e = model.entries.find((x) => x.id === target.id)!
  return [e.from, e.to]
}

// ── Cuentas de la pantalla (funciones puras: reciben el tamaño y devuelven números) ──

/** Alturas del panel del celular: asomado, a media altura y abierto. */
const sheetSnaps = (H: number) => [PEEK, Math.round(H * 0.44), Math.round(H * 0.78)]

/** Márgenes para encuadrar: lo tapado por el panel y los botones. */
function paddingFor(wide: boolean, H: number, sheetIndex: number): Padding {
  return wide
    ? { top: 64, right: 70, bottom: 16, left: CARD_WIDTH + 28 }
    : // 30 px a los costados: ahí van las etiquetas de las entradas, que no pueden tapar el óvalo.
      { top: 60, right: 30, bottom: sheetSnaps(H)[Math.min(sheetIndex, 1)] + 30, left: 30 }
}

/**
 * Todo el óvalo (en la compu también las avenidas de entrada). Si se entra por
 * una avenida, también su tramo de afuera, para que se vea por dónde llegas.
 */
function overviewView(wide: boolean, W: number, H: number, rotationDeg: number, sheetIndex: number, perspective?: PerspectiveId): MapView {
  const entry = perspective?.startsWith('entry:') ? model.entries.find((e) => `entry:${e.id}` === perspective) : undefined
  const pts = [...(wide ? model.extent : model.ovalExtent), ...(entry ? [entry.to] : [])]
  return fitView(pts, rotationDeg, W, H, paddingFor(wide, H, sheetIndex))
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
function targetView(target: MapTarget, rotationDeg: number, wide: boolean, W: number, H: number): MapView {
  const pts = pointsOf(target)
  const pad = paddingFor(wide, H, 1)
  const view =
    target.kind === 'street'
      ? fitView(pts, rotationDeg, W, H, pad)
      : focusView(pts[0], target.kind === 'entry' ? 170 : 110, rotationDeg, W, H, pad)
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
  const [selection, setSelection] = useState<MapTarget | null>(
    () => initial.target ?? (startPerspective.startsWith('entry:') ? { kind: 'entry', id: startPerspective.slice(6) } : null),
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
        return initial.target
          ? targetView(initial.target, rot, isWide, w, h)
          : overviewView(isWide, w, h, rot, startSheet, startPerspective)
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
  const free: ScreenRect = useMemo(
    () => (wide ? { x: CARD_WIDTH + 24, y: 0, width: W - CARD_WIDTH - 24, height: H } : { x: 0, y: 0, width: W, height: H - sheetHeight }),
    [wide, W, H, sheetHeight],
  )
  const reserved: ScreenRect[] = useMemo(() => {
    const r: ScreenRect[] = [
      { x: 0, y: 0, width: 230, height: 54 }, // botón de perspectiva
      { x: W - 60, y: 0, width: 60, height: 60 }, // brújula
      { x: W - 56, y: 60, width: 56, height: 160 }, // botones de la derecha
    ]
    if (ghost) r.push({ x: W / 2 - 150, y: 54, width: 300, height: 44 })
    if (wide) {
      r.push({ x: 0, y: 0, width: CARD_WIDTH + 20, height: H }) // tarjeta
      r.push({ x: W - 300, y: H - 84, width: 300, height: 84 }) // giro y crédito
    } else {
      r.push({ x: 0, y: H - sheetHeight, width: W, height: sheetHeight }) // panel
      r.push({ x: W - 200, y: H - sheetHeight - 22, width: 200, height: 22 }) // crédito
    }
    return r
  }, [W, H, wide, sheetHeight, ghost])

  // En el celular, el panel de abajo puede subir hasta los botones flotantes.
  // Un botón que quedaría debajo del panel se esconde (con un fundido) en vez de
  // tapar su texto. "bottom" = dónde termina el botón, medido desde arriba.
  const sheetTop = H - sheetHeight
  const hiddenUnderSheet = (bottom: number) => !wide && bottom + 8 > sheetTop
  const hideClass = (bottom: number) => (hiddenUnderSheet(bottom) ? 'pointer-events-none opacity-0' : '')

  const overview = (rotationDeg: number, sheetIndex = 0) => overviewView(wide, W, H, rotationDeg, sheetIndex)
  const limits = useMemo(() => (size ? viewLimits(W, H) : null), [size, W, H])
  const viewFor = (target: MapTarget, rotationDeg: number) => targetView(target, rotationDeg, wide, W, H)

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
  const select = (target: MapTarget | null, travel: boolean) => {
    setSelection(target)
    if (target?.kind === 'street' && ghost) setRevealed((r) => new Set(r).add(target.id))
    if (!target) {
      setSheet(0)
      return
    }
    if (!wide && sheet === 0) setSheet(1)
    if (travel && view) flyTo(viewFor(target, view.rotationDeg))
  }

  const choosePerspective = (id: PerspectiveId) => {
    settings.setPerspective(id)
    const rot = perspectiveRotation(id, model, settings.freeRotation)
    if (id.startsWith('entry:')) {
      setSelection({ kind: 'entry', id: id.slice(6) })
      if (!wide) setSheet(1)
      flyTo(overviewView(wide, W, H, rot, wide ? 0 : 1, id))
    } else {
      if (selection?.kind === 'entry') setSelection(null)
      flyTo(overview(rot, wide ? 0 : sheet))
    }
  }

  const onCommit = (next: MapView, info: { rotated: boolean }) => {
    setView(next)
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
    />
  )
  const header = <PanelHeader selection={selection} data={data} onClose={() => select(null, false)} />

  return (
    <main className="flex h-dvh flex-col bg-[#f4ecdf]">
      <header className="relative z-40 flex items-center gap-2 border-b border-stone-300 bg-white px-2 py-1.5">
        <button type="button" onClick={onBack} aria-label="Volver a la portada" title="Volver a la portada" className="flex h-9 w-9 items-center justify-center rounded-full text-lg font-semibold text-amber-900 hover:bg-amber-100">
          ←
        </button>
        <h1 className="hidden shrink-0 text-sm font-bold text-stone-800 sm:block">Explorar</h1>
        <SearchBox index={searchIndex} onPick={(t) => select(t, true)} />
      </header>

      <div ref={boxRef} className="relative flex-1 overflow-hidden">
        {view && size && limits && (
          <MapCanvas
            model={model} streets={data.streets} view={view} limits={limits} layers={layers}
            ghost={ghost} revealed={revealed} selection={selection} reserved={reserved} free={free}
            apiRef={canvas}
            onCommit={onCommit}
            onTap={(t) => select(t, false)}
            onReveal={(id) => setRevealed((r) => new Set(r).add(id))}
            onDoubleTap={(at) => {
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
          className={`absolute top-2 z-20 flex min-h-[44px] max-w-[220px] items-center gap-2 rounded-full border border-stone-300 bg-white px-3.5 text-sm font-semibold text-stone-800 shadow transition-opacity ${hideClass(FLOAT.perspective)}`}
          style={{ left: wide ? CARD_WIDTH + 28 : 8 }}
        >
          <span aria-hidden="true">🧭</span>
          <span className="truncate">{perspectiveLabel(settings.perspective, data.entries)}</span>
          <span aria-hidden="true" className="text-stone-400">▾</span>
        </button>
        {menu === 'perspective' && (
          <div className="absolute inset-0 z-30" style={{ left: wide ? CARD_WIDTH + 20 : 0 }}>
            <PerspectiveMenu value={settings.perspective} entries={data.entries} onPick={choosePerspective} onClose={() => setMenu(null)} />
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
            className={`absolute top-[60px] z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[#1f2d4d] bg-white py-1 pl-3 pr-1 text-xs font-semibold text-stone-800 shadow transition-opacity ${hideClass(FLOAT.ghostBanner)}`}
            style={{ left: free.x + free.width / 2 }}
          >
            <span>👻 Toca un nombre oculto</span>
            <button type="button" onClick={() => setRevealed(new Set(data.streets.map((s) => s.id)))} className="min-h-[32px] rounded-full bg-[#1f2d4d] px-3 text-white">
              Revelar todo
            </button>
            {revealed.size > 0 && (
              <button type="button" onClick={() => setRevealed(new Set())} className="min-h-[32px] rounded-full px-2 text-stone-600 hover:bg-stone-100">
                Ocultar
              </button>
            )}
          </div>
        )}

        {/* Giro libre en la compu (sin grados: no le dicen nada a quien recién empieza) */}
        {wide && view && (
          <div data-ui className="absolute bottom-8 right-2 z-20 flex items-center gap-1 rounded-full border border-stone-300 bg-white py-1 pl-3 pr-1.5 shadow">
            <span className="text-xs font-semibold text-stone-600">Girar</span>
            <button type="button" onClick={() => rotateBy(-15)} aria-label="Girar a la izquierda" title="Girar a la izquierda" className="flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-stone-100">⟲</button>
            <input
              type="range" min={0} max={359} step={1} aria-label="Giro del mapa"
              aria-valuetext={rotationText(rotation, model, data.entries)} title={rotationText(rotation, model, data.entries)}
              value={Math.round(normalizeDeg(rotation))}
              onChange={(e) => rotateBy(angleDelta(rotation, Number(e.target.value)))}
              className="w-32 accent-[#1f2d4d]"
            />
            <button type="button" onClick={() => rotateBy(15)} aria-label="Girar a la derecha" title="Girar a la derecha" className="flex h-9 w-9 items-center justify-center rounded-full text-lg hover:bg-stone-100">⟳</button>
          </div>
        )}

        <p
          className="absolute right-1 z-10 rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-stone-600"
          style={{ bottom: (wide ? 0 : sheetHeight) + 4 }}
        >
          © <a href="https://www.openstreetmap.org/copyright" className="underline">OpenStreetMap</a> contributors
        </p>

        {wide ? (
          <aside
            data-ui
            className="absolute bottom-3 left-3 top-3 z-20 flex flex-col overflow-hidden rounded-2xl border border-stone-300 bg-white shadow-lg"
            style={{ width: CARD_WIDTH }}
          >
            <div className="border-b border-stone-100 px-4 py-2">{header}</div>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{panel}</div>
          </aside>
        ) : (
          size && (
            <BottomSheet snaps={snaps} index={sheet} onIndexChange={setSheet} header={header}>
              <div className="pt-2">{panel}</div>
            </BottomSheet>
          )
        )}
      </div>
    </main>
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
