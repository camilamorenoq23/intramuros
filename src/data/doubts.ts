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
]
