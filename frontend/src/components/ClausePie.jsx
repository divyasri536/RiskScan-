import React, { useMemo } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { riskColor } from "@/lib/api";

const TOOLTIP_STYLE = { background: "#111827", border: "1px solid #1e293b", borderRadius: 8, color: "#f8fafc" };
const LEGEND_STYLE = { fontSize: 11, color: "#94a3b8" };

export default function ClausePie({ clauses = [] }) {
  const data = useMemo(
    () => clauses.map((c) => ({ name: c.name, value: Math.max(5, c.score || 5) })),
    [clauses],
  );
  return (
    <div className="w-full h-72" data-testid="clause-pie-chart">
      <ResponsiveContainer>
        <PieChart>
          <Pie
            data={data}
            innerRadius={55}
            outerRadius={95}
            paddingAngle={2}
            dataKey="value"
            stroke="#0b0f19"
            strokeWidth={2}
          >
            {data.map((d) => (
              <Cell key={d.name} fill={riskColor(d.value)} />
            ))}
          </Pie>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Legend wrapperStyle={LEGEND_STYLE} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
