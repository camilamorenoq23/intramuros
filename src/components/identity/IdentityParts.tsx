import { useMemo } from 'react'
import type { CityMapModel } from '../../logic/cityMap.ts'
import { fitView, toScreen } from '../../logic/mapView.ts'
import { perspectiveRotation } from '../../logic/perspective.ts'
import { portalsOf } from '../../logic/portals.ts'
import { portalArchPath } from '../mapOverlay.tsx'
import type { Direction } from './directions.ts'
import { displayFont } from './identityStyle.ts'

// Piezas de las 3 direcciones de identidad: logotipo, banda de adorno y el óvalo dibujado.

/** Marca de portada (el arco): la misma del mapa. */
function ArchMark({ size, fill, arch }: { size: number; fill: string; arch: string }) {
  return (
    <svg viewBox="-10 -10 20 20" width={size} height={size} aria-hidden="true">
      <rect x={-10} y={-10} width={20} height={20} rx={3} fill={fill} />
      <path d={portalArchPath(10)} fill="none" stroke={arch} strokeWidth={2} strokeLinecap="round" />
    </svg>
  )
}

/** Ventana en arco con reja de fierro forjado (B · Casonas). */
function WindowMark({ size, d }: { size: number; d: Direction }) {
  const iron = d.colors.support
  return (
    <svg viewBox="0 0 24 30" width={size * 0.8} height={size} aria-hidden="true">
      <path d="M2 29 V12 A10 10 0 0 1 22 12 V29 Z" fill={d.colors.primary} stroke={iron} strokeWidth={1.6} />
      {[7, 12, 17].map((x) => <line key={x} x1={x} y1={x === 12 ? 2.2 : 4.5} x2={x} y2={29} stroke={iron} strokeWidth={1.3} />)}
      <line x1={2} y1={18} x2={22} y2={18} stroke={iron} strokeWidth={1.3} />
      {[9.5, 14.5].map((x) => <circle key={x} cx={x} cy={23.5} r={2.2} fill="none" stroke={iron} strokeWidth={1.1} />)}
    </svg>
  )
}

/** Rombo escalonado (C · Chan Chan): un solo módulo del friso. */
function StepMark({ size, d }: { size: number; d: Direction }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect width={24} height={24} fill={d.colors.field} />
      <path d="M12 3 L15 3 L15 6 L18 6 L18 9 L21 9 L21 15 L18 15 L18 18 L15 18 L15 21 L9 21 L9 18 L6 18 L6 15 L3 15 L3 9 L6 9 L6 6 L9 6 L9 3 Z" fill="none" stroke={d.colors.support} strokeWidth={1.6} />
      <rect x={10} y={10} width={4} height={4} fill={d.colors.support} />
    </svg>
  )
}

/** Logotipo "Intramuros" de cada dirección. `inverse` = sobre la banda de color. */
export function Wordmark({ d, size = 30, inverse = false }: { d: Direction; size?: number; inverse?: boolean }) {
  const ink = inverse ? d.colors.onField : d.colors.ink
  const mark =
    d.id === 'a' ? <ArchMark size={size * 1.1} fill={inverse ? d.colors.onField : d.colors.field} arch={inverse ? d.colors.field : d.colors.support} />
    : d.id === 'b' ? <WindowMark size={size * 1.25} d={d} />
    : <StepMark size={size * 1.05} d={d} />
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-2.5">
        {mark}
        <span style={{ ...displayFont(d), fontSize: size, color: ink, fontWeight: d.id === 'b' ? 800 : 700, letterSpacing: d.id === 'a' ? '0.09em' : displayFont(d).letterSpacing }}>
          Intramuros
        </span>
      </span>
      {/* A: una línea almenada bajo el nombre (la muralla). */}
      {d.id === 'a' && (
        <svg height={6} className="mt-1 w-full" aria-hidden="true" preserveAspectRatio="none">
          <defs>
            <pattern id={`almenas-${inverse ? 'i' : 'n'}`} width={12} height={6} patternUnits="userSpaceOnUse">
              <rect x={0} y={0} width={7} height={6} fill={inverse ? d.colors.support : d.colors.field} />
            </pattern>
          </defs>
          <rect width="100%" height={6} fill={`url(#almenas-${inverse ? 'i' : 'n'})`} />
        </svg>
      )}
    </span>
  )
}

