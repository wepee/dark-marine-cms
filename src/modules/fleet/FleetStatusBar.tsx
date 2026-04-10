import { Fragment } from 'react';
import { useFleetStore } from '../../core/store/fleetStore';
import { useDiagnosticsStore } from '../../core/store/diagnosticsStore';
import { useUIStore } from '../../core/store/uiStore';
import { useMissionStore } from '../../core/store/missionStore';

const COMM_COLORS: Record<string, string> = {
  active: 'var(--comm-active)',
  degraded: 'var(--comm-degraded)',
  lost: 'var(--comm-lost)',
};

const COMM_LABELS: Record<string, string> = {
  active: 'OK',
  degraded: 'DEG',
  lost: 'LOST',
};

const STATUS_COLORS: Record<string, string> = {
  nominal: 'var(--comm-active)',
  warning: 'var(--warning)',
  critical: 'var(--critical)',
};

const KEY_METRICS = ['engine.rpm', 'engine.temp', 'fuel.level', 'battery.level'];

function getVesselShortName(id: string): string {
  if (id === 'mothership') return 'MS';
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

/** Get worst status across all key metrics for a vessel */
function getVesselUrgency(vesselId: string, vesselDiagnostics: any, commStatus: string): number {
  if (commStatus === 'lost') return 3;
  const diag = vesselDiagnostics[vesselId];
  if (!diag) return 0;
  let worst = 0;
  for (const metricId of KEY_METRICS) {
    const reading = diag.readings[metricId];
    if (reading?.status === 'critical') worst = Math.max(worst, 2);
    else if (reading?.status === 'warning') worst = Math.max(worst, 1);
  }
  if (commStatus === 'degraded') worst = Math.max(worst, 1);
  return worst;
}

export function FleetStatusBar() {
  const vessels = useFleetStore((s) => s.vessels);
  const vesselDiagnostics = useDiagnosticsStore((s) => s.vesselDiagnostics);
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);
  const selectVessel = useUIStore((s) => s.selectVessel);
  const leaderId = useMissionStore((s) => s.plan?.leaderId);

  const vesselIds = Object.keys(vessels);

  // Leader always first, then sort rest by urgency
  const sorted = [...vesselIds].sort((a, b) => {
    if (a === leaderId) return -1;
    if (b === leaderId) return 1;
    const ua = getVesselUrgency(a, vesselDiagnostics, vessels[a]?.commStatus ?? 'active');
    const ub = getVesselUrgency(b, vesselDiagnostics, vessels[b]?.commStatus ?? 'active');
    return ub - ua;
  });

  return (
    <div data-tutorial="fleet-bar" className="bg-[var(--bg-secondary)]/90 backdrop-blur-sm border-b border-[var(--border)] flex items-center px-4 gap-3 shrink-0 py-2">
      {/* Vessel chips — big and scannable */}
      {sorted.length === 0 ? (
        <span className="text-sm text-[var(--text-dim)] tracking-wider uppercase animate-glow-pulse">
          LOADING...
        </span>
      ) : (
        sorted.map((id, idx) => {
          const vessel = vessels[id];
          const diag = vesselDiagnostics[id];
          const isSelected = selectedVesselId === id;
          const isLeader = id === leaderId;
          const urgency = getVesselUrgency(id, vesselDiagnostics, vessel.commStatus);
          const commColor = COMM_COLORS[vessel.commStatus];

          const borderStyle = isSelected
            ? 'border-[var(--accent)] shadow-[var(--glow-green)]'
            : urgency >= 2
              ? 'border-[var(--critical)] shadow-[var(--glow-red)]'
              : urgency >= 1
                ? 'border-[var(--warning)]'
                : isLeader
                  ? 'border-[var(--border-bright)]'
                  : 'border-[var(--border)] hover:border-[var(--border-bright)]';

          return (
            <Fragment key={id}>
            {/* Divider after leader */}
            {idx === 1 && leaderId && <div className="w-px h-10 bg-[var(--border-bright)] mx-1" />}
            <button
              onClick={() => selectVessel(isSelected ? null : id)}
              className={`
                flex items-center gap-3 px-4 py-2 rounded-lg border-2 cursor-pointer transition-all
                min-h-[48px]
                ${isLeader ? 'bg-[var(--bg-hover)]/90' : 'bg-[var(--bg-card)]/90'}
                ${borderStyle}
                ${vessel.commStatus === 'lost' ? 'animate-glow-pulse' : ''}
              `}
              style={isLeader ? { boxShadow: 'inset 0 0 12px rgba(74, 222, 128, 0.08)' } : undefined}
            >
              {/* Leader badge or comm dot */}
              {isLeader ? (
                <span className="text-base shrink-0" title="Fleet Leader">★</span>
              ) : (
                <span
                  className="block w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: commColor }}
                />
              )}

              {/* Vessel name + comm label */}
              <div className="flex flex-col items-start">
                <div className="flex items-center gap-1.5">
                  <span className={`font-bold tracking-wider whitespace-nowrap ${isLeader ? 'text-base text-[var(--text-primary)]' : 'text-sm text-[var(--text-primary)]'}`}>
                    {getVesselShortName(id)}
                  </span>
                  {isLeader && (
                    <span className="text-xs text-[var(--accent)] tracking-widest font-bold">
                      LEAD
                    </span>
                  )}
                </div>
                <span
                  className="text-xs tracking-wider font-bold"
                  style={{ color: commColor }}
                >
                  {COMM_LABELS[vessel.commStatus]}
                </span>
                {vessel.position.elevation !== undefined && (
                  <span className="text-[10px] tracking-wider text-[var(--info)] font-mono">
                    {Math.round(vessel.position.elevation)}m
                  </span>
                )}
              </div>

              {/* Mini metric bars — thicker */}
              <div className="flex items-end gap-1 h-6">
                {KEY_METRICS.map((metricId) => {
                  const reading = diag?.readings[metricId];
                  const pct = reading ? normalizeMetricValue(reading.value, metricId) : 0;
                  const color = reading ? STATUS_COLORS[reading.status] : 'var(--text-dim)';

                  return (
                    <div
                      key={metricId}
                      className="w-[5px] rounded-sm"
                      style={{
                        height: `${Math.max(3, pct * 24)}px`,
                        backgroundColor: color,
                      }}
                    />
                  );
                })}
              </div>
            </button>
            </Fragment>
          );
        })
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Title */}
      <span
        className="text-sm tracking-widest uppercase text-[var(--text-primary)] font-bold whitespace-nowrap"
        style={{ textShadow: '0 0 10px rgba(74, 222, 128, 0.5)' }}
      >
        DARK MARINE CMS
      </span>
    </div>
  );
}
