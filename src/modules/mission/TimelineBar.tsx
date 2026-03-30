import { useMissionStore } from '../../core/store/missionStore';
import { useUIStore } from '../../core/store/uiStore';
import { useLogStore } from '../../core/store/logStore';
import { simulationEngine } from '../../core/simulation/SimulationEngine';
import type { PlaybackSpeed } from '../../core/types';

const SPEEDS: PlaybackSpeed[] = [1, 2, 4, 10, 30];

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `T+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TimelineBar() {
  const plan = useMissionStore((s) => s.plan);
  const simulationTime = useMissionStore((s) => s.simulationTime);
  const playbackState = useMissionStore((s) => s.playbackState);
  const playbackSpeed = useMissionStore((s) => s.playbackSpeed);
  const togglePlayback = useMissionStore((s) => s.togglePlayback);
  const setPlaybackState = useMissionStore((s) => s.setPlaybackState);
  const setPlaybackSpeed = useMissionStore((s) => s.setPlaybackSpeed);
  const fleetTrack = useUIStore((s) => s.fleetTrack);
  const toggleFleetTrack = useUIStore((s) => s.toggleFleetTrack);
  const toggleMissionPanel = useUIStore((s) => s.toggleMissionPanel);
  const missionPanelOpen = useUIStore((s) => s.missionPanelOpen);
  const toggleLogPanel = useUIStore((s) => s.toggleLogPanel);
  const logPanelOpen = useUIStore((s) => s.logPanelOpen);

  const totalDuration =
    plan && plan.phases.length > 0
      ? Math.max(
          ...plan.phases.map(
            (p) => (p as any).endTime ?? p.startTime + 120,
          ),
        )
      : 0;

  const progressPct = totalDuration > 0 ? Math.min(1, simulationTime / totalDuration) : 0;
  const isFinished = progressPct >= 0.99;

  const handleRestart = async () => {
    const plan = useMissionStore.getState().plan;
    if (plan) {
      simulationEngine.stop();
      useLogStore.setState({ entries: [], toasts: [] });
      useUIStore.getState().selectVessel(null);
      await simulationEngine.init(plan);
      simulationEngine.start();
      useMissionStore.getState().setPlaybackState('playing');
    }
  };

  return (
    <div className="bg-[var(--bg-secondary)]/90 backdrop-blur-sm border-t border-[var(--border)] flex items-center px-4 gap-3 shrink-0 py-2">
      {/* Panel toggles */}
      <button
        onClick={toggleMissionPanel}
        className={`
          min-h-[40px] px-3 rounded-lg border cursor-pointer transition-colors text-sm tracking-wider
          ${missionPanelOpen
            ? 'bg-[var(--bg-hover)] border-[var(--border-bright)] text-[var(--text-primary)]'
            : 'bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-secondary)] hover:border-[var(--border-bright)]'
          }
        `}
        title="Mission panel (M)"
      >
        ☰ MSN
      </button>

      <button
        onClick={toggleLogPanel}
        className={`
          min-h-[40px] px-3 rounded-lg border cursor-pointer transition-colors text-sm tracking-wider
          ${logPanelOpen
            ? 'bg-[var(--bg-hover)] border-[var(--border-bright)] text-[var(--text-primary)]'
            : 'bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-secondary)] hover:border-[var(--border-bright)]'
          }
        `}
        title="Event log (E)"
      >
        ▤ LOG
      </button>

      {/* Divider */}
      <div className="w-px h-8 bg-[var(--border)]" />

      {/* Play/Pause — BIG */}
      <button
        data-tutorial="play-btn"
        onClick={togglePlayback}
        className="w-12 h-12 flex items-center justify-center rounded-lg border-2 border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-bright)] text-[var(--text-primary)] cursor-pointer transition-colors text-lg"
        title={playbackState === 'playing' ? 'Pause (Space)' : 'Play (Space)'}
      >
        {playbackState === 'playing' ? '\u23F8' : '\u25B6'}
      </button>

      {/* Stop / Restart */}
      <button
        onClick={isFinished ? handleRestart : () => setPlaybackState('stopped')}
        className={`w-12 h-12 flex items-center justify-center rounded-lg border-2 cursor-pointer transition-colors text-lg ${
          isFinished
            ? 'border-[var(--border-bright)] bg-[var(--bg-hover)] text-[var(--accent)]'
            : 'border-[var(--border)] bg-[var(--bg-card)] hover:bg-[var(--bg-hover)] hover:border-[var(--border-bright)] text-[var(--text-secondary)]'
        }`}
        title={isFinished ? 'Restart mission' : 'Stop'}
      >
        {isFinished ? '↻' : '⏹'}
      </button>

      {/* Divider */}
      <div className="w-px h-8 bg-[var(--border)]" />

      {/* Speed selector — bigger buttons */}
      <div data-tutorial="speed-control" className="flex items-center gap-1">
        {SPEEDS.map((speed) => (
          <button
            key={speed}
            onClick={() => setPlaybackSpeed(speed)}
            className={`
              min-h-[40px] px-3 rounded-lg text-sm tracking-wider cursor-pointer transition-colors border
              ${playbackSpeed === speed
                ? 'bg-[var(--bg-hover)] border-[var(--border-bright)] text-[var(--text-primary)] font-bold'
                : 'bg-transparent border-transparent text-[var(--text-dim)] hover:text-[var(--text-secondary)]'
              }
            `}
            title={`Speed ${speed}x (+/-)`}
          >
            {speed}x
          </button>
        ))}
      </div>

      {/* Divider */}
      <div className="w-px h-8 bg-[var(--border)]" />

      {/* Timeline scrubber */}
      <div className="flex-1 h-2 bg-[var(--border)] rounded-full overflow-hidden cursor-pointer relative">
        <div
          className="h-full bg-[var(--accent)] rounded-full transition-all duration-200"
          style={{ width: `${progressPct * 100}%` }}
        />
      </div>

      {/* Time display — bigger */}
      <span className="text-base text-[var(--text-primary)] tracking-wider font-mono font-bold whitespace-nowrap">
        {formatTime(simulationTime)}
      </span>

      {/* Divider */}
      <div className="w-px h-8 bg-[var(--border)]" />

      {/* Fleet Track toggle — bigger */}
      <div data-tutorial="tracking">
        <button
          onClick={toggleFleetTrack}
          className={`
            min-h-[40px] px-4 rounded-lg border text-sm tracking-wider cursor-pointer transition-colors whitespace-nowrap
            ${fleetTrack
              ? 'bg-[var(--bg-hover)] border-[var(--border-bright)] text-[var(--text-primary)]'
              : 'bg-transparent border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text-secondary)]'
            }
          `}
          title="Toggle fleet tracking (T)"
        >
          {fleetTrack ? '◎ TRACK' : '○ FREE'}
        </button>
      </div>
    </div>
  );
}
