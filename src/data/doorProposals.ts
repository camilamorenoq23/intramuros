// PUERTAS PROPUESTAS (Fase 6, Paso B, punto 2): por qué calle se entra a los lugares del recorrido
// guiado que todavía no tienen la puerta confirmada (src/data/confirmedAddresses.ts) ni la calle en
// OSM (addr:street). Las usa SOLO el recorrido guiado, para llegar por la puerta y no por detrás;
// la ficha sigue mostrando solo lo confirmado o lo de OSM.
// Cómo se propuso cada una: nodos entrance=* de OSM (no hay ninguno en estos edificios), la
// dirección en fuentes publicadas, o el lado que da a una plaza (y lo que se ve en la foto).
// La lista para confirmar en la calle se genera con `node scripts/door-proposals.ts`
// → referencia/puertas-por-confirmar.md. Cuando Camila confirme una, pasa a confirmedAddresses.ts.
// `street` es el id de la calle de la app (src/data/streets.ts).

export interface DoorProposal {
  street: string
  /** Cómo se llegó a la propuesta. */
  how: 'fuentes' | 'plaza'
  /** El porqué, en palabras. */
  why: string
  /** Enlaces de las fuentes. */
  sources: string[]
  /** Lo que conviene mirar al confirmarla. */
  check?: string
}

// Cierre de la Fase 6: Camila confirmó las 10 propuestas del Paso B (Catedral, La Merced, Casa
// Urquiaga, Club Central, Teatro Municipal, Paraninfo, El Carmen, Santa Clara, Belén y Casa Ganoza
// Chopitea); pasaron a confirmedAddresses.ts. La lista queda vacía hasta que haga falta otra.
export const doorProposals: Record<string, DoorProposal> = {}
