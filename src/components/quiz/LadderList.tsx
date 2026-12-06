import {
  closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Option } from '../../logic/questions/types.ts'
import { Mark } from './Mark.tsx'

// Lista para ordenar arrastrando (preguntas de Escalera).
// Usa dnd-kit: se arrastra desde la manija ⠿ con el dedo o el mouse, y con el
// teclado (Tab hasta la manija, Espacio para tomarla, flechas para moverla,
// Espacio para soltarla). Ya respondida, cada fila dice si quedó en su lugar.

interface LadderListProps {
  items: Option[]
  /** Orden actual (ids). */
  order: string[]
  onChange: (order: string[]) => void
  /** Rótulos de los extremos de la lista: "La de más arriba" / "La de más abajo", etc. */
  ends: [string, string]
  /** Si viene, la pregunta ya se respondió: el orden correcto. */
  answer?: string[]
}

function LadderList({ items, order, onChange, ends, answer }: LadderListProps) {
  const sensors = useSensors(
    // El arrastre empieza al mover 4 px: un toque simple no mueve nada.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const label = new Map(items.map((i) => [i.id, i.label]))

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    onChange(arrayMove(order, order.indexOf(String(active.id)), order.indexOf(String(over.id))))
  }

  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-stone-500">▲ Primera: {ends[0].toLowerCase()}</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2">
            {order.map((id, i) => (
              <Row
                key={id} id={id} index={i} label={label.get(id) ?? id} locked={!!answer}
                right={answer ? answer[i] === id : undefined}
                correctIndex={answer ? answer.indexOf(id) : undefined}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <p className="mt-1 text-xs font-semibold text-stone-500">▼ Última: {ends[1].toLowerCase()}</p>
    </div>
  )
}

interface RowProps {
  id: string
  index: number
  label: string
  locked: boolean
  right?: boolean
  correctIndex?: number
}

function Row({ id, index, label, locked, right, correctIndex }: RowProps) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: locked })
  const tone =
    right === undefined
      ? 'border-stone-300 bg-white'
      : right
        ? 'border-emerald-600 bg-emerald-50'
        : 'border-rose-500 bg-rose-50'
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex min-h-[48px] items-center gap-2 rounded-xl border-2 px-2 ${tone} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
    >
      <span className="w-6 text-center text-sm font-bold text-stone-400">{index + 1}</span>
      <span className="flex-1 font-semibold text-stone-800">{label}</span>
      {right === undefined ? (
        <button
          type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
          aria-label={`Mover ${label}`} title="Arrastra para mover"
          className="flex h-11 w-11 cursor-grab touch-none items-center justify-center rounded-lg text-xl text-stone-500 hover:bg-stone-100 active:cursor-grabbing"
        >
          ⠿
        </button>
      ) : right ? (
        <span className="px-3 text-emerald-700" role="img" aria-label="En su lugar"><Mark ok className="h-5 w-5" /></span>
      ) : (
        <span className="flex items-center gap-1 px-2 text-sm font-semibold text-rose-700"><Mark ok={false} /> va {correctIndex! + 1}.º</span>
      )}
    </li>
  )
}

export default LadderList
