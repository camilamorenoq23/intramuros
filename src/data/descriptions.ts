// Descripciones de las fichas (Fase 5, Paso B): 2 o 3 frases con palabras propias, en "tú" y sin
// opiniones: qué es y por qué importa (un dato distintivo) y cómo reconocerlo desde la calle.
// REGLA: todo año, estilo o fecha necesita DOS fuentes que coincidan (si no, no va). Los rasgos
// para reconocerlo se comprueban en la foto elegida o en una fuente. Borrador con todas las fuentes
// en referencia/descripciones-borrador.md; Camila las revisa en #revisar-fichas (npm run dev).

export interface DescriptionSource {
  label: string
  url: string
}

export interface PlaceDescription {
  /** Qué es y por qué importa (1 o 2 frases). */
  about: string
  /** Cómo reconocerlo desde la calle (1 frase). */
  recognize?: string
  /** Cada dato con sus fuentes (años, estilos y fechas: al menos dos que coincidan). */
  facts: { claim: string; sources: DescriptionSource[] }[]
}

export const descriptions: Record<string, PlaceDescription> = {}
