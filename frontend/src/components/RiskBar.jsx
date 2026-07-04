import React from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { riskColor } from "@/lib/api";

export default function RiskBar({ categories = [] }) {
  const data = categories.map((c) => ({ name: c.name.replace(" Risk", ""), score: c.score }));
  return (
    <div className="w-full h-64" data-testid="risk-bar-chart">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 20 }}>
          <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={{ stroke: "#1e293b" }} />
          <YAxis stroke="#94a3b8" fontSize={11} domain={[0, 100]} tickLine={false} axisLine={{ stroke: "#1e293b" }} />
          <Tooltip
            cursor={{ fill: "rgba(148,163,184,0.08)" }}
            contentStyle={{ background: "#111827", border: "1px solid #1e293b", borderRadius: 8, color: "#f8fafc" }}
          />
          <Bar dataKey="score" radius={[6, 6, 0, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={riskColor(d.score)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