/**
 * Banda de adorno bajo el campo de color de arriba (la "firma" de cada dirección):
 * A, almenas de la muralla; B, una reja de fierro forjado; C, el friso de red de Chan Chan.
 */
export function Band({ d }: { d: Direction }) {
  const c = d.colors
  if (d.id === 'a') {
    return (
      <svg height={10} className="block w-full" aria-hidden="true" style={{ background: c.ground }}>
        <defs>
          <pattern id="banda-a" width={22} height={10} patternUnits="userSpaceOnUse">
            <rect x={0} y={0} width={13} height={10} fill={c.field} />
          </pattern>
        </defs>
        <rect width="100%" height={10} fill="url(#banda-a)" />
      </svg>
    )
  }
  if (d.id === 'b') {
    return (
      <svg height={18} className="block w-full" aria-hidden="true" style={{ background: c.field }}>
        <defs>
          {/* Reja: barrotes verticales con anillos entre ellos, entre dos barras horizontales. */}
          <pattern id="banda-b" width={14} height={18} patternUnits="userSpaceOnUse">
            <line x1={0} y1={0} x2={0} y2={18} stroke={c.support} strokeWidth={1.8} />
            <circle cx={7} cy={9} r={4} fill="none" stroke={c.support} strokeWidth={1.4} />
          </pattern>
        </defs>
        <rect width="100%" height={18} fill="url(#banda-b)" />
        <line x1={0} y1={1} x2="100%" y2={1} stroke={c.support} strokeWidth={2} />
        <line x1={0} y1={17} x2="100%" y2={17} stroke={c.support} strokeWidth={2} />
      </svg>
    )
  }
  return (
    <svg height={16} className="block w-full" aria-hidden="true" style={{ background: c.field }}>
      <defs>
        <pattern id="banda-c" width={16} height={16} patternUnits="userSpaceOnUse">
          <path d="M0 8 L8 0 L16 8 L8 16 Z" fill="none" stroke={c.support} strokeWidth={1.3} />
          <rect x={6.5} y={6.5} width={3} height={3} fill={c.support} />
        </pattern>
      </defs>
      <rect width="100%" height={16} fill="url(#banda-c)" />
    </svg>
  )
}

/**
 * El óvalo dibujado (sin calles con nombre): manzanas, Av. España y las 8 portadas.
 * Es la imagen de la portada de la app. Se mira entrando por la Av. El Ejército (el óvalo queda vertical).
 */
export function OvalPicture({ d, model, width, height }: { d: Direction; model: CityMapModel; width: number; height: number }) {
  const shapes = useMemo(() => {
    const view = fitView(model.ovalExtent, perspectiveRotation('entry:av-el-ejercito', model), width, height, 14)
    const S = (p: { x: number; y: number }) => toScreen(view, p)
    const path = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${S(p).x.toFixed(1)} ${S(p).y.toFixed(1)}`).join('') + 'Z'
    return {
      oval: path(model.ovalExtent),
      blocks: model.blocks.map((b) => ({ id: b.id, d: path(b.points), square: b.isSquare })),
      portals: portalsOf(model).map((p) => ({ id: p.id, at: S(p.at) })),
      r: Math.max(7, Math.min(width, height) / 34),
    }
  }, [model, width, height])
  const m = d.map
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" role="img" aria-label="El óvalo del Centro Histórico con sus 8 portadas">
      {/* A: la Av. España dibujada como muralla (un borde grueso). */}
      <path d={shapes.oval} fill={m.street} stroke={d.id === 'a' ? d.colors.field : 'none'} strokeWidth={d.id === 'a' ? 5 : 0} strokeLinejoin="round" />
      {shapes.blocks.map((b) => <path key={b.id} d={b.d} fill={b.square ? '#e9dcc0' : m.block} />)}
      {shapes.portals.map((p) => (
        <g key={p.id} transform={`translate(${p.at.x.toFixed(1)} ${p.at.y.toFixed(1)})`}>
          <rect x={-shapes.r} y={-shapes.r} width={2 * shapes.r} height={2 * shapes.r} rx={shapes.r * 0.3} fill={m.portal} stroke="#ffffff" strokeWidth={1.5} />
          <path d={portalArchPath(shapes.r)} fill="none" stroke={m.portalArch} strokeWidth={Math.max(1.4, shapes.r * 0.17)} strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}
