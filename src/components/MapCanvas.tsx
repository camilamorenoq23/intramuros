import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type PointerEvent, type Ref } from 'react'
import type { Street } from '../data/types.ts'
import type { CityMapModel, Pt } from '../logic/cityMap.ts'
import type { Box } from '../logic/screenBox.ts'
import type { MapTarget } from '../logic/explore.ts'
import { pickTarget } from '../logic/hitTest.ts'
import {
  angleDelta, clampView, panBy, rotateAt, screenMatrix, toScreen, worldMatrix, zoomAt, type MapView, type ViewLimits,
} from '../logic/mapView.ts'
import { BaseShapes, Highlight } from './BaseMap.tsx'
import { referenceLabels, layoutOverlay, pointInBox, portalArchPath, type ScreenRect } from './mapOverlay.tsx'
import { MAP_STYLE } from './mapStyle.ts'
import TrafficLayer from './TrafficLayer.tsx'

// El mapa interactivo: dibuja las capas y entiende los gestos.
//
// Cómo se logra que sea fluido:
// - "Cámara asentada" (view): la que llega de la pantalla Explorar. Con ella se
//   calculan los nombres, flechas e íconos (en píxeles).
// - "Cámara en vivo": la que cambia en cada movimiento del dedo. Mientras el dedo
//   se mueve, NO se vuelve a dibujar nada con React: solo se cambian dos
//   "transformaciones" (la matriz del fondo y la de los nombres). Al soltar, la
//   cámara en vivo se "asienta" (onCommit) y los nombres se reacomodan.
// - Mientras se gira, los nombres se ocultan (girados se verían de cabeza) y
//   reaparecen derechos al soltar.

export interface MapCanvasApi {
  /** Mueve la cámara en vivo (para animaciones), sin volver a dibujar. */
  applyLive: (view: MapView) => void
  getLive: () => MapView
}

export interface MapCanvasLayers {
  names: boolean
  arrows: boolean
  places: boolean
  buildings: boolean
  context: boolean
  references: boolean
  traffic: boolean
}

interface MapCanvasProps {
  model: CityMapModel
  streets: Street[]
  view: MapView
  limits: ViewLimits
  layers: MapCanvasLayers
  ghost: boolean
  revealed: ReadonlySet<string>
  selection: MapTarget | null
  /** Zonas tapadas por botones o el panel (ahí no van nombres). */
  reserved: ScreenRect[]
  /** Espacio que no tapa el panel. */
  free: ScreenRect
  apiRef: Ref<MapCanvasApi>
  onCommit: (view: MapView, info: { rotated: boolean }) => void
  onTap: (target: MapTarget | null) => void
  onReveal: (streetId: string) => void
  onDoubleTap: (at: Pt) => void
  onCompass: () => void
  /** Esconde la brújula (cuando el panel de abajo sube hasta ella). */
  compassHidden?: boolean
  /** Si viene, solo se escriben los nombres de estas calles. */
  onlyNames?: ReadonlySet<string>
  /** Portadas que se resaltan (las demás se atenúan): las que menciona la pregunta. */
  portalFocus?: ReadonlySet<string>
  /** Portada que lleva su nombre sí o sí (la de la perspectiva elegida). */
  pinnedPortal?: string
  /** Dónde quedaron los nombres de las calles (el recorrido guiado deja un hueco en su línea ahí). */
  onNameBoxes?: (boxes: Box[]) => void
  /**
   * Con el mouse (compu): el lugar que está bajo el cursor y dónde está su ícono en la pantalla,
   * o null (Fase 5: vista previa de la ficha al pasar el cursor).
   */
  onHoverLandmark?: (hover: { id: string; at: Pt } | null) => void
  /** ¿Se dibujan los accesos a la Av. España? (Por defecto, sí.) */
  accesses?: boolean
  /** Más cosas resaltadas además de la selección (las respuestas de las preguntas). */
  highlights?: MapTarget[]
  /**
   * Si viene, decide qué se tocó (las preguntas aceptan solo esquinas, solo calles o solo
   * manzanas). Recibe la cámara y el punto tocado en la pantalla.
   */
  pickTap?: (view: MapView, at: Pt) => MapTarget | null
}

const TAP_MOVE = 8 // px que el dedo puede moverse y seguir contando como "toque"
const TAP_TIME = 350 // ms
const DOUBLE_TAP_TIME = 320 // ms
const ROTATE_START = 12 // grados: menos que esto con dos dedos no gira (evita giros sin querer)

