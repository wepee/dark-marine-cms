import { useFleetStore } from '../../core/store/fleetStore';
import { useDiagnosticsStore } from '../../core/store/diagnosticsStore';
import { useUIStore } from '../../core/store/uiStore';
import { TrendChart } from './TrendChart';
import { RemoteControl } from '../fleet/RemoteControl';
import type { DiagnosticReading } from '../../core/types';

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

const SEVERITY_COLORS: Record<string, string> = {
  info: 'var(--info)',
  warning: 'var(--warning)',
  critical: 'var(--critical)',
};

const CATEGORY_LABELS: Record<string, string> = {
  propulsion: 'PROPULSION',
  electrical: 'ELECTRICAL',
  navigation: 'NAVIGATION',
  sensors: 'SENSORS',
  hull: 'HULL',
};

const KEY_METRICS = [
  { id: 'engine.rpm', label: 'RPM', unit: 'rpm', max: 3000 },
  { id: 'engine.temp', label: 'ENGINE', unit: '°C', max: 120 },
  { id: 'fuel.level', label: 'FUEL', unit: '%', max: 100 },
  { id: 'battery.level', label: 'BATT', unit: '%', max: 100 },
];

function getVesselDisplayName(id: string): string {
  if (id === 'mothership') return 'MOTHERSHIP';
  return id.toUpperCase();
}

function worstStatus(readings: DiagnosticReading[]): 'nominal' | 'warning' | 'critical' {
  if (readings.some((r) => r.status === 'critical')) return 'critical';
  if (readings.some((r) => r.status === 'warning')) return 'warning';
  return 'nominal';
}

