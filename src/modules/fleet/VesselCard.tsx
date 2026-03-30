import { useFleetStore } from '../../core/store/fleetStore';
import { useDiagnosticsStore } from '../../core/store/diagnosticsStore';
import { useUIStore } from '../../core/store/uiStore';

const COMM_COLORS: Record<string, string> = {
  active: 'var(--comm-active)',
  degraded: 'var(--comm-degraded)',
  lost: 'var(--comm-lost)',
};

const STATUS_COLORS: Record<string, string> = {
  nominal: 'var(--comm-active)',
  warning: 'var(--warning)',
  critical: 'var(--critical)',
};

const KEY_METRICS = ['engine.rpm', 'engine.temp', 'fuel.level', 'battery.level'];
const METRIC_LABELS: Record<string, string> = {
  'engine.rpm': 'RPM',
  'engine.temp': 'TMP',
  'fuel.level': 'FUEL',
  'battery.level': 'BATT',
};

function getVesselDisplayName(id: string): string {
  if (id === 'mothership') return 'MOTHERSHIP';
  return id.toUpperCase();
}

function normalizeMetricValue(value: number, metricId: string): number {
  const ranges: Record<string, [number, number]> = {
    'engine.rpm': [0, 3600],
    'engine.temp': [40, 115],
    'fuel.level': [0, 100],
    'battery.level': [0, 100],
  };
  const [min, max] = ranges[metricId] ?? [0, 100];
  return Math.max(0, Math.min(1, (value - min) / (max - min)));
}

interface VesselCardProps {
  vesselId: string;
}

export function VesselCard({ vesselId }: VesselCardProps) {
  const vessel = useFleetStore((s) => s.vessels[vesselId]);
  const diagnostics = useDiagnosticsStore((s) => s.vesselDiagnostics[vesselId]);
  const selectVessel = useUIStore((s) => s.selectVessel);

  if (!vessel) return null;

  const isLost = vessel.commStatus === 'lost';

  return (
    <button
      onClick={() => selectVessel(vesselId)}
      className={`w-full text-left bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-3 hover:bg-[var(--bg-hover)] hover:border-[var(--border-bright)] transition-colors cursor-pointer ${isLost ? 'opacity-40' : ''}`}
    >
      <div className="flex items-center gap-3 mb-2">
        <span
          className="block w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: COMM_COLORS[vessel.commStatus] }}
        />
        <span className="text-sm text-[var(--text-primary)] tracking-wider uppercase truncate">
          {getVesselDisplayName(vesselId)}
        </span>
        {isLost && (
          <span className="text-[10px] font-bold text-[var(--comm-lost)] tracking-wider px-2 py-0.5 bg-[var(--critical-dim)] rounded">
            OFFLINE
          </span>
        )}
        <span className="ml-auto text-[10px] text-[var(--text-dim)] uppercase px-2 py-0.5 bg-[var(--bg-hover)] rounded">
          {vesselId === 'mothership' ? 'MANNED' : 'USV'}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        {KEY_METRICS.map((metricId) => {
          const reading = diagnostics?.readings[metricId];
          const pct = reading ? normalizeMetricValue(reading.value, metricId) : 0;
          const color = reading ? STATUS_COLORS[reading.status] : 'var(--text-dim)';

          return (
            <div key={metricId} className="flex items-center gap-3">
              <span className="text-[10px] text-[var(--text-dim)] w-10 uppercase tracking-wider">
                {METRIC_LABELS[metricId]}
              </span>
              <div className="flex-1 h-2 bg-[var(--border)] rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct * 100}%`, backgroundColor: color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </button>
  );
}
