import type { EntryPoint } from './types.ts'

// PORTADAS: vías de afuera que siguen de frente, cruzando la Av. España, como una calle
// del centro (continuationOf). Se decidió con datos de OSM, no por la importancia de la
// avenida: ver scripts/osm-portals.ts y referencia/portadas-tabla.md (Fase 4, Ajustes).
// Si es ENTRADA, SALIDA o DOBLE no se guarda aquí: sale del sentido de la primera cuadra
// de la calle interior (src/logic/portalType.ts).
// - outerX, outerY: punto hacia afuera en la imagen (esquema).
// - outerLat, outerLon: punto real de la avenida ~150 m afuera del anillo (OSM).
// La Av. Túpac Amaru se quitó: según OSM no toca la Av. España (decisión O8).
// Jr. Atahualpa y Jr. Francisco de Zela eran "accesos": siguen de frente en Gamarra y en
// Junín, así que son portadas. La Av. Pedro Muñiz (en OSM, "Calle Pedro Muñiz") sigue en Bolognesi.
// Confirmado por Camila en el terreno (Fase 4, Ajustes 2, Paso 1): la Av. Moche NO sigue de frente
// en D. de Almagro (pasa a ser un acceso, ver osm-accesses.ts); sí son portadas Túpac Yupanqui
// (→ D. de Almagro), Huayna Cápac (→ Orbegoso), Salaverry (→ D. de Almagro) y Agricultura (→ Colón).
export const entries: EntryPoint[] = [
  { id: 'av-larco', name: 'Av. Larco', kind: 'avenue', rank: 'major', intersectionId: 'espana-pizarro-arriba', side: 'top', continuationOf: 'pizarro', outerX: 965, outerY: 56, outerLat: -8.116474, outerLon: -79.031881, source: 'mapa' },
  { id: 'av-mansiche', name: 'Av. Mansiche', kind: 'avenue', rank: 'major', intersectionId: 'espana-orbegoso-derecha', side: 'right', continuationOf: 'orbegoso', outerX: 2232, outerY: 1423, outerLat: -8.107439, outerLon: -79.031854, source: 'mapa' },
  { id: 'av-vera-enriquez', name: 'Av. Vera Enríquez', kind: 'avenue', rank: 'major', intersectionId: 'espana-junin-derecha', side: 'right', continuationOf: 'junin', outerX: 2372, outerY: 1904, outerLat: -8.10523, outerLon: -79.030054, source: 'mapa' },
  { id: 'av-miraflores', name: 'Av. Miraflores', kind: 'avenue', rank: 'major', intersectionId: 'espana-san-martin-abajo', side: 'bottom', continuationOf: 'san-martin', outerX: 1451, outerY: 2776, outerLat: -8.104291, outerLon: -79.024829, source: 'mapa' },
  { id: 'av-el-ejercito', name: 'Av. El Ejército', kind: 'avenue', rank: 'major', intersectionId: 'espana-independencia-abajo', side: 'bottom', continuationOf: 'independencia', outerX: 1249, outerY: 2776, outerLat: -8.104958, outerLon: -79.023632, source: 'mapa' },
  { id: 'av-peru', name: 'Av. Perú', kind: 'avenue', rank: 'major', intersectionId: 'espana-bolivar-abajo', side: 'bottom', continuationOf: 'bolivar', outerX: 788, outerY: 2790, outerLat: -8.1062, outerLon: -79.021212, source: 'mapa' },
  { id: 'jr-union', name: 'Jr. Unión', kind: 'jiron', rank: 'minor', intersectionId: 'espana-ayacucho-abajo', side: 'bottom', continuationOf: 'ayacucho', outerX: 572, outerY: 2776, outerLat: -8.107422, outerLon: -79.020605, source: 'mapa' },
  { id: 'jr-atahualpa', name: 'Jr. Atahualpa', kind: 'jiron', rank: 'minor', intersectionId: 'espana-gamarra-izquierda', side: 'left', continuationOf: 'gamarra', outerX: 31, outerY: 1531, outerLat: -8.114699, outerLon: -79.022519, source: 'osm' },
  { id: 'jr-francisco-de-zela', name: 'Jr. Francisco de Zela', kind: 'jiron', rank: 'minor', intersectionId: 'espana-junin-izquierda', side: 'left', continuationOf: 'junin', outerX: 71, outerY: 1902, outerLat: -8.112763, outerLon: -79.021623, source: 'osm' },
  { id: 'av-tupac-yupanqui', name: 'Av. Túpac Yupanqui', kind: 'avenue', rank: 'minor', intersectionId: 'espana-d-de-almagro-izquierda', side: 'left', continuationOf: 'd-de-almagro', outerX: 30, outerY: 936, outerLat: -8.116854, outerLon: -79.024703, source: 'confirmado-camila' },
  { id: 'av-huayna-capac', name: 'Av. Huayna Cápac', kind: 'avenue', rank: 'minor', intersectionId: 'espana-orbegoso-izquierda', side: 'left', continuationOf: 'orbegoso', outerX: 30, outerY: 1214, outerLat: -8.11585, outerLon: -79.02363, source: 'confirmado-camila' },
  { id: 'jr-salaverry', name: 'Jr. Salaverry', kind: 'jiron', rank: 'minor', intersectionId: 'espana-d-de-almagro-derecha', side: 'right', continuationOf: 'd-de-almagro', outerX: 2140, outerY: 1076, outerLat: -8.108372, outerLon: -79.033053, source: 'confirmado-camila' },
  { id: 'av-agricultura', name: 'Av. Agricultura', kind: 'avenue', rank: 'minor', intersectionId: 'espana-colon-derecha', side: 'right', continuationOf: 'colon', outerX: 1935, outerY: 2134, outerLat: -8.104899, outerLon: -79.02855, source: 'confirmado-camila' },
  { id: 'av-pedro-muniz', name: 'Av. Pedro Muñiz', kind: 'avenue', rank: 'major', intersectionId: 'espana-bolognesi-derecha', side: 'right', continuationOf: 'bolognesi', outerX: 2048, outerY: 767, outerLat: -8.109757, outerLon: -79.034139, source: 'osm' },
]
