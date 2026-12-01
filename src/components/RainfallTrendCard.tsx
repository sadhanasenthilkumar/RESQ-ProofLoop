import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { RainfallSeriesPoint } from '../shared/types.ts';

interface RainfallTrendCardProps {
  title: string;
  series: RainfallSeriesPoint[];
  forecastBarColor: string;
  heightClass?: string;
}

export function RainfallTrendCard({
  title,
  series,
  forecastBarColor,
  heightClass = 'h-64',
}: RainfallTrendCardProps) {
  return (
    <section className="bg-[#111C2D] border border-[#23354F] rounded-md p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display font-semibold text-sm text-[#E8EEF5]">{title}</h2>
        <div className="flex items-center gap-3 text-[11px] font-mono text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#475569]" aria-hidden="true" />
            Antecedent (7d)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs"
              style={{ backgroundColor: forecastBarColor }}
              aria-hidden="true"
            />
            Forecast (5d)
          </span>
        </div>
      </div>

      <div className={`${heightClass} w-full`}>
        {series.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-slate-400 border border-dashed border-[#23354F] rounded">
            Live Open-Meteo precipitation series unavailable.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={series} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#20324B" />
              <XAxis
                dataKey="date"
                tick={{ fontSize: 10, fill: '#94A3B8' }}
                tickFormatter={(v: string) => (v.length >= 10 ? v.slice(5) : v)}
              />
              <YAxis tick={{ fontSize: 10, fill: '#94A3B8' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#111C2D',
                  borderColor: '#23354F',
                  color: '#E8EEF5',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="rainfallMm" name="Rainfall (mm)" radius={[2, 2, 0, 0]}>
                {series.map((entry, idx) => (
                  <Cell
                    key={`rain-${entry.date}-${idx}`}
                    fill={entry.period === 'Antecedent' ? '#475569' : forecastBarColor}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
