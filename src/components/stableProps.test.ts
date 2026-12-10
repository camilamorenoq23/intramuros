import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// Valores por defecto de las props que crean algo NUEVO en cada dibujo (`= []`, `= {}`, `= new Set()`).
// Con React, una lista nueva en cada dibujo cambia las dependencias de useMemo/useEffect: el componente
// recalcula todo y, si un efecto avisa hacia arriba, se vuelve a dibujar sin fin ("Maximum update depth
// exceeded"). Así pasó en el mapa del recorrido (TourMap, `reserved = []`). La regla: usar una
// constante fija fuera del componente (por ejemplo, `const NO_RESERVED: ScreenRect[] = []`).

/** Props desestructuradas de componentes con un valor por defecto que se crea en cada dibujo. */
export function unstableDefaults(source: string): string[] {
  const found: string[] = []
  // `function Nombre({ ... }: Props)` o `= ({ ... }: Props) =>`: lo que va entre `({` y `}:`.
  for (const m of source.matchAll(/\(\{([\s\S]{0,400}?)\}\s*:\s*\w+/g)) {
    for (const d of m[1].matchAll(/(\w+)\s*=\s*(\[\s*\]|\{\s*\}|new\s+\w+)/g)) found.push(`${d[1]} = ${d[2]}`)
  }
  return found
}

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f)
    return statSync(p).isDirectory() ? files(p) : /\.tsx$/.test(f) && !/\.test\./.test(f) ? [p] : []
  })

describe('props con valores por defecto estables', () => {
  it('el detector encuentra el caso que causó el bucle del recorrido', () => {
    expect(unstableDefaults('function TourMap({ model, tour, leg, run, reserved = [] }: TourMapProps) {')).toEqual(['reserved = []'])
    expect(unstableDefaults('const A = ({ a = {}, b = new Set() }: P) => null')).toEqual(['a = {}', 'b = new Set'])
    expect(unstableDefaults('function B({ reserved = NO_RESERVED, n = 3 }: P) {')).toEqual([])
  })

  it('ningún componente usa `= []`, `= {}` ni `= new …` como valor por defecto de una prop', () => {
    const problems = files(join(process.cwd(), 'src')).flatMap((f) => unstableDefaults(readFileSync(f, 'utf8')).map((d) => `${f}: ${d}`))
    expect(problems).toEqual([])
  })
})
