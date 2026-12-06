import type { Doubt } from './types.ts'

// Dudas sobre los datos, en un formato que el código entiende (la pantalla
// Verificar las usa para resaltar el mapa). La versión para leer está en
// DUDAS.md; una prueba revisa que ambas listas tengan los mismos ids.
//   kind 'duda' + pending → rojo  ·  kind 'osm' + pending → amarillo
//
// Criterio (desde la decisión sobre OSM): la imagen es un esquema. En los bordes
// del óvalo manda OSM; en el centro manda la imagen, salvo confirmación de Camila.
export const doubts: Doubt[] = [
  {
    id: 'D1',
    kind: 'duda',
    status: 'resolved',
    title: 'Sentido de la Av. España',
    detail: 'Doble sentido en todo el anillo.',
    reason: 'Así es en la realidad (OSM también la tiene así: dos calzadas, una por sentido).',
    source: 'confirmado-camila',
  },
  {
    id: 'D2',
    kind: 'duda',
    status: 'resolved',
    title: 'Pizarro entre la Av. España y Orbegoso',
    detail:
      'Vehicular, sentido ↓ hacia la Plaza de Armas; en Orbegoso los autos giran por Orbegoso (→). De Orbegoso a Estete es peatonal, y luego la Plazuela El Recreo. La ▲ junto a Av. Larco no es de Pizarro.',
    reason: 'La realidad corrige al mapa.',
    source: 'confirmado-camila',
  },
  {
    id: 'D3',
    kind: 'duda',
    status: 'resolved',
    title: 'Cruces sobre el Pizarro peatonal',
    detail:
      'Gamarra, Junín, Colón y Estete sí cruzan Pizarro en auto; por el Pizarro peatonal no se avanza en auto a lo largo.',
    reason: 'Así es en la realidad; importa para el juego del Taxista.',
    source: 'confirmado-camila',
  },
  {
    id: 'D4',
    kind: 'duda',
    status: 'resolved',
    title: 'Atahualpa',
    detail: 'Fuera del óvalo. Adentro, ese tramo es Gamarra hasta la Av. España.',
    reason: 'El rótulo solo invade el óvalo; la calle interior es Gamarra.',
    source: 'mapa',
  },
  {
    id: 'D5',
    kind: 'duda',
    status: 'resolved',
    title: 'Gamarra al este de Zepita (reemplazada por O4)',
    detail: 'Decisión original: Gamarra termina en Zepita. Reemplazada por O4: Gamarra sigue hasta la Av. España.',
    reason: 'OSM y Google Maps muestran que Gamarra continúa.',
    source: 'confirmado-camila',
  },
  {
    id: 'D6',
    kind: 'duda',
    status: 'resolved',
    title: 'Serpost e Hidrandina (ícono vs. texto)',
    detail:
      'Manda la posición del ícono. Serpost: esquina Independencia × Bolognesi, manzana A. Ugarte/Bolognesi · Pizarro/Independencia. Hidrandina: manzana Colón/Av. España · San Martín/Av. España (ahora también limita con Estete, por O5).',
    reason: 'El ícono marca el lugar; el texto se desplaza para no tapar otras cosas.',
    source: 'confirmado-camila',
  },
  {
    id: 'D7',
    kind: 'duda',
    status: 'resolved',
    title: 'Dónde nace la Av. Túpac Amaru (reemplazada por O8)',
    detail: 'Decisión original: nace junto a Av. Perú. Reemplazada por O8: se quita de las entradas.',
    reason: 'Según OSM no toca la Av. España.',
    source: 'osm',
  },
  {
    id: 'D8',
    kind: 'duda',
    status: 'resolved',
    title: 'Otras entradas',
    detail: 'Se agrega Jr. Unión (jirón, continuación de Ayacucho). No se incluyen Av. 28 de Julio ni Av. 9 de Octubre.',
    reason: 'Solo entran las vías que nacen en el anillo.',
    source: 'mapa',
  },

  // ── Diferencias con OpenStreetMap (todas resueltas) ───────────
  {
    id: 'O1',
    kind: 'osm',
    status: 'resolved',
    title: 'Esquina A. Ugarte · Ayacucho · Av. España',
    detail: 'Se separa la esquina: A. Ugarte llega a la Av. España por su cuenta y Ayacucho empieza en la Av. España.',
    reason: 'Es un borde del óvalo, donde la imagen se aprieta: manda OSM.',
    source: 'osm',
  },
  {
    id: 'O2',
    kind: 'osm',
    status: 'resolved',
    title: 'Grau llega hasta Colón',
    detail:
      'Grau sigue hasta Colón y luego hasta la Av. España. Junín cruza Grau antes de llegar a la Av. España. Sentidos de las cuadras nuevas según OSM: Grau ↑, Junín →, Colón ←.',
    reason: 'Borde del óvalo: manda OSM.',
    source: 'osm',
  },
  {
    id: 'O3',
    kind: 'osm',
    status: 'resolved',
    title: 'Zepita llega hasta Colón',
    detail: 'Zepita sigue hasta Colón. Sentidos según OSM: Zepita ↑ y Colón ←.',
    reason: 'Borde del óvalo: manda OSM.',
    source: 'osm',
  },
  {
    id: 'O4',
    kind: 'osm',
    status: 'resolved',
    title: 'Gamarra después de Zepita',
    detail:
      'Gamarra sigue después de Zepita hasta la Av. España. Esa cuadra tiene dos calzadas separadas por un jardín, una por sentido: es de doble sentido. Reemplaza la decisión D5.',
    reason: 'OSM lo muestra y Camila lo confirmó con Google Maps.',
    source: 'confirmado-camila',
  },
  {
    id: 'O5',
    kind: 'osm',
    status: 'resolved',
    title: 'Estete después de San Martín',
    detail: 'Estete sigue después de San Martín hasta la Av. España. Sentido según OSM: →.',
    reason: 'Borde del óvalo: manda OSM.',
    source: 'osm',
  },
  {
    id: 'O6',
    kind: 'osm',
    status: 'resolved',
    title: 'Última cuadra de Junín (Zepita → Av. España)',
    detail: 'Es de doble sentido.',
    reason: 'OSM lo muestra (dos ramales) y Camila lo confirmó con Google Maps.',
    source: 'confirmado-camila',
  },
  {
    id: 'O7',
    kind: 'osm',
    status: 'resolved',
    title: 'Pizarro entre Estete y la Av. España',
    detail: 'Se ignora la diferencia: se mantiene nuestro modelo (Pizarro peatonal + Plazuela El Recreo).',
    reason: 'En OSM el tramo existe como caminos peatonales de la plazuela, sin el nombre de Pizarro; para memorizar el centro sirve más nuestro modelo.',
    source: 'mapa',
  },
  {
    id: 'O8',
    kind: 'osm',
    status: 'resolved',
    title: 'Av. Túpac Amaru',
    detail: 'Se quita de las entradas: quedan 8. Reemplaza la decisión D7.',
    reason: 'Según OSM no toca la Av. España: nace en la Av. Miraflores.',
    source: 'osm',
  },
  {
    id: 'O9',
    kind: 'osm',
    status: 'resolved',
    title: 'Vías dentro del óvalo que solo están en OSM',
    detail:
      'Se ignoran por ahora. Idea para un futuro "modo experto": Pasaje Armas, Pasaje Modesto Blanco, Pasaje San Agustín, Pasaje Santa Rosa, Plazuela Orbegoso y Quinta Grau.',
    reason: 'No aparecen en la imagen; son detalles para usuarios avanzados.',
    source: 'mapa',
  },
  {
    id: 'O10',
    kind: 'osm',
    status: 'resolved',
    title: 'Esquina Bolognesi / Grau / Av. España',
    detail:
      'Se acepta OSM: la esquina triple se separa. Bolognesi × Grau queda como cruce interior (bolognesi-grau); Bolognesi nace en la Av. España (espana-bolognesi-izquierda) y Grau termina en la Av. España (espana-grau-arriba). Las dos cuadras cortas nuevas usan el sentido de OSM: Bolognesi entra al centro y Grau sale.',
    reason: 'Es el borde del óvalo, donde el dibujo se aprieta y manda OSM. En OSM las dos calles se cruzan unos 12 m adentro del óvalo y cada una llega por su cuenta a la Av. España.',
    source: 'osm',
  },
]
