export default function RoadmapTimeline({ steps }: { steps: string[] }) {
  return (
    <ol className="relative flex flex-col gap-6 border-l border-line pl-6">
      {steps.map((step, i) => (
        <li key={i} className="relative">
          <span className="absolute -left-[29px] flex h-5 w-5 items-center justify-center rounded-full bg-scan font-mono text-[10px] font-semibold text-void">
            {i + 1}
          </span>
          <p className="text-sm leading-relaxed text-ink/90">{step}</p>
        </li>
      ))}
    </ol>
  );
}
