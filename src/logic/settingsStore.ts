import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { IMAGE_ROTATION, type PerspectiveId } from './perspective.ts'

// Preferencias de "Explorar" que se guardan en el navegador (localStorage):
// la última perspectiva y las capas elegidas. Así, al volver, el mapa está como
// lo dejaste. Zustand es la librería de "estado" del proyecto: un lugar único
// donde se guardan datos que varias pantallas pueden leer y cambiar.

export interface MapLayers {
  /** Nombres de calles. */
  names: boolean
  /** Flechas de sentido. */
  arrows: boolean
  /** Íconos y nombres de lugares. */
  places: boolean
  /** Formas de los edificios. */
  buildings: boolean
  /** Calles y referencias de afuera del óvalo. */
  context: boolean
  /** Tránsito animado. */
  traffic: boolean
}

export const DEFAULT_LAYERS: MapLayers = {
  names: true, arrows: true, places: true, buildings: true, context: true, traffic: false,
}

interface SettingsState {
  perspective: PerspectiveId
  /** Giro elegido a mano (solo cuenta si perspective = 'free'). */
  freeRotation: number
  layers: MapLayers
  setPerspective: (perspective: PerspectiveId) => void
  setFreeRotation: (deg: number) => void
  setLayer: (layer: keyof MapLayers, on: boolean) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      perspective: 'image',
      freeRotation: IMAGE_ROTATION,
      layers: DEFAULT_LAYERS,
      setPerspective: (perspective) => set({ perspective }),
      setFreeRotation: (freeRotation) => set({ perspective: 'free', freeRotation }),
      setLayer: (layer, on) => set((s) => ({ layers: { ...s.layers, [layer]: on } })),
    }),
    {
      name: 'intramuros-explorar',
      // Si en el futuro se agrega una capa nueva, se completa con su valor por defecto.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<SettingsState>
        return { ...current, ...s, layers: { ...DEFAULT_LAYERS, ...s.layers } }
      },
    },
  ),
)
