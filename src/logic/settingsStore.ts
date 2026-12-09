import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DEFAULT_PERSPECTIVE, parsePerspective, type PerspectiveId } from './perspective.ts'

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
  /** Calles de afuera del óvalo. */
  context: boolean
  /** Puntos de referencia (Fase 4, Paso 3): estadio, centros comerciales, restos de la muralla... */
  references: boolean
  /** Tránsito animado. */
  traffic: boolean
}

export const DEFAULT_LAYERS: MapLayers = {
  names: true, arrows: true, places: true, buildings: true, context: true, references: true, traffic: false,
}

interface SettingsState {
  perspective: PerspectiveId
  /** Giro elegido a mano (solo cuenta si perspective = 'free'). */
  freeRotation: number
  layers: MapLayers
  /** Ya se cerró (o ya no hace falta) el consejo de elegir una avenida. */
  tipClosed: boolean
  /** En la compu, la tarjeta de Explorar quedó plegada en una pestaña. */
  panelCollapsed: boolean
  setPerspective: (perspective: PerspectiveId) => void
  setFreeRotation: (deg: number) => void
  setLayer: (layer: keyof MapLayers, on: boolean) => void
  closeTip: () => void
  setPanelCollapsed: (collapsed: boolean) => void
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      // Primera visita: "Norte arriba". Después, la última perspectiva elegida.
      perspective: DEFAULT_PERSPECTIVE,
      freeRotation: 0,
      layers: DEFAULT_LAYERS,
      tipClosed: false,
      panelCollapsed: false,
      setPerspective: (perspective) => set({ perspective }),
      setFreeRotation: (freeRotation) => set({ perspective: 'free', freeRotation }),
      setLayer: (layer, on) => set((s) => ({ layers: { ...s.layers, [layer]: on } })),
      closeTip: () => set({ tipClosed: true }),
      setPanelCollapsed: (panelCollapsed) => set({ panelCollapsed }),
    }),
    {
      name: 'intramuros-explorar',
      // Si en el futuro se agrega una capa nueva, se completa con su valor por defecto.
      merge: (saved, current) => {
        const s = (saved ?? {}) as Partial<SettingsState>
        // La antigua "Vista clásica" ("classic" o "image") ya no existe: pasa a "Norte arriba".
        const perspective = parsePerspective(s.perspective as string | undefined)
        return { ...current, ...s, ...(perspective && { perspective }), layers: { ...DEFAULT_LAYERS, ...s.layers } }
      },
    },
  ),
)
