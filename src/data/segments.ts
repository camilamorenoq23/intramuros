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
  // A. Ugarte (←): de San Martín hacia Ayacucho
  ...chain('a-ugarte', [
    'a-ugarte-san-martin', 'a-ugarte-independencia', 'a-ugarte-pizarro',
    'a-ugarte-bolivar', 'a-ugarte-ayacucho',
  ], 'oneway'),

  // Bolognesi (→): de Grau hacia la Av. España (lado derecho)
  ...chain('bolognesi', [
    'bolognesi-grau', 'bolognesi-ayacucho', 'bolognesi-bolivar', 'bolognesi-pizarro',
    'bolognesi-independencia', 'bolognesi-san-martin', 'bolognesi-zepita',
    'espana-bolognesi-derecha',
  ], 'oneway'),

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

  // Gamarra (←): de Zepita (donde termina) hacia la Av. España (izquierda)
  ...chain('gamarra', [
    'gamarra-zepita', 'gamarra-san-martin', 'gamarra-independencia', 'gamarra-pizarro',
    'gamarra-bolivar', 'gamarra-ayacucho', 'gamarra-grau', 'espana-gamarra-izquierda',
  ], 'oneway'),

  // Junín (→): de Grau hacia la Av. España (derecha)
  ...chain('junin', [
    'junin-grau', 'junin-ayacucho', 'junin-bolivar', 'junin-pizarro',
    'junin-independencia', 'junin-san-martin', 'junin-zepita', 'espana-junin-derecha',
  ], 'oneway'),

  // Colón (←): de la Av. España (derecha) hacia la Av. España (izquierda)
  ...chain('colon', [
    'espana-colon-derecha', 'colon-san-martin', 'colon-independencia', 'colon-pizarro',
    'colon-bolivar', 'colon-ayacucho', 'espana-colon-izquierda',
  ], 'oneway'),

  // Estete (→): de la Av. España (izquierda) hacia San Martín
  ...chain('estete', [
    'espana-estete-izquierda', 'estete-ayacucho', 'estete-bolivar', 'estete-pizarro',
    'estete-independencia', 'estete-san-martin',
  ], 'oneway'),

  // ── Verticales ────────────────────────────────────────────────
  // Grau (↑): de Junín hacia Bolognesi
  ...chain('grau', [
    'junin-grau', 'gamarra-grau', 'orbegoso-grau', 'd-de-almagro-grau', 'bolognesi-grau',
  ], 'oneway'),

  // Ayacucho (↓): de A. Ugarte hacia la Av. España (abajo)
  ...chain('ayacucho', [
    'a-ugarte-ayacucho', 'bolognesi-ayacucho', 'd-de-almagro-ayacucho', 'orbegoso-ayacucho',
    'gamarra-ayacucho', 'junin-ayacucho', 'colon-ayacucho', 'estete-ayacucho',
    'espana-ayacucho-abajo',
  ], 'oneway'),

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

  // Zepita (↑): de Junín hacia Bolognesi
  ...chain('zepita', [
    'junin-zepita', 'gamarra-zepita', 'orbegoso-zepita', 'd-de-almagro-zepita',
    'bolognesi-zepita',
  ], 'oneway'),

  // ── Av. España (doble sentido, confirmado por Camila) ─────────
  // Recorrida en sentido horario en la imagen, empezando arriba-izquierda.
  ...chain('av-espana', [
    'a-ugarte-ayacucho', 'espana-bolivar-arriba', 'espana-pizarro-arriba',
    'espana-independencia-arriba', 'espana-san-martin-arriba', 'espana-bolognesi-derecha',
    'espana-d-de-almagro-derecha', 'espana-orbegoso-derecha', 'espana-junin-derecha',
    'espana-colon-derecha', 'espana-san-martin-abajo', 'espana-independencia-abajo',
    'espana-pizarro-abajo', 'espana-bolivar-abajo', 'espana-ayacucho-abajo',
    'espana-estete-izquierda', 'espana-colon-izquierda', 'junin-grau',
    'espana-gamarra-izquierda', 'espana-orbegoso-izquierda', 'espana-d-de-almagro-izquierda',
    'bolognesi-grau', 'a-ugarte-ayacucho',
  ], 'twoway', 'confirmado-camila'),
]
