"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CategoryScores } from "@/lib/types";

export default function MetricsChart({
  before,
  after,
}: {
  before: CategoryScores;
  after: CategoryScores;
}) {
  const data = [
    { name: "Maintainability", Before: before.maintainability, After: after.maintainability },
    { name: "Security", Before: before.security, After: after.security },
    { name: "Performance", Before: before.performance, After: after.performance },
    { name: "Documentation", Before: before.documentation, After: after.documentation },
  ];

  return (
    <div className="h-64 w-full rounded-xl border border-line bg-panel p-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#242b38" />
          <XAxis dataKey="name" tick={{ fill: "#8a93a6", fontSize: 11 }} axisLine={{ stroke: "#242b38" }} tickLine={false} />
          <YAxis domain={[0, 100]} tick={{ fill: "#8a93a6", fontSize: 11 }} axisLine={{ stroke: "#242b38" }} tickLine={false} />
          <Tooltip
            contentStyle={{ background: "#191f2b", border: "1px solid #242b38", borderRadius: 8, fontSize: 12 }}
            labelStyle={{ color: "#eaf0f6" }}
          />
          <Legend wrapperStyle={{ fontSize: 12, color: "#8a93a6" }} />
          <Bar dataKey="Before" fill="#2a8a78" radius={[3, 3, 0, 0]} />
          <Bar dataKey="After" fill="#6ee7b7" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
