import { useFleetStore } from '../../core/store/fleetStore';
import { useUIStore } from '../../core/store/uiStore';
import { simulationEngine } from '../../core/simulation/SimulationEngine';

const ACTIONS = [
  { label: 'RTB', icon: '⌂', mission: 'rtb' as const, key: 'R', variant: 'warning' },
  { label: 'LOITER', icon: '⟳', mission: 'loiter' as const, key: 'L', variant: 'default' },
  { label: 'REJOIN', icon: '◆', mission: 'formation' as const, key: 'J', variant: 'primary' },
] as const;

export function RemoteControl() {
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);
  const vessel = useFleetStore((s) =>
    selectedVesselId ? s.vessels[selectedVesselId] : null,
  );

  if (!selectedVesselId || selectedVesselId === 'mothership' || !vessel) {
    return null;
  }

  const isLost = vessel.commStatus === 'lost';

  const handleMissionAction = (mission: 'rtb' | 'loiter' | 'formation') => {
    if (isLost) return;
    simulationEngine.setVesselMission(selectedVesselId, mission);
  };

  const handleToggleAutonomy = () => {
    if (isLost) return;
    const newMode = vessel.autonomyMode === 'HITL' ? 'HOTL' : 'HITL';
    simulationEngine.setVesselAutonomy(selectedVesselId, newMode);
  };

  return (
    <div className="border-t border-[var(--border)] px-4 py-4">
      <div className="text-xs text-[var(--text-dim)] tracking-widest uppercase mb-3">
        REMOTE CONTROL
      </div>

      <div className={`flex flex-col gap-3 ${isLost ? 'opacity-40 pointer-events-none' : ''}`}>
        {/* Mission action buttons — BIG */}
        <div className="grid grid-cols-3 gap-2">
          {ACTIONS.map((action) => {
            const isActive = vessel.mission === action.mission;
            return (
              <button
                key={action.label}
                onClick={() => handleMissionAction(action.mission)}
                className={`
                  flex flex-col items-center justify-center gap-1
                  min-h-[56px] px-3 py-3 rounded-lg border-2 cursor-pointer transition-all
                  text-sm font-bold tracking-wider
                  ${isActive
                    ? 'border-[var(--accent)] bg-[var(--bg-hover)] text-[var(--text-primary)] shadow-[var(--glow-green)]'
                    : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-bright)]'
                  }
                `}
                title={`${action.label} (${action.key})`}
              >
                <span className="text-lg">{action.icon}</span>
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>

        {/* Autonomy toggle — visually distinct */}
        <button
          onClick={handleToggleAutonomy}
          className={`
            flex items-center justify-center gap-3
            min-h-[48px] px-4 py-3 rounded-lg border-2 cursor-pointer transition-all
            text-sm font-bold tracking-wider w-full
            ${vessel.autonomyMode === 'HOTL'
              ? 'border-[var(--warning)] bg-[var(--warning-dim)] text-[var(--warning)] shadow-[var(--glow-amber)]'
              : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-bright)]'
            }
          `}
        >
          <span className="text-lg">{vessel.autonomyMode === 'HITL' ? '☸' : '⚠'}</span>
          <span>
            {vessel.autonomyMode === 'HITL' ? 'HUMAN IN LOOP' : 'HUMAN ON LOOP'}
          </span>
        </button>
      </div>

      {isLost && (
        <div className="mt-4 text-sm font-bold text-[var(--critical)] tracking-wider uppercase animate-glow-pulse text-center py-2 rounded-lg border border-[var(--critical)] bg-[var(--critical-dim)]">
          ⚠ COMMS LOST — CONTROLS DISABLED
        </div>
      )}
    </div>
  );
}
