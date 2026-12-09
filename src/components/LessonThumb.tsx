import { useMemo } from 'react'
import type { CityMapModel, Pt } from '../logic/cityMap.ts'
import type { Lesson } from '../logic/lessons.ts'
import { fitView, toScreen } from '../logic/mapView.ts'
import { portalsOf } from '../logic/portals.ts'
import { THEME_COLORS as C } from './identity/theme.ts'
import { MAP_STYLE } from './mapStyle.ts'

// Miniatura de una lección para la lista de Aprender (Ajustes 2, Paso 5): el óvalo con el
// norte arriba y, en ocre, lo que esa lección resalta (calles, la muralla, lugares, portadas).
// En la lección de los sentidos, las calles se pintan alternadas: una va, la siguiente vuelve.

const SIZE = 64

export function LessonThumb({ model, lesson, size = SIZE }: { model: CityMapModel; lesson: Lesson; size?: number }) {
  const s = useMemo(() => {
    const view = fitView(model.ovalExtent, 0, size, size, 4)
    const S = (p: Pt) => toScreen(view, p)
    const line = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${S(p).x.toFixed(1)} ${S(p).y.toFixed(1)}`).join('')
    const m = lesson.map
    const streetIds = new Set(m.highlights.filter((h) => h.kind === 'street').map((h) => h.id))
    const ring = streetIds.has('av-espana')
    const order = new Map<string, number>()
    if (m.traffic) {
      // Sentidos: las calles en el orden de cada eje, una sí y una no.
      const seen = new Map<string, number>()
      for (const x of model.streets) if (x.streetId !== 'av-espana' && !seen.has(x.streetId)) seen.set(x.streetId, seen.size)
      seen.forEach((v, k) => order.set(k, v))
    }
    const lines = model.streets
      .filter((x) => x.streetId !== 'av-espana' && !x.hidden && (streetIds.has(x.streetId) || m.traffic))
      .map((x) => ({ id: x.segmentId, d: line(x.points), color: m.traffic ? ((order.get(x.streetId) ?? 0) % 2 ? C.almagre : C.ochre) : C.ochre }))
    const dots = m.highlights.flatMap((h) => {
      const at =
        h.kind === 'landmark' ? model.landmarks.find((l) => l.id === h.id)?.at
        : h.kind === 'reference' ? model.references.find((r) => r.id === h.id)?.at
        : h.kind === 'corner' ? model.corners.find((c) => c.id === h.id)?.at
        : undefined
      return at ? [{ id: `${h.kind}-${h.id}`, at: S(at), big: h.kind !== 'corner' }] : []
    })
    const portals = m.focusEntries ? portalsOf(model).map((p) => ({ id: p.id, at: S(p.at) })) : []
    return {
      oval: line(model.ovalExtent) + 'Z', ring, lines, dots, portals,
      blocks: model.blocks.map((b) => ({ id: b.id, d: line(b.points) + 'Z', square: b.isSquare })),
    }
  }, [model, lesson, size])
  return (
    <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true" className="shrink-0">
      <path d={s.oval} fill={MAP_STYLE.street} stroke={s.ring ? C.ochre : C.wall} strokeWidth={s.ring ? 3 : 1.5} strokeLinejoin="round" />
      {s.blocks.map((b) => <path key={b.id} d={b.d} fill={b.square ? MAP_STYLE.squareFloor : MAP_STYLE.block} />)}
      {s.lines.map((l) => <path key={l.id} d={l.d} fill="none" stroke={l.color} strokeWidth={2.4} strokeLinecap="round" />)}
      {s.portals.map((p) => <rect key={p.id} x={p.at.x - 2.2} y={p.at.y - 2.2} width={4.4} height={4.4} rx={1} fill={C.ochre} stroke={C.wall} strokeWidth={0.8} />)}
      {s.dots.map((d) => <circle key={d.id} cx={d.at.x} cy={d.at.y} r={d.big ? 3.4 : 2} fill={C.ochre} stroke={C.wall} strokeWidth={1} />)}
    </svg>
  )
}
