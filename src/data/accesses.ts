import type { RingAccess } from './types.ts'

// ARCHIVO GENERADO por scripts/osm-accesses.ts (npm run osm:accesses). No editar a mano.
// Accesos a la Av. España: vías de afuera que llegan a la Av. España pero no siguen hacia el
// centro (las portadas están en entries.ts). Datos: © OpenStreetMap contributors (ODbL).
// - lat, lon: dónde toca la Av. España (si tiene dos calzadas, el punto medio).
// - outerLat, outerLon: un punto de la vía ~130 m afuera (da su dirección).
// - flow: 'arrive' solo llega a la Av. España; 'leave' solo sale de ella; 'twoway' las dos cosas.
// - between: esquinas del anillo a cada lado; atCorner: la esquina, si llega justo ahí.
export const accesses: RingAccess[] = [
  { id: 'av-28-de-julio', name: 'Av. 28 de Julio', kind: 'avenue', lat: -8.116242, lon: -79.030285, outerLat: -8.116891, outerLon: -79.029353, flow: 'leave', between: ['espana-pizarro-arriba', 'espana-bolivar-arriba'], osmWays: [176875183], source: 'osm' },
  { id: 'av-29-de-diciembre', name: 'Av. 29 de Diciembre', kind: 'avenue', lat: -8.116256, lon: -79.026337, outerLat: -8.117676, outerLon: -79.026981, flow: 'twoway', between: ['espana-bolognesi-izquierda', 'espana-d-de-almagro-izquierda'], osmWays: [149746807, 524186083], source: 'osm' },
  { id: 'av-moche', name: 'Av. Moche', kind: 'avenue', lat: -8.11618, lon: -79.025439, outerLat: -8.117345, outerLon: -79.025072, flow: 'twoway', between: ['espana-d-de-almagro-izquierda', 'espana-orbegoso-izquierda'], osmWays: [521643816], source: 'osm' },
  { id: 'av-jose-maria-eguren', name: 'Av. José María Eguren', kind: 'avenue', lat: -8.109018, lon: -79.021502, outerLat: -8.109422, outerLon: -79.020745, flow: 'twoway', between: ['espana-estete-izquierda', 'espana-ayacucho-abajo'], osmWays: [524178145, 1458887746], source: 'osm' },
  { id: 'av-juan-pablo-ii', name: 'Av. Juan Pablo II', kind: 'avenue', lat: -8.110752, lon: -79.03289, outerLat: -8.111626, outerLon: -79.033708, flow: 'twoway', between: ['espana-d-de-almagro-derecha', 'espana-bolognesi-derecha'], atCorner: 'espana-bolognesi-derecha', osmWays: [523908981, 1274229016], source: 'osm' },
]