function VesselDetailView({ vesselId }: { vesselId: string }) {
  const vessel = useFleetStore((s) => s.vessels[vesselId]);
  const diagnostics = useDiagnosticsStore((s) => s.vesselDiagnostics[vesselId]);
  const selectVessel = useUIStore((s) => s.selectVessel);

  if (!vessel || !diagnostics) return null;

  const readingsByCategory: Record<string, DiagnosticReading[]> = {};
  for (const reading of Object.values(diagnostics.readings)) {
    const cat = inferCategory(reading.metricId);
    if (!readingsByCategory[cat]) readingsByCategory[cat] = [];
    readingsByCategory[cat].push(reading);
  }

  const recentAlerts = diagnostics.alerts
    .filter((a) => !a.acknowledged)
    .slice(-5)
    .reverse();

  return (
    <div className="flex flex-col h-full">
      {/* Back button */}
      <button
        onClick={() => selectVessel(null)}
        className="flex items-center gap-2 px-6 py-3 text-sm text-[var(--text-dim)] hover:text-[var(--text-primary)] cursor-pointer transition-colors tracking-wider"
      >
        <span>&larr;</span> FLEET
      </button>

      {/* Vessel header */}
      <div className="px-6 pb-4">
        <div className="flex items-center gap-3">
          <span
            className="block w-3 h-3 rounded-full"
            style={{ backgroundColor: COMM_COLORS[vessel.commStatus] }}
          />
          <span className="text-base text-[var(--text-primary)] font-bold tracking-wider">
            {getVesselDisplayName(vesselId)}
          </span>
          <span className="px-2 py-1 rounded text-xs bg-[var(--bg-card)] text-[var(--text-dim)] border border-[var(--border)] tracking-wider uppercase">
            {vessel.id === 'mothership' ? 'MANNED' : 'USV'}
          </span>
        </div>
        {vessel.position.elevation !== undefined && (
          <div className="mt-1.5 text-[10px] tracking-wider text-[var(--info)] font-mono px-1">
            DEPTH: {Math.abs(Math.round(vessel.position.elevation))}m
            {vessel.position.elevation > -5 && vessel.position.elevation < 0 && (
              <span className="ml-2 text-[var(--warning)]">SHALLOW</span>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 flex flex-col gap-5">
        {/* Key metric gauges — bigger */}
        <div className="flex flex-col gap-3">
          {KEY_METRICS.map((metric) => {
            const reading = diagnostics.readings[metric.id];
            const value = reading?.value ?? 0;
            const status = reading?.status ?? 'nominal';
            const pct = Math.max(0, Math.min(1, value / metric.max));
            const color = STATUS_COLORS[status];

            return (
              <div key={metric.id}>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs text-[var(--text-dim)] tracking-wider font-bold">
                    {metric.label}
                  </span>
                  <span className="text-sm font-bold tracking-wider" style={{ color }}>
                    {Math.round(value)} {metric.unit}
                  </span>
                </div>
                <div className="w-full h-3 bg-[var(--border)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct * 100}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* System status grid — bigger badges */}
        <div>
          <div className="text-xs text-[var(--text-dim)] tracking-widest uppercase mb-2 font-bold">
            SYSTEMS
          </div>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(CATEGORY_LABELS).map(([cat, label]) => {
              const catReadings = readingsByCategory[cat] ?? [];
              const status = catReadings.length > 0 ? worstStatus(catReadings) : 'nominal';
              const color = STATUS_COLORS[status];

              return (
                <div
                  key={cat}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-card)] border border-[var(--border)]"
                >
                  <span
                    className="block w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: color }}
                  />
                  <span className="text-xs text-[var(--text-secondary)] tracking-wider">
                    {label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Trends — compact */}
        <div>
          <div className="text-xs text-[var(--text-dim)] tracking-widest uppercase mb-2 font-bold">
            TRENDS
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { metricId: 'engine.rpm', label: 'RPM', color: 'var(--accent, #00ff88)', unit: 'rpm' },
              { metricId: 'engine.temp', label: 'TEMP', color: '#ff8800', unit: '°C' },
              { metricId: 'fuel.level', label: 'FUEL', color: '#00aaff', unit: '%' },
              { metricId: 'battery.level', label: 'BATT', color: '#ffcc00', unit: '%' },
            ].map((t) => (
              <div key={t.metricId} className="px-2 py-2 bg-[var(--bg-card)] rounded-lg border border-[var(--border)]">
                <div className="text-xs text-[var(--text-dim)] tracking-wider mb-1 font-bold">
                  {t.label}
                </div>
                <TrendChart vesselId={vesselId} metricId={t.metricId} color={t.color} unit={t.unit} />
              </div>
            ))}
          </div>
        </div>

        {/* Alert feed — bigger text */}
        {recentAlerts.length > 0 && (
          <div>
            <div className="text-xs text-[var(--text-dim)] tracking-widest uppercase mb-2 font-bold">
              ALERTS
            </div>
            <div className="flex flex-col gap-2">
              {recentAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start gap-3 px-4 py-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border)]"
                >
                  <span
                    className="block w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                    style={{ backgroundColor: SEVERITY_COLORS[alert.severity] }}
                  />
                  <span className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {alert.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Remote control */}
      <RemoteControl />
    </div>
  );
}

function inferCategory(metricId: string): string {
  const id = metricId.toLowerCase();
  if (id.includes('rpm') || id.includes('engine') || id.includes('throttle')) return 'propulsion';
  if (id.includes('battery') || id.includes('volt') || id.includes('current') || id.includes('power'))
    return 'electrical';
  if (id.includes('gps') || id.includes('heading') || id.includes('nav')) return 'navigation';
  if (id.includes('radar') || id.includes('sonar') || id.includes('lidar') || id.includes('camera'))
    return 'sensors';
  if (id.includes('hull') || id.includes('bilge') || id.includes('temp') || id.includes('fuel'))
    return 'hull';
  return 'propulsion';
}

export function DiagnosticsPanel() {
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);

  return (
    <div data-tutorial="diagnostics-panel" className="flex flex-col h-full bg-[var(--bg-panel)] animate-slide-in-right">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border)]">
        <span className="text-sm font-bold tracking-widest uppercase text-[var(--text-dim)]">
          DIAGNOSTICS
        </span>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {selectedVesselId ? (
          <VesselDetailView vesselId={selectedVesselId} />
        ) : (
          <div className="px-4 py-8 text-center">
            <span className="text-sm text-[var(--text-muted)] tracking-wider uppercase">
              Select a vessel (1-5)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
