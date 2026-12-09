import type { Landmark, LandmarkCategory } from '../data/types.ts'
import { CATEGORY_LABELS } from './categories.ts'
import { GLYPH_LABELS, glyphFor, type GlyphId } from './glyphs.ts'
import { GlyphBadge } from './mapIcons.tsx'
import { MAP_STYLE } from './mapStyle.ts'
import { PortalSign, portalArchPath } from './mapOverlay.tsx'
import type { PortalType } from '../logic/portalType.ts'

// Leyenda del mapa: los íconos agrupados por categoría, cada uno con lo que
// significa. Es plegable (<details>): cerrada solo ocupa una línea.
// Al pasar el mouse sobre un ícono se ven los lugares que lo usan.

const ORDER: LandmarkCategory[] = [
  'square', 'church', 'government', 'justice', 'casona', 'museum', 'school', 'university', 'health', 'bank', 'service', 'culture', 'sport', 'shop',
]

interface MapLegendProps {
  landmarks: Landmark[]
  defaultOpen?: boolean
}

function MapLegend({ landmarks, defaultOpen = false }: MapLegendProps) {
  // Por categoría: cada ícono con los nombres de sus lugares.
  const groups = ORDER.map((category) => {
    const glyphs = new Map<GlyphId, string[]>()
    for (const l of landmarks.filter((x) => x.category === category && x.category !== 'walk')) {
      const g = glyphFor(l.id, l.category)
      glyphs.set(g, [...(glyphs.get(g) ?? []), l.name])
    }
    return { category, glyphs: [...glyphs] }
  }).filter((g) => g.glyphs.length > 0)

  return (
    <details open={defaultOpen} className="group rounded-btn border border-line-soft bg-ground">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-sm font-semibold text-ink">
        Leyenda de íconos
        <span className="text-muted transition-transform group-open:rotate-180" aria-hidden="true">▾</span>
      </summary>
      <div className="space-y-2 px-3 pb-3">
        <section>
          <h3 className="text-xs font-bold text-muted">Portadas y accesos</h3>
          <ul className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-xs text-ink-soft">
            {(['entrada', 'salida', 'doble'] as PortalType[]).map((t) => (
              <li key={t} className="flex min-w-0 items-center gap-1.5">
                <PortalLegendIcon type={t} />
                <span className="truncate">{{ entrada: 'Entrada (los autos entran)', salida: 'Salida (los autos salen)', doble: 'Doble sentido', peatonal: 'Peatonal' }[t]}</span>
              </li>
            ))}
            <li className="flex min-w-0 items-center gap-1.5">
              <svg width={30} height={18} viewBox="-15 -9 30 18" aria-hidden="true">
                <circle r={5} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.2} />
                <circle r={1.9} fill={MAP_STYLE.portalArch} />
              </svg>
              <span className="truncate">Acceso (llega en T)</span>
            </li>
          </ul>
        </section>
        {groups.map((g) => (
          <section key={g.category}>
            <h3 className="text-xs font-bold text-muted">{CATEGORY_LABELS[g.category]}</h3>
            <ul className="mt-0.5 grid grid-cols-2 gap-x-2 gap-y-0.5">
              {g.glyphs.map(([glyph, names]) => (
                <li key={glyph} title={names.join(', ')} className="flex min-w-0 items-center gap-1.5 text-xs text-ink-soft">
                  <GlyphBadge glyph={glyph} size={18} />
                  <span className="truncate">{GLYPH_LABELS[glyph]}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </details>
  )
}

/** La marca de una portada con su señal, como en el mapa (la avenida sale hacia la derecha del ícono). */
function PortalLegendIcon({ type }: { type: PortalType }) {
  const r = 7
  return (
    <svg width={30} height={18} viewBox="-9 -9 30 18" aria-hidden="true">
      <rect x={-r} y={-r} width={2 * r} height={2 * r} rx={r * 0.3} fill={MAP_STYLE.portal} stroke="#ffffff" strokeWidth={1.2} />
      <path d={portalArchPath(r)} fill="none" stroke={MAP_STYLE.portalArch} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      <PortalSign at={{ x: r + 4.4 * 0.4 + 0.5, y: 0 }} out={{ x: 1, y: 0 }} r={5} type={type} />
    </svg>
  )
}

export default MapLegend
