"use client";

// The signature element (frontend-design guidance: spend the boldness
// in one place). A horizontal scan beam sweeps across a waveform of
// "code lines" — literalizing "Software MRI" instead of illustrating
// it with a generic gradient hero.

const BAR_COUNT = 48;

function seededHeight(i: number): number {
  // Deterministic pseudo-random so server and client render identically.
  const x = Math.sin(i * 12.9898) * 43758.5453;
  const frac = x - Math.floor(x);
  return 18 + Math.round(frac * 64);
}

export default function ScanSweep() {
  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="relative flex h-40 items-end gap-[3px] px-6 pb-6 pt-10 sm:h-48">
        {Array.from({ length: BAR_COUNT }).map((_, i) => (
          <div
            key={i}
            className="flex-1 rounded-t-sm bg-line"
            style={{ height: `${seededHeight(i)}%` }}
          />
        ))}
        <div
          aria-hidden
          className="animate-scan-sweep pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-scan/70 to-transparent mix-blend-screen"
        />
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2 font-mono text-xs text-mute">
        <span>SCANNING /src</span>
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse-ring rounded-full bg-scan" />
          LIVE
        </span>
      </div>
    </div>
  );
}
