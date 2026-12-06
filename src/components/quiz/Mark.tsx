// Íconos de "bien" (✓) y "mal" (✗) dibujados como SVG: así se ven igual en todos los
// celulares (los caracteres ✔ y ✘ algunos sistemas los muestran como emoji de colores).

export function Mark({ ok, className = 'h-4 w-4' }: { ok: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`inline-block shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ok ? <path d="m5 12.5 4.5 4.5L19 7.5" /> : <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />}
    </svg>
  )
}
