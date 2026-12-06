import type { Rng } from './types.ts'

// Azar con semilla. Con la misma semilla salen las mismas preguntas: así una
// ronda se puede repetir, las pruebas son estables y el archivo de muestra no cambia
// cada vez que se genera.

/** Generador "mulberry32": pequeño, rápido y suficiente para sortear preguntas. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return {
    next() {
      a = (a + 0x6d2b79f5) >>> 0
      let t = a
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    },
  }
}

/** Entero entre 0 y n − 1. */
export const randInt = (rng: Rng, n: number) => Math.floor(rng.next() * n)

/** Un elemento al azar. */
export function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[randInt(rng, items.length)]
}

/** Copia mezclada (algoritmo de Fisher–Yates). */
export function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Mezcla un orden asegurando que NO quede igual al correcto (si hay más de un elemento). */
export function shuffleNotSorted<T>(rng: Rng, items: readonly T[]): T[] {
  for (let k = 0; k < 20; k++) {
    const out = shuffle(rng, items)
    if (items.length < 2 || out.some((x, i) => x !== items[i])) return out
  }
  return [...items].reverse()
}

/** Algunos elementos al azar, sin repetir. */
export function sample<T>(rng: Rng, items: readonly T[], n: number): T[] {
  return shuffle(rng, items).slice(0, n)
}
