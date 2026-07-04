import React from "react";
import { RadialBarChart, RadialBar, PolarAngleAxis, ResponsiveContainer } from "recharts";
import { riskColor, riskLevel } from "@/lib/api";

export default function RiskGauge({ score = 0 }) {
  const s = Math.max(0, Math.min(100, Number(score) || 0));
  const color = riskColor(s);
  const data = [{ name: "risk", value: s, fill: color }];
  return (
    <div className="relative w-full h-56" data-testid="risk-gauge">
      <ResponsiveContainer>
        <RadialBarChart
          innerRadius="75%"
          outerRadius="100%"
          data={data}
          startAngle={210}
          endAngle={-30}
          barSize={18}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar background={{ fill: "#1e293b" }} dataKey="value" cornerRadius={12} />
        </RadialBarChart>
      </ResponsiveContainer>
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="mono text-5xl font-semibold" style={{ color }} data-testid="risk-gauge-score">{s}%</div>
        <div className="text-xs uppercase tracking-[0.2em] text-slate-400 mt-1" data-testid="risk-gauge-level">{riskLevel(s)} Risk</div>
      </div>
    </div>
  );
}
