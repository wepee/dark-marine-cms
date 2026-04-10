import { useMissionStore } from '../../core/store/missionStore';
import { useUIStore } from '../../core/store/uiStore';

const FORMATION_BADGES: Record<string, string> = {
  duck: 'DUCK',
  echelon: 'ECHL',
  diamond: 'DIAM',
  'circle-patrol': 'CIRC',
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MissionPanel() {
  const plan = useMissionStore((s) => s.plan);
  const currentPhaseIndex = useMissionStore((s) => s.currentPhaseIndex);
  const simulationTime = useMissionStore((s) => s.simulationTime);
  const setAppMode = useUIStore((s) => s.setAppMode);

  const totalDuration =
    plan && plan.phases.length > 0
      ? Math.max(
          ...plan.phases.map(
            (p) => (p as any).endTime ?? p.startTime + 120,
          ),
        )
      : 0;

  const progressPct = totalDuration > 0 ? Math.min(1, simulationTime / totalDuration) : 0;

  return (
    <div data-tutorial="mission-panel" className="flex flex-col h-full bg-[var(--bg-panel)] animate-slide-in-left">
      {/* Header */}
      <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between">
        <span className="text-sm font-bold tracking-widest uppercase text-[var(--text-dim)]">
          MISSION
        </span>
        <button
          onClick={() => setAppMode('selector')}
          className="text-xs tracking-wider px-3 py-1.5 rounded-lg border border-[var(--border)] text-[var(--text-dim)] cursor-pointer hover:text-[var(--text-primary)] hover:border-[var(--border-bright)] transition-colors"
        >
          ← MENU
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {!plan ? (
          <div className="px-4 py-8 text-center">
            <span className="text-sm text-[var(--text-muted)] tracking-wider uppercase">
              No mission loaded
            </span>
          </div>
        ) : (
          <div className="px-4 py-4 flex flex-col gap-4">
            {/* Mission name */}
            <div>
              <div className="text-base text-[var(--text-primary)] font-bold tracking-wider">
                {plan.name}
              </div>
              {plan.description && (
                <div className="text-xs text-[var(--text-dim)] mt-1 leading-relaxed">
                  {plan.description}
                </div>
              )}
            </div>

            <div className="h-px bg-[var(--border)] opacity-50" />

            {/* Phases */}
            <div className="flex flex-col gap-2">
              {plan.phases.map((phase, idx) => {
                const isCurrent = idx === currentPhaseIndex;
                return (
                  <div
                    key={phase.id}
                    className={`
                      flex items-start gap-3 px-3 py-3 rounded-lg text-sm transition-colors
                      ${isCurrent
                        ? 'bg-[var(--bg-hover)] border-l-3 border-l-[var(--accent)]'
                        : 'border-l-3 border-l-transparent'
                      }
                    `}
                  >
                    <span
                      className={`
                        w-6 h-6 flex items-center justify-center rounded text-xs shrink-0 font-bold
                        ${isCurrent
                          ? 'bg-[var(--accent)] text-[var(--bg-primary)]'
                          : 'bg-[var(--bg-card)] text-[var(--text-dim)]'
                        }
                      `}
                    >
                      {idx + 1}
                    </span>

                    <div className="flex-1 min-w-0">
                      <div
                        className={`tracking-wider truncate ${
                          isCurrent ? 'text-[var(--text-primary)] font-bold' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {phase.name}
                      </div>
                      <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-xs bg-[var(--bg-card)] text-[var(--text-dim)] tracking-wider uppercase">
                          {FORMATION_BADGES[phase.formation] ?? phase.formation}
                        </span>
                        <span className="text-xs text-[var(--text-muted)]">
                          {phase.waypoints.length} WPT
                        </span>
                        {(() => {
                          const elevs = phase.waypoints
                            .map((wp) => wp.elevation)
                            .filter((e): e is number => e !== undefined);
                          if (elevs.length === 0) return null;
                          const min = Math.round(Math.min(...elevs));
                          const max = Math.round(Math.max(...elevs));
                          return (
                            <span className="text-[10px] text-[var(--info)] font-mono">
                              {min === max ? `${min}m` : `${min}m / ${max}m`}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Progress bar */}
            <div className="mt-2 px-4 py-4">
              <div className="flex items-center justify-between text-xs text-[var(--text-dim)] mb-2">
                <span className="font-bold">PROGRESS</span>
                <span>{formatTime(simulationTime)} / {formatTime(totalDuration)}</span>
              </div>
              <div className="w-full h-2 bg-[var(--border)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
                  style={{ width: `${progressPct * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
