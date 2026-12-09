import { TopBar } from '../components/identity/IdentityParts.tsx'
import { GUARDIAN_NAME, GUARDIAN_POSES, Guardian } from '../components/tour/Guardian.tsx'

// Galería interna de Balú (Fase 6, Paso B): sus 3 poses, para revisarlas y para las capturas.
// SOLO en desarrollo (npm run dev), sin botón ni enlace: #revisar-balu. La versión publicada no la incluye.

export default function GuardianGalleryScreen() {
  return (
    <main className="min-h-dvh bg-ground">
      <TopBar title={GUARDIAN_NAME} />
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-5">
        <p className="text-muted">{GUARDIAN_NAME}, el guardián de la muralla: un torreón de adobe con almenas, como los restos de la muralla.</p>
        <div className="grid grid-cols-3 gap-2">
          {GUARDIAN_POSES.map((p) => (
            <figure key={p.id} className="flex flex-col items-center rounded-card border border-line bg-surface py-3">
              <Guardian pose={p.id} size={110} />
              <figcaption className="mt-1 font-semibold text-ink-soft">{p.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </main>
  )
}
