/**
 * Admin charts (Recharts, loaded lazily with this file). Always LTR (axis order);
 * values are also in the tables next to them, so colour is never the only signal.
 */
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

interface Series {
  key: string;
  label: string;
  color: "--color-brand" | "--color-gold" | "--color-border-strong";
}

export interface GroupedBarsProps {
  data: Record<string, string | number>[];
  xKey: string;
  series: Series[];
  label: string;
}

/** Two or three bars per category (months, or blood groups). */
export default function GroupedBars({ data, xKey, series, label }: GroupedBarsProps) {
  const ink = token("--color-muted");
  return (
    <div dir="ltr" role="img" aria-label={label} className="h-64 w-full">
      {/* The bars are described by the aria-label above and by the table beside them. */}
      <div aria-hidden="true" className="h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart accessibilityLayer={false} data={data} margin={{ top: 12, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke={token("--color-border")} />
          <XAxis dataKey={xKey} interval={data.length <= 8 && data.every((d) => String(d[xKey]).length <= 3) ? 0 : "preserveEnd"} tick={{ fill: ink, fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fill: ink, fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: token("--color-blush") }} />
          <Legend wrapperStyle={{ fontSize: 13 }} />
          {series.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} fill={token(s.color)} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
      </div>
    </div>
  );
}
