import type { PlaceCard, PlacePhoto } from '../data/types.ts'

// Foto y descripción de la ficha de un lugar (Fase 5).
// Fase 5, Paso A: TODAVÍA NO SE PUBLICA NINGUNA FOTO. Los datos (src/data) no traen fotos aún.
// Solo en la computadora de desarrollo (npm run dev) se cargan unas fotos candidatas de
// ejemplo desde referencia/fotos/maqueta.json (carpeta privada, que no se sube a GitHub), para
// ver la maqueta. En la web publicada ese archivo no existe y la ficha muestra "Foto pendiente".

interface Demo {
  photos?: Record<string, PlacePhoto>
  descriptions?: Record<string, string>
}

const files: Record<string, Demo> = import.meta.env.DEV
  ? import.meta.glob<Demo>('../../referencia/fotos/maqueta.json', { eager: true, import: 'default' })
  : {}
const demo: Demo = Object.values(files)[0] ?? {}

/** La foto del lugar (de sus datos; en desarrollo, también la de la maqueta). */
export const placePhoto = (id: string, card?: PlaceCard): PlacePhoto | undefined => card?.photo ?? demo.photos?.[id]

/** La descripción corta del lugar (de sus datos; en desarrollo, también la de la maqueta). */
export const placeDescription = (id: string, card?: PlaceCard): string | undefined => card?.description ?? demo.descriptions?.[id]
