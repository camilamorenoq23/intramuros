// Brújula pequeña: la aguja roja apunta al norte.
// northAngleDeg = hacia dónde está el norte, en grados horarios desde "arriba"
// (0 = norte arriba; 135 = abajo a la derecha, como en la imagen).

interface CompassProps {
  northAngleDeg: number
  className?: string
}

function Compass({ northAngleDeg, className = '' }: CompassProps) {
  return (
    <svg
      viewBox="-30 -30 60 60"
      className={`h-12 w-12 drop-shadow ${className}`}
      role="img"
      aria-label={`Brújula: el norte está a ${northAngleDeg}° desde arriba`}
    >
      <circle r={28} fill="#ffffff" fillOpacity={0.9} stroke="#a8a29e" strokeWidth={1.5} />
      <g transform={`rotate(${northAngleDeg})`}>
        <path d="M 0 -14 L 5 0 L -5 0 Z" fill="#dc2626" />
        <path d="M 0 14 L 5 0 L -5 0 Z" fill="#a8a29e" />
        {/* La "N" gira con la aguja, pero se mantiene derecha para leerse */}
        <g transform="translate(0 -21)">
          <text
            transform={`rotate(${-northAngleDeg}) translate(0 -1)`}
            textAnchor="middle" dominantBaseline="central"
            fontSize={11} fontWeight={800} fill="#991b1b"
          >
            N
          </text>
        </g>
      </g>
    </svg>
  )
}

export default Compass
