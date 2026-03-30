import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useDiagnosticsStore } from '../../core/store/diagnosticsStore';

interface TrendChartProps {
  vesselId: string;
  metricId: string;
  color: string;
  unit?: string;
}

export function TrendChart({ vesselId, metricId, color, unit = '' }: TrendChartProps) {
  const history = useDiagnosticsStore(
    (s) => s.vesselDiagnostics[vesselId]?.history[metricId],
  );

  if (!history || history.length === 0) return null;

  return (
    <ResponsiveContainer width="100%" height={60}>
      <LineChart data={history}>
        <XAxis dataKey="time" hide />
        <YAxis hide />
        <Tooltip
          content={({ active, payload }) => {
            if (!active || !payload?.[0]) return null;
            const val = payload[0].value as number;
            return (
              <div className="bg-[var(--bg-panel)] border border-[var(--border)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)]">
                {Math.round(val)} {unit}
              </div>
            );
          }}
        />
        <Line
          type="monotone"
          dataKey="value"
          stroke={color}
          strokeWidth={1.5}
          dot={false}
          activeDot={{ r: 3, fill: color, stroke: 'var(--bg-primary)', strokeWidth: 1 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
