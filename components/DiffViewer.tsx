function lineStyle(line: string): string {
  if (line.startsWith("+") && !line.startsWith("+++")) return "bg-good/10 text-good";
  if (line.startsWith("-") && !line.startsWith("---")) return "bg-critical/10 text-critical";
  if (line.startsWith("@@")) return "text-scan";
  if (line.startsWith("---") || line.startsWith("+++")) return "text-mute";
  return "text-ink/80";
}

export default function DiffViewer({ diff, file }: { diff: string; file?: string }) {
  const lines = diff.split("\n");
  return (
    <div className="overflow-hidden rounded-lg border border-line">
      {file && (
        <div className="border-b border-line bg-panel-2 px-3 py-1.5 font-mono text-xs text-mute">
          {file}
        </div>
      )}
      <pre className="overflow-x-auto bg-panel p-3 font-mono text-xs leading-relaxed">
        {lines.map((line, i) => (
          <div key={i} className={`whitespace-pre px-2 ${lineStyle(line)}`}>
            {line || "\u00A0"}
          </div>
        ))}
      </pre>
    </div>
  );
}
