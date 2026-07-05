import React, { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { riskColor } from "@/lib/api";

const BAR_MARGIN = { top: 10, right: 20, left: -10, bottom: 20 };
const AXIS_LINE = { stroke: "#1e293b" };
const TOOLTIP_CURSOR = { fill: "rgba(148,163,184,0.08)" };
const TOOLTIP_STYLE = { background: "#111827", border: "1px solid #1e293b", borderRadius: 8, color: "#f8fafc" };
const BAR_RADIUS = [6, 6, 0, 0];
const Y_DOMAIN = [0, 100];

export default function RiskBar({ categories = [] }) {
  const data = useMemo(
    () => categories.map((c) => ({ name: c.name.replace(" Risk", ""), score: c.score })),
    [categories],
  );
  return (
    <div className="w-full h-64" data-testid="risk-bar-chart">
      <ResponsiveContainer>
        <BarChart data={data} margin={BAR_MARGIN}>
          <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={AXIS_LINE} />
          <YAxis stroke="#94a3b8" fontSize={11} domain={Y_DOMAIN} tickLine={false} axisLine={AXIS_LINE} />
          <Tooltip cursor={TOOLTIP_CURSOR} contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="score" radius={BAR_RADIUS}>
            {data.map((d) => (
              <Cell key={d.name} fill={riskColor(d.score)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
