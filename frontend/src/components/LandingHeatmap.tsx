interface LandingHeatmapProps {
  grid: number[][]
  landings: { x: number; y: number }[]
  color: string
  title: string
}

/**
 * Receiver's half of the court split into nine regions, same bins as
 * dashboard.calculations.plot_heatmap. Drawn from the hitter's point of view:
 * net at the top, receiver's baseline at the bottom. The receiver faces the
 * hitter, so the receiver's left (x = 0) is on the right of this view.
 */
export function LandingHeatmap({ grid, landings, color, title }: LandingHeatmapProps) {
  const max = Math.max(1, ...grid.flat())
  // Hitter's view: flip x so the receiver's left appears on the right.
  const toView = (x: number) => 1 - x

  return (
    <figure className="mx-auto flex w-full max-w-[200px] flex-col gap-1.5">
      <figcaption className="text-xs text-muted">{title}</figcaption>
      <div className="relative">
        <p className="mb-1 text-center text-[10px] font-medium tracking-widest text-faint uppercase">Net</p>
        <svg viewBox="0 0 3 3" className="aspect-square w-full overflow-hidden rounded-lg bg-neutral-100 ring-1 ring-inset ring-border">
          {grid.map((row, depth) =>
            row.map((value, width) => (
              <g key={`${depth}-${width}`}>
                <rect
                  x={2 - width}
                  y={depth}
                  width={1}
                  height={1}
                  fill={color}
                  opacity={value > 0 ? 0.18 + 0.72 * (value / max) : 0}
                />
                <text
                  x={2 - width + 0.5}
                  y={depth + 0.56}
                  textAnchor="middle"
                  fontSize={0.26}
                  fontWeight={600}
                  fill={value / max > 0.55 ? '#fff' : '#0a0a0a'}
                  opacity={value > 0 ? 1 : 0.35}
                >
                  {value.toFixed(0)}%
                </text>
              </g>
            )),
          )}
          {landings.map((l, i) => (
            <circle
              key={i}
              cx={toView(l.x) * 3}
              cy={l.y * 3}
              r={0.06}
              fill="#0f172a"
              opacity={0.55}
            />
          ))}
          <g stroke="#fff" strokeWidth={0.025}>
            <line x1={1} y1={0} x2={1} y2={3} />
            <line x1={2} y1={0} x2={2} y2={3} />
            <line x1={0} y1={1} x2={3} y2={1} />
            <line x1={0} y1={2} x2={3} y2={2} />
          </g>

        </svg>
        <p className="mt-1 text-center text-[10px] font-medium tracking-widest text-faint uppercase">
          Baseline
        </p>
      </div>
    </figure>
  )
}