function MapCanvas(props: MapCanvasProps) {
  const { model, streets, view, layers, ghost, revealed, selection, reserved, free, apiRef } = props
  const { width, height } = view
  const baseGroup = useRef<SVGGElement>(null)
  const overlayBox = useRef<HTMLDivElement>(null)
  const trafficBox = useRef<HTMLDivElement>(null)
  const needle = useRef<SVGGElement>(null)
  const needleN = useRef<SVGTextElement>(null)
  const live = useRef(view)
  // Lo último recibido por props, para usarlo dentro de los gestos sin re-crearlos.
  const latest = useRef(props)
  useLayoutEffect(() => {
    latest.current = props
  })

  const zoomedIn = view.scale >= 0.9
  // La portada (o el acceso) elegida y la de la perspectiva llevan su nombre aunque sean secundarias.
  const selectedPortal = selection?.kind === 'entry' || selection?.kind === 'access' ? selection.id : undefined
  const pinned = useMemo(
    () => new Set([selectedPortal, props.pinnedPortal].filter((id): id is string => !!id)),
    [selectedPortal, props.pinnedPortal],
  )

  // ── Capa de arriba, calculada para la cámara asentada ──────────
  const overlay = useMemo(
    () =>
      layoutOverlay(model, view, {
        streets, reserved, free, ghost, revealed,
        names: layers.names, arrows: layers.arrows, places: layers.places,
        selectedLandmarkId: selection?.kind === 'landmark' ? selection.id : undefined,
        selectedCorner: selection?.kind === 'corner' ? model.corners.find((c) => c.id === selection.id)?.at : undefined,
        onlyNames: props.onlyNames,
        portalFocus: props.portalFocus,
        portalPinned: pinned,
        accesses: props.accesses !== false,
        references: layers.references,
      }),
    [model, view, streets, reserved, free, ghost, revealed, layers.names, layers.arrows, layers.places, selection, props.onlyNames, props.portalFocus, pinned, props.accesses, layers.references],
  )
  const onNameBoxes = props.onNameBoxes
  useEffect(() => onNameBoxes?.(overlay.nameBoxes.map((n) => n.box)), [overlay, onNameBoxes])
  const referenceText = useMemo(
    () => (layers.references ? referenceLabels(model, view, overlay.keepClear, zoomedIn, overlay.occupiedBoxes) : null),
    [model, view, layers.references, overlay.keepClear, overlay.occupiedBoxes, zoomedIn],
  )

  /** Aplica una cámara en vivo: solo cambia transformaciones (rápido). */
  const applyLive = (next: MapView) => {
    live.current = next
    const base = view
    baseGroup.current?.setAttribute('transform', `matrix(${worldMatrix(next).join(' ')})`)
    const rotating = Math.abs(angleDelta(base.rotationDeg, next.rotationDeg)) > 0.3
    const moved = rotating || next.scale !== base.scale || next.center.x !== base.center.x || next.center.y !== base.center.y
    if (overlayBox.current) {
      overlayBox.current.style.transform = moved ? `matrix(${screenMatrix(base, next).join(',')})` : ''
      overlayBox.current.style.opacity = rotating ? '0' : '1'
    }
    if (trafficBox.current) trafficBox.current.style.visibility = moved ? 'hidden' : 'visible'
    needle.current?.setAttribute('transform', `rotate(${next.rotationDeg.toFixed(1)})`)
    needleN.current?.setAttribute('transform', `rotate(${(-next.rotationDeg).toFixed(1)})`)
  }

  useImperativeHandle(apiRef, () => ({ applyLive, getLive: () => live.current }))

  // Al asentarse una cámara nueva (React ya dibujó todo con ella), se limpian las transformaciones.
  useLayoutEffect(() => {
    live.current = view
    if (overlayBox.current) {
      overlayBox.current.style.transform = ''
      overlayBox.current.style.opacity = '1'
    }
    if (trafficBox.current) trafficBox.current.style.visibility = 'visible'
  }, [view])

  // ── Gestos ─────────────────────────────────────────────────────
  const pointers = useRef(new Map<number, Pt>())
  const gesture = useRef<{
    start: MapView
    p0: Pt
    mid0?: Pt
    dist0?: number
    angle0?: number
    rotating: boolean
    rotated: boolean
    moved: boolean
    downAt: number
    tap: boolean
  } | null>(null)
  const lastTap = useRef<{ at: Pt; time: number } | null>(null)

  const local = (e: { clientX: number; clientY: number }, el: Element): Pt => {
    const r = el.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const twoFinger = () => {
    const [a, b] = [...pointers.current.values()]
    return {
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
    }
  }
  /** Empieza (o re-empieza) el gesto con los dedos que hay ahora. */
  const startGesture = (keepFlags = false) => {
    const prev = gesture.current
    const pts = [...pointers.current.values()]
    const base = {
      start: live.current, p0: pts[0], rotating: false,
      rotated: keepFlags ? (prev?.rotated ?? false) : false,
      moved: keepFlags ? (prev?.moved ?? false) : false,
      downAt: performance.now(), tap: !keepFlags && pts.length === 1,
    }
    if (pts.length >= 2) {
      const t = twoFinger()
      gesture.current = { ...base, mid0: t.mid, dist0: t.dist, angle0: t.angle, tap: false }
    } else {
      gesture.current = base
    }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('[data-ui]')) return // botones encima del mapa
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, local(e, e.currentTarget))
    startGesture(pointers.current.size > 1)
  }

  // Vista previa al pasar el cursor (solo mouse, y sin estar arrastrando).
  const hovered = useRef<string | null>(null)
  const setHover = (h: { id: string; at: Pt } | null) => {
    if ((h?.id ?? null) === hovered.current) return
    hovered.current = h?.id ?? null
    latest.current.onHoverLandmark?.(h)
  }
  const hoverAt = (e: PointerEvent<HTMLDivElement>) => {
    const p = latest.current
    if (!p.onHoverLandmark || e.pointerType !== 'mouse' || (e.target as Element).closest('[data-ui]')) return setHover(null)
    const at = local(e, e.currentTarget)
    const t = pickTarget(p.model, live.current, at, { icons: p.layers.places, references: false })
    const l = t?.kind === 'landmark' ? p.model.landmarks.find((x) => x.id === t.id) : undefined
    setHover(l ? { id: l.id, at: toScreen(live.current, l.at) } : null)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return hoverAt(e)
    setHover(null)
    pointers.current.set(e.pointerId, local(e, e.currentTarget))
    const g = gesture.current
    const { limits: lim } = latest.current
    if (pointers.current.size === 1) {
      const p = [...pointers.current.values()][0]
      const [dx, dy] = [p.x - g.p0.x, p.y - g.p0.y]
      if (!g.moved && Math.hypot(dx, dy) < TAP_MOVE) return
      g.moved = true
      g.tap = false
      applyLive(clampView(panBy(g.start, dx, dy), lim))
      return
    }
    // Dos dedos: pellizcar para acercar, girar y mover a la vez.
    const t = twoFinger()
    g.moved = true
    g.tap = false
    let turn = angleDelta(g.angle0!, t.angle)
    if (!g.rotating && Math.abs(turn) > ROTATE_START) g.rotating = true
    turn = g.rotating ? turn - Math.sign(turn) * ROTATE_START : 0
    if (turn !== 0) g.rotated = true
    let next = zoomAt(g.start, g.mid0!, t.dist / g.dist0!)
    next = clampView(next, lim)
    if (turn) next = rotateAt(next, g.mid0!, turn)
    next = panBy(next, t.mid.x - g.mid0!.x, t.mid.y - g.mid0!.y)
    applyLive(clampView(next, lim))
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    const at = local(e, e.currentTarget)
    pointers.current.delete(e.pointerId)
    const g = gesture.current
    if (pointers.current.size > 0) {
      // Queda un dedo: sigue moviendo desde donde está.
      startGesture(true)
      return
    }
    gesture.current = null
    if (!g) return
    const p = latest.current
    if (g.tap && performance.now() - g.downAt < TAP_TIME) {
      const prev = lastTap.current
      if (prev && performance.now() - prev.time < DOUBLE_TAP_TIME && Math.hypot(at.x - prev.at.x, at.y - prev.at.y) < 30) {
        lastTap.current = null
        p.onDoubleTap(at)
        return
      }
      lastTap.current = { at, time: performance.now() }
      // Modo fantasma: tocar un espacio en blanco revela ese nombre.
      if (p.ghost) {
        const hit = overlay.nameBoxes.find((n) => !p.revealed.has(n.streetId) && pointInBox(at, n.box))
        if (hit) {
          p.onReveal(hit.streetId)
          return
        }
      }
      p.onTap(
        p.pickTap
          ? p.pickTap(live.current, at)
          : pickTarget(p.model, live.current, at, {
              icons: p.layers.places,
              references: p.layers.references,
              selectedLandmarkId: p.selection?.kind === 'landmark' ? p.selection.id : undefined,
            }),
      )
      return
    }
    if (g.moved) p.onCommit(live.current, { rotated: g.rotated })
  }

  // Rueda del mouse: acercar (o girar con Mayús). Se asienta un momento después de parar.
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = container.current
    if (!el) return
    let timer = 0
    let rotated = false
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      const at = { x: e.clientX - r.left, y: e.clientY - r.top }
      const { limits: lim } = latest.current
      let next: MapView
      if (e.shiftKey) {
        next = rotateAt(live.current, at, (e.deltaY || e.deltaX) * 0.15)
        rotated = true
      } else {
        // En los touchpads, "pellizcar" llega como rueda con Ctrl y pasos más chicos.
        const speed = e.ctrlKey ? 0.01 : 0.0015
        next = zoomAt(live.current, at, Math.exp(-e.deltaY * speed))
      }
      applyLive(clampView(next, lim))
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        latest.current.onCommit(live.current, { rotated })
        rotated = false
      }, 160)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      window.clearTimeout(timer)
    }
  })

  const layer = { position: 'absolute', inset: 0, display: 'block' } as const
  return (
    <div
      ref={container}
      className="relative touch-none select-none overflow-hidden"
      style={{ width, height, background: MAP_STYLE.background, cursor: 'grab' }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)}
      role="application" aria-label="Mapa del Centro Histórico de Trujillo. Arrastra para mover, pellizca para acercar."
    >
      <svg width={width} height={height} style={layer} aria-hidden="true">
        <g ref={baseGroup} transform={`matrix(${worldMatrix(view).join(' ')})`}>
          <BaseShapes model={model} scale={view.scale} zoomedIn={zoomedIn} buildings={layers.buildings} context={layers.context} references={layers.references} />
          {props.highlights?.map((t) => <Highlight key={`${t.kind}-${t.id}`} model={model} target={t} scale={view.scale} />)}
          <Highlight model={model} target={selection} scale={view.scale} />
        </g>
      </svg>
      <div ref={trafficBox} style={layer}>
        {layers.traffic && <TrafficLayer model={model} view={view} style={layer} />}
      </div>
      <div ref={overlayBox} style={{ ...layer, transformOrigin: '0 0', transition: 'opacity 120ms' }}>
        <svg width={width} height={height} style={layer} aria-hidden="true">
          <g>{referenceText}</g>
          {overlay.content}
        </svg>
        {overlay.edgeChips.map((c) => (
          <button
            key={c.entryId} type="button" data-ui
            onClick={() => latest.current.onTap({ kind: 'entry', id: c.entryId })}
            aria-label={`Entrada ${c.name}, fuera de la pantalla, en esa dirección`}
            className="absolute flex h-6 items-center gap-1 whitespace-nowrap rounded-full border border-line bg-white/95 px-2 text-[11px] font-bold leading-none text-ink-soft shadow"
            // Centrada en su punto; en los costados, girada para leerse de abajo hacia arriba.
            style={{ left: c.x, top: c.y, transform: `translate(-50%, -50%) rotate(${c.vertical ? -90 : 0}deg)` }}
          >
            {/* Una portada chiquita (la misma marca del mapa): el letrero está en la dirección de esa entrada. */}
            <svg viewBox="-8 -8 16 16" className="h-3.5 w-3.5 shrink-0" aria-hidden="true" style={{ transform: c.vertical ? 'rotate(90deg)' : undefined }}>
              <rect x={-8} y={-8} width={16} height={16} rx={3} fill={MAP_STYLE.portal} />
              <path d={portalArchPath(8)} fill="none" stroke={MAP_STYLE.portalArch} strokeWidth={1.6} strokeLinecap="round" />
            </svg>
            {c.name}
          </button>
        ))}
      </div>
      <button
        type="button" data-ui onClick={() => latest.current.onCompass()}
        className={`absolute right-2 top-2 rounded-full drop-shadow transition-opacity ${props.compassHidden ? 'pointer-events-none opacity-0' : ''}`}
        aria-hidden={props.compassHidden || undefined} tabIndex={props.compassHidden ? -1 : undefined}
        title="Volver a Norte arriba" aria-label="Brújula: volver a Norte arriba"
      >
        <svg viewBox="-30 -30 60 60" className="h-12 w-12">
          <circle r={28} fill="#ffffff" fillOpacity={0.92} stroke="#a8a29e" strokeWidth={1.5} />
          <g ref={needle} transform={`rotate(${view.rotationDeg.toFixed(1)})`}>
            <path d="M 0 -15 L 5.5 0 L -5.5 0 Z" fill="#dc2626" />
            <path d="M 0 15 L 5.5 0 L -5.5 0 Z" fill="#a8a29e" />
            {/* La "N" gira con la aguja, pero se mantiene derecha para leerse. */}
            <g transform="translate(0 -21)">
              <text ref={needleN} transform={`rotate(${(-view.rotationDeg).toFixed(1)})`} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={800} fill="#991b1b">N</text>
            </g>
          </g>
        </svg>
      </button>
    </div>
  )
}

export default MapCanvas
