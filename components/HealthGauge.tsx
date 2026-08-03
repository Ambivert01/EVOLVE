function bandColor(value: number): string {
  if (value >= 80) return "var(--color-good)";
  if (value >= 55) return "var(--color-warn)";
  return "var(--color-critical)";
}

export default function HealthGauge({
  label,
  value,
  size = 96,
  accent,
}: {
  label: string;
  value: number;
  size?: number;
  /** Force a color instead of severity-banding (used for the hero "overall" gauge). */
  accent?: string;
}) {
  const stroke = Math.max(6, Math.round(size * 0.09));
  const radius = size / 2 - stroke;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - value / 100);
  const color = accent ?? bandColor(value);

  return (
    <div className="flex flex-col items-center gap-2">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: "stroke-dashoffset 900ms ease-out" }}
        />
        <text
          x={size / 2}
          y={size / 2}
          fill="var(--color-ink)"
          fontFamily="var(--font-mono)"
          fontSize={size * 0.24}
          fontWeight={600}
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(90 ${size / 2} ${size / 2})`}
        >
          {Math.round(value)}
        </text>
      </svg>
      <span className="font-mono text-xs uppercase tracking-wide text-mute">{label}</span>
    </div>
  );
}
