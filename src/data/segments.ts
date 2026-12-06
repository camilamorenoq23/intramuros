import type { Segment, SegmentFlow, Source } from './types.ts'

// Cuadras (aristas del grafo). Cada calle se describe como la lista de sus
// esquinas EN EL ORDEN EN QUE SE RECORRE; la función chain() crea una cuadra
// entre cada par de esquinas vecinas.
// En calles de un solo sentido el orden de la lista es el sentido del tránsito.

function chain(
  streetId: string,
  corners: string[],
  flow: SegmentFlow,
  source: Source = 'mapa',
  startIndex = 1,
): Segment[] {
  return corners.slice(1).map((to, i) => ({
    id: `${streetId}-${startIndex + i}`,
    streetId,
    from: corners[i],
    to,
    flow,
    source,
  }))
}

export const segments: Segment[] = [
  // ── Horizontales ──────────────────────────────────────────────
  // A. Ugarte (←): de San Martín hacia la Av. España (no toca Ayacucho: O1, fuente OSM)
  ...chain('a-ugarte', [
    'a-ugarte-san-martin', 'a-ugarte-independencia', 'a-ugarte-pizarro', 'a-ugarte-bolivar',
  ], 'oneway'),
  ...chain('a-ugarte', ['a-ugarte-bolivar', 'espana-a-ugarte-izquierda'], 'oneway', 'osm', 4),

  // Bolognesi (→): de la Av. España (izquierda) hacia la Av. España (derecha).
  // La primera cuadra (Av. España → Grau, muy corta) es O10, fuente OSM.
  ...chain('bolognesi', ['espana-bolognesi-izquierda', 'bolognesi-grau'], 'oneway', 'osm'),
  ...chain('bolognesi', [
    'bolognesi-grau', 'bolognesi-ayacucho', 'bolognesi-bolivar', 'bolognesi-pizarro',
    'bolognesi-independencia', 'bolognesi-san-martin', 'bolognesi-zepita',
    'espana-bolognesi-derecha',
  ], 'oneway', 'mapa', 2),

  // D. de Almagro (←): de la Av. España (derecha) hacia la Av. España (izquierda)
  ...chain('d-de-almagro', [
    'espana-d-de-almagro-derecha', 'd-de-almagro-zepita', 'd-de-almagro-san-martin',
    'd-de-almagro-independencia', 'd-de-almagro-pizarro', 'd-de-almagro-bolivar',
    'd-de-almagro-ayacucho', 'd-de-almagro-grau', 'espana-d-de-almagro-izquierda',
  ], 'oneway'),

  // Orbegoso (→): de la Av. España (izquierda) hacia la Av. España (derecha)
  ...chain('orbegoso', [
    'espana-orbegoso-izquierda', 'orbegoso-grau', 'orbegoso-ayacucho', 'orbegoso-bolivar',
    'orbegoso-pizarro', 'orbegoso-independencia', 'orbegoso-san-martin', 'orbegoso-zepita',
    'espana-orbegoso-derecha',
  ], 'oneway'),

  // Gamarra (←): de la Av. España (derecha) hacia la Av. España (izquierda).
  // Su primera cuadra (Av. España → Zepita) tiene dos calzadas separadas por un
  // jardín, una por sentido: es de doble sentido (O4, confirmado por Camila).
  ...chain('gamarra', ['espana-gamarra-derecha', 'gamarra-zepita'], 'twoway', 'confirmado-camila'),
  ...chain('gamarra', [
    'gamarra-zepita', 'gamarra-san-martin', 'gamarra-independencia', 'gamarra-pizarro',
    'gamarra-bolivar', 'gamarra-ayacucho', 'gamarra-grau', 'espana-gamarra-izquierda',
  ], 'oneway', 'mapa', 2),

  // Junín (→): de la Av. España (izquierda) hacia la Av. España (derecha).
  // Primera cuadra (Av. España → Grau): O2, fuente OSM.
  // Última cuadra (Zepita → Av. España): doble sentido (O6, confirmado por Camila).
  ...chain('junin', ['espana-junin-izquierda', 'junin-grau'], 'oneway', 'osm'),
  ...chain('junin', [
    'junin-grau', 'junin-ayacucho', 'junin-bolivar', 'junin-pizarro',
    'junin-independencia', 'junin-san-martin', 'junin-zepita',
  ], 'oneway', 'mapa', 2),
  ...chain('junin', ['junin-zepita', 'espana-junin-derecha'], 'twoway', 'confirmado-camila', 8),

  // Colón (←): de la Av. España (derecha) hacia la Av. España (izquierda).
  // Ahora cruza Zepita y Grau (O3 y O2, fuente OSM).
  ...chain('colon', ['espana-colon-derecha', 'colon-zepita', 'colon-san-martin'], 'oneway', 'osm'),
  ...chain('colon', [
    'colon-san-martin', 'colon-independencia', 'colon-pizarro', 'colon-bolivar', 'colon-ayacucho',
  ], 'oneway', 'mapa', 3),
  ...chain('colon', ['colon-ayacucho', 'colon-grau', 'espana-colon-izquierda'], 'oneway', 'osm', 7),

  // Estete (→): de la Av. España (izquierda) hacia la Av. España (derecha).
  // La última cuadra (San Martín → Av. España) es O5, fuente OSM.
  ...chain('estete', [
    'espana-estete-izquierda', 'estete-ayacucho', 'estete-bolivar', 'estete-pizarro',
    'estete-independencia', 'estete-san-martin',
  ], 'oneway'),
  ...chain('estete', ['estete-san-martin', 'espana-estete-derecha'], 'oneway', 'osm', 6),

  // ── Verticales ────────────────────────────────────────────────
  // Grau (↑): de la Av. España (abajo) hacia la Av. España (arriba).
  // Las dos primeras cuadras (Av. España → Colón → Junín) son O2, fuente OSM.
  // La última (Bolognesi → Av. España, muy corta) es O10, fuente OSM.
  ...chain('grau', ['espana-grau-abajo', 'colon-grau', 'junin-grau'], 'oneway', 'osm'),
  ...chain('grau', [
    'junin-grau', 'gamarra-grau', 'orbegoso-grau', 'd-de-almagro-grau', 'bolognesi-grau',
  ], 'oneway', 'mapa', 3),
  ...chain('grau', ['bolognesi-grau', 'espana-grau-arriba'], 'oneway', 'osm', 7),

  // Ayacucho (↓): de la Av. España (arriba) hacia la Av. España (abajo).
  // Empieza en la Av. España sin tocar A. Ugarte (O1, fuente OSM).
  ...chain('ayacucho', ['espana-ayacucho-arriba', 'bolognesi-ayacucho'], 'oneway', 'osm'),
  ...chain('ayacucho', [
    'bolognesi-ayacucho', 'd-de-almagro-ayacucho', 'orbegoso-ayacucho',
    'gamarra-ayacucho', 'junin-ayacucho', 'colon-ayacucho', 'estete-ayacucho',
    'espana-ayacucho-abajo',
  ], 'oneway', 'mapa', 2),

  // Bolívar (↑): de la Av. España (abajo) hacia la Av. España (arriba)
  ...chain('bolivar', [
    'espana-bolivar-abajo', 'estete-bolivar', 'colon-bolivar', 'junin-bolivar',
    'gamarra-bolivar', 'orbegoso-bolivar', 'd-de-almagro-bolivar', 'bolognesi-bolivar',
    'a-ugarte-bolivar', 'espana-bolivar-arriba',
  ], 'oneway'),

  // Pizarro, tramo vehicular (↓): de la Av. España/Av. Larco hasta Orbegoso.
  // Confirmado por Camila: la flecha ▲ junto a Av. Larco no es de Pizarro.
  ...chain('pizarro', [
    'espana-pizarro-arriba', 'a-ugarte-pizarro', 'bolognesi-pizarro',
    'd-de-almagro-pizarro', 'orbegoso-pizarro',
  ], 'oneway', 'confirmado-camila'),
  // Pizarro, tramo peatonal: de Orbegoso a Estete, y luego la Plazuela El Recreo
  // hasta la Av. España. Las calles transversales sí lo cruzan en auto.
  ...chain('pizarro', [
    'orbegoso-pizarro', 'gamarra-pizarro', 'junin-pizarro', 'colon-pizarro',
    'estete-pizarro', 'espana-pizarro-abajo',
  ], 'pedestrian', 'confirmado-camila', 5),

  // Independencia (↑): de la Av. España (abajo) hacia la Av. España (arriba)
  ...chain('independencia', [
    'espana-independencia-abajo', 'estete-independencia', 'colon-independencia',
    'junin-independencia', 'gamarra-independencia', 'orbegoso-independencia',
    'd-de-almagro-independencia', 'bolognesi-independencia', 'a-ugarte-independencia',
    'espana-independencia-arriba',
  ], 'oneway'),

  // San Martín (↓): de la Av. España (arriba) hacia la Av. España (abajo)
  ...chain('san-martin', [
    'espana-san-martin-arriba', 'a-ugarte-san-martin', 'bolognesi-san-martin',
    'd-de-almagro-san-martin', 'orbegoso-san-martin', 'gamarra-san-martin',
    'junin-san-martin', 'colon-san-martin', 'estete-san-martin', 'espana-san-martin-abajo',
  ], 'oneway'),

  // Zepita (↑): de Colón hacia Bolognesi. La cuadra Colón → Junín es O3, fuente OSM.
  ...chain('zepita', ['colon-zepita', 'junin-zepita'], 'oneway', 'osm'),
  ...chain('zepita', [
    'junin-zepita', 'gamarra-zepita', 'orbegoso-zepita', 'd-de-almagro-zepita',
    'bolognesi-zepita',
  ], 'oneway', 'mapa', 2),

  // ── Av. España (doble sentido, confirmado por Camila) ─────────
  // Recorrida en sentido horario en la imagen, empezando arriba-izquierda.
  ...chain('av-espana', [
    'espana-a-ugarte-izquierda', 'espana-bolivar-arriba', 'espana-pizarro-arriba',
    'espana-independencia-arriba', 'espana-san-martin-arriba', 'espana-bolognesi-derecha',
    'espana-d-de-almagro-derecha', 'espana-orbegoso-derecha', 'espana-gamarra-derecha',
    'espana-junin-derecha', 'espana-colon-derecha', 'espana-estete-derecha',
    'espana-san-martin-abajo', 'espana-independencia-abajo', 'espana-pizarro-abajo',
    'espana-bolivar-abajo', 'espana-ayacucho-abajo', 'espana-estete-izquierda',
    'espana-grau-abajo', 'espana-colon-izquierda', 'espana-junin-izquierda',
    'espana-gamarra-izquierda', 'espana-orbegoso-izquierda', 'espana-d-de-almagro-izquierda',
    'espana-bolognesi-izquierda', 'espana-grau-arriba', 'espana-ayacucho-arriba',
    'espana-a-ugarte-izquierda',
  ], 'twoway', 'confirmado-camila'),
]
