import type { Pt } from './cityMap.ts'

// Rectángulos en la pantalla (en píxeles): sirven para que los textos y marcas
// del mapa no se encimen ni tapen los botones.

/** Rectángulo de pantalla reservado para otra cosa (brújula, botones, panel). */
export interface ScreenRect {
  x: number
  y: number
  width: number
  height: number
}

/** Rectángulo girado: centro, medio ancho, medio alto y ángulo (radianes). */
export interface Box {
  cx: number
  cy: number
  hw: number
  hh: number
  angle: number
}

export const rectToBox = (r: ScreenRect): Box => ({ cx: r.x + r.width / 2, cy: r.y + r.height / 2, hw: r.width / 2, hh: r.height / 2, angle: 0 })

export function boxesOverlap(a: Box, b: Box): boolean {
  // Prueba de los ejes separadores: si en algún eje no se tocan, no se encuentran.
  const axes = [a.angle, a.angle + Math.PI / 2, b.angle, b.angle + Math.PI / 2]
  for (const t of axes) {
    const [ux, uy] = [Math.cos(t), Math.sin(t)]
    const project = (box: Box) => {
      const c = box.cx * ux + box.cy * uy
      const r =
        box.hw * Math.abs(Math.cos(box.angle) * ux + Math.sin(box.angle) * uy) +
        box.hh * Math.abs(-Math.sin(box.angle) * ux + Math.cos(box.angle) * uy)
      return [c - r, c + r]
    }
    const [a0, a1] = project(a)
    const [b0, b1] = project(b)
    if (a1 < b0 || b1 < a0) return false
  }
  return true
}

/** Puntos de control de un rectángulo (girado): centro, esquinas y medios de los lados. */
export function boxPoints(box: Box): Pt[] {
  const [c, sn] = [Math.cos(box.angle), Math.sin(box.angle)]
  const out: Pt[] = []
  for (const fx of [-1, 0, 1]) {
    for (const fy of [-1, 0, 1]) {
      const [dx, dy] = [fx * box.hw, fy * box.hh]
      out.push({ x: box.cx + dx * c - dy * sn, y: box.cy + dx * sn + dy * c })
    }
  }
  return out
}
