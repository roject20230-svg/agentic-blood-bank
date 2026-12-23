/**
 * Available units per blood group (Recharts, loaded lazily with this file).
 * Bars are coloured by status token (critical / low / ok) and labelled with
 * the number, so colour is never the only signal. Always LTR (axis order).
 */
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StockRow } from "../types";

const TOKEN = { critical: "--color-danger", low: "--color-warning", ok: "--color-success" } as const;

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export default function StockChart({ rows, label }: { rows: readonly StockRow[]; label: string }) {
  const grid = token("--color-border");
  const ink = token("--color-muted");
  return (
    <div dir="ltr" role="img" aria-label={label} className="h-64 w-full">
      {/* Described by the aria-label above; the numbers are also printed on the bars. */}
      <div aria-hidden="true" className="h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer={false} data={[...rows]} margin={{ top: 20, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke={grid} />
          <XAxis dataKey="blood_group" interval={0} tick={{ fill: ink, fontSize: 12, fontWeight: 700 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: ink, fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: token("--color-blush") }} />
          <Bar dataKey="available" radius={[6, 6, 0, 0]} isAnimationActive={!window.matchMedia("(prefers-reduced-motion: reduce)").matches}>
            {rows.map((row) => (
              <Cell key={row.blood_group} fill={token(TOKEN[row.status])} />
            ))}
            <LabelList dataKey="available" position="top" fill={token("--color-ink")} fontSize={12} fontWeight={700} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}
