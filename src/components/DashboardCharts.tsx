"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ENTITIES } from "@/lib/constants";
import { formatMyr } from "@/lib/format";
import type { EntityPerformance } from "@/lib/types";

export function EntityRevenueChart({ rows }: { rows: EntityPerformance[] }) {
  const data = rows.map((row) => ({
    name: row.shortName,
    closed: Math.round(row.closedWonYtdMyr / 1_000_000 * 100) / 100,
    target: Math.round(row.targetMyr / 1_000_000 * 100) / 100,
    color: ENTITIES[row.entityId].color,
  }));

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} barGap={6}>
          <CartesianGrid stroke="#eadfcd" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#5d6b7a", fontSize: 12 }} />
          <YAxis tick={{ fill: "#5d6b7a", fontSize: 12 }} unit="M" />
          <Tooltip
            formatter={(value) => formatMyr(Number(value) * 1_000_000)}
            contentStyle={{ borderRadius: 12, borderColor: "#e2d8c6" }}
          />
          <Bar dataKey="target" fill="#e6dcc8" radius={[8, 8, 0, 0]} name="Target RM M" />
          <Bar dataKey="closed" radius={[8, 8, 0, 0]} name="Closed-won RM M">
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PipelineStageChart({
  rows,
}: {
  rows: { stage: string; count: number; valueMyr: number }[];
}) {
  const data = rows.map((row) => ({
    name: row.stage.replace("SEDA / TNB / NEM Approval", "SEDA / TNB").replace("Quotation / RFQ", "RFQ"),
    value: Math.round(row.valueMyr / 1000),
    count: row.count,
  }));
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data}>
          <CartesianGrid stroke="#eadfcd" vertical={false} />
          <XAxis dataKey="name" tick={{ fill: "#5d6b7a", fontSize: 11 }} interval={0} angle={-18} height={60} textAnchor="end" />
          <YAxis tick={{ fill: "#5d6b7a", fontSize: 12 }} />
          <Tooltip
            formatter={(value, _name, item) => [
              `${formatMyr(Number(value) * 1000)} · ${item.payload.count} deals`,
              "Pipeline",
            ]}
            contentStyle={{ borderRadius: 12, borderColor: "#e2d8c6" }}
          />
          <Bar dataKey="value" fill="#0c2340" radius={[8, 8, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
