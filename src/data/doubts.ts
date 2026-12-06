import type { Doubt } from './types.ts'

// Dudas sobre los datos, en un formato que el código entiende (la pantalla
// Verificar las usa para resaltar el mapa). La versión para leer está en
// DUDAS.md; una prueba revisa que ambas listas tengan los mismos ids.
//   kind 'duda' + pending → rojo  ·  kind 'osm' + pending → amarillo
export const doubts: Doubt[] = [
  {
    id: 'D1',
    kind: 'duda',
    status: 'resolved',
    title: 'Sentido de la Av. España',
    detail: 'Doble sentido en todo el anillo.',
    source: 'confirmado-camila',
    streetIds: ['av-espana'],
  },
  {
    id: 'D2',
    kind: 'duda',
    status: 'resolved',
    title: 'Pizarro entre la Av. España y Orbegoso',
    detail:
      'Vehicular, sentido ↓ hacia la Plaza de Armas; en Orbegoso los autos giran por Orbegoso (→). De Orbegoso a Estete es peatonal, y luego la Plazuela El Recreo. La ▲ junto a Av. Larco no es de Pizarro.',
    source: 'confirmado-camila',
    streetIds: ['pizarro'],
  },
  {
    id: 'D3',
    kind: 'duda',
    status: 'resolved',
    title: 'Cruces sobre el Pizarro peatonal',
    detail:
      'Gamarra, Junín, Colón y Estete sí cruzan Pizarro en auto; por el Pizarro peatonal no se avanza en auto a lo largo.',
    source: 'confirmado-camila',
    intersectionIds: ['gamarra-pizarro', 'junin-pizarro', 'colon-pizarro', 'estete-pizarro'],
  },
  {
    id: 'D4',
    kind: 'duda',
    status: 'resolved',
    title: 'Atahualpa',
    detail: 'Fuera del óvalo. Adentro, ese tramo es Gamarra hasta la Av. España.',
    source: 'mapa',
    streetIds: ['gamarra'],
  },
  {
    id: 'D5',
    kind: 'duda',
    status: 'resolved',
    title: 'Gamarra al este de Zepita',
    detail: 'Gamarra termina en Zepita. El ícono verde sin nombre no se incluye.',
    source: 'mapa',
    intersectionIds: ['gamarra-zepita'],
  },
  {
    id: 'D6',
    kind: 'duda',
    status: 'resolved',
    title: 'Serpost e Hidrandina (ícono vs. texto)',
    detail:
      'Manda la posición del ícono. Serpost: esquina Independencia × Bolognesi, manzana A. Ugarte/Bolognesi · Pizarro/Independencia. Hidrandina: manzana Colón/Av. España · San Martín/Av. España.',
    source: 'confirmado-camila',
    landmarkIds: ['serpost', 'hidrandina'],
  },
  {
    id: 'D7',
    kind: 'duda',
    status: 'resolved',
    title: 'Dónde nace la Av. Tupac Amaru',
    detail: 'Punto de entrada abajo, junto a Av. Perú (esquina de Bolívar con la Av. España).',
    source: 'mapa',
    intersectionIds: ['espana-bolivar-abajo'],
  },
  {
    id: 'D8',
    kind: 'duda',
    status: 'resolved',
    title: 'Otras entradas',
    detail: 'Se agrega Jr. Unión (jirón, continuación de Ayacucho). No se incluyen Av. 28 de Julio ni Av. 9 de Octubre.',
    source: 'mapa',
    intersectionIds: ['espana-ayacucho-abajo'],
  },

  // ── Diferencias con OpenStreetMap (pendientes de Camila) ──────
  // Detalle completo en referencia/osm/REPORTE.md (privado).
  {
    id: 'O1',
    kind: 'osm',
    status: 'pending',
    title: 'Esquina A. Ugarte · Ayacucho · Av. España',
    detail:
      'Nuestros datos: A. Ugarte, Ayacucho y la Av. España se juntan en una sola esquina. OSM: son cruces separados; A. Ugarte llega a la Av. España sin tocar Ayacucho, y Ayacucho empieza en la Av. España.',
    intersectionIds: ['a-ugarte-ayacucho'],
  },
  {
    id: 'O2',
    kind: 'osm',
    status: 'pending',
    title: 'Grau llega hasta Colón',
    detail:
      'Nuestros datos: Grau termina en Junín, en una esquina con la Av. España. OSM: Junín cruza Grau y después llega a la Av. España, y Grau sigue una cuadra más, hasta Colón.',
    streetIds: ['grau'],
    intersectionIds: ['junin-grau', 'espana-colon-izquierda'],
  },
  {
    id: 'O3',
    kind: 'osm',
    status: 'pending',
    title: 'Zepita llega hasta Colón',
    detail: 'Nuestros datos: Zepita termina en Junín. OSM: Zepita sigue una cuadra más, hasta Colón (junto a la Av. España).',
    streetIds: ['zepita'],
    intersectionIds: ['junin-zepita', 'espana-colon-derecha'],
  },
  {
    id: 'O4',
    kind: 'osm',
    status: 'pending',
    title: 'Gamarra después de Zepita',
    detail:
      'Nuestros datos (decisión D5): Gamarra termina en Zepita. OSM: Gamarra sigue después de Zepita hasta la Av. España.',
    intersectionIds: ['gamarra-zepita'],
  },
  {
    id: 'O5',
    kind: 'osm',
    status: 'pending',
    title: 'Estete después de San Martín',
    detail: 'Nuestros datos: Estete termina en San Martín. OSM: Estete sigue después de San Martín hasta la Av. España.',
    intersectionIds: ['estete-san-martin'],
  },
  {
    id: 'O6',
    kind: 'osm',
    status: 'pending',
    title: 'Última cuadra de Junín (Zepita → Av. España)',
    detail:
      'Nuestros datos: un solo sentido (→). OSM: en esa cuadra hay dos ramales, uno que sale a la Av. España y otro que entra desde ella, así que se puede recorrer en ambos sentidos.',
    segmentIds: ['junin-7'],
  },
  {
    id: 'O7',
    kind: 'osm',
    status: 'pending',
    title: 'Pizarro entre Estete y la Av. España',
    detail:
      'Nuestros datos: tramo peatonal de Pizarro (Plazuela El Recreo). OSM: ahí hay caminos peatonales, pero no forman un tramo continuo con el nombre de Pizarro.',
    segmentIds: ['pizarro-9'],
  },
  {
    id: 'O8',
    kind: 'osm',
    status: 'pending',
    title: 'Dónde nace la Av. Túpac Amaru',
    detail:
      'Nuestros datos (decisión D7): nace en la Av. España, junto a Av. Perú. OSM: no llega a la Av. España (queda a unos 260 m); nace en la Av. Miraflores.',
    intersectionIds: ['espana-bolivar-abajo'],
  },
  {
    id: 'O9',
    kind: 'osm',
    status: 'pending',
    title: 'Vías dentro del óvalo que solo están en OSM',
    detail:
      'OSM tiene vías con nombre que no aparecen en la imagen: Pasaje Armas, Pasaje Modesto Blanco, Pasaje San Agustín, Pasaje Santa Rosa, Plazuela Orbegoso y Quinta Grau. ¿Se agregan o se ignoran?',
  },
]
