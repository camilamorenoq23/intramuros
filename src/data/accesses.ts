import type { RingAccess } from './types.ts'

// ARCHIVO GENERADO por scripts/osm-accesses.ts (npm run osm:accesses). No editar a mano.
// Accesos a la Av. España: vías de afuera que llegan a la Av. España pero no siguen hacia el
// centro (las 8 portadas están en entries.ts). Datos: © OpenStreetMap contributors (ODbL).
// - lat, lon: dónde toca la Av. España (si tiene dos calzadas, el punto medio).
// - outerLat, outerLon: un punto de la vía ~130 m afuera (da su dirección).
// - flow: 'arrive' solo llega a la Av. España; 'leave' solo sale de ella; 'twoway' las dos cosas.
// - between: esquinas del anillo a cada lado; atCorner: la esquina, si llega justo ahí.
export const accesses: RingAccess[] = [
  { id: 'av-28-de-julio', name: 'Av. 28 de Julio', kind: 'avenue', lat: -8.116242, lon: -79.030285, outerLat: -8.116891, outerLon: -79.029353, flow: 'leave', between: ['espana-pizarro-arriba', 'espana-bolivar-arriba'], osmWays: [176875183], source: 'osm' },
  { id: 'av-29-de-diciembre', name: 'Av. 29 de Diciembre', kind: 'avenue', lat: -8.116256, lon: -79.026337, outerLat: -8.117676, outerLon: -79.026981, flow: 'twoway', between: ['espana-bolognesi-izquierda', 'espana-d-de-almagro-izquierda'], osmWays: [149746807, 524186083], source: 'osm' },
  { id: 'jr-atahualpa', name: 'Jr. Atahualpa', kind: 'jiron', lat: -8.113594, lon: -79.02364, outerLat: -8.114699, outerLon: -79.022519, flow: 'leave', between: ['espana-orbegoso-izquierda', 'espana-gamarra-izquierda'], atCorner: 'espana-gamarra-izquierda', osmWays: [1280577441], source: 'osm' },
  { id: 'jr-francisco-de-zela', name: 'Jr. Francisco de Zela', kind: 'jiron', lat: -8.111995, lon: -79.022663, outerLat: -8.112763, outerLon: -79.021623, flow: 'arrive', between: ['espana-gamarra-izquierda', 'espana-junin-izquierda'], atCorner: 'espana-junin-izquierda', osmWays: [522550072], source: 'osm' },
  { id: 'av-jose-maria-eguren', name: 'Av. José María Eguren', kind: 'avenue', lat: -8.109018, lon: -79.021502, outerLat: -8.109422, outerLon: -79.020745, flow: 'twoway', between: ['espana-estete-izquierda', 'espana-ayacucho-abajo'], osmWays: [524178145, 1458887746], source: 'osm' },
  { id: 'av-juan-pablo-ii', name: 'Av. Juan Pablo II', kind: 'avenue', lat: -8.110752, lon: -79.03289, outerLat: -8.111626, outerLon: -79.033708, flow: 'twoway', between: ['espana-d-de-almagro-derecha', 'espana-bolognesi-derecha'], atCorner: 'espana-bolognesi-derecha', osmWays: [523908981, 1274229016], source: 'osm' },
]
