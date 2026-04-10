import { useElevationStore } from '../../core/store/elevationStore';
import { useUIStore } from '../../core/store/uiStore';
import { activeCameraController } from '../../cesium/CameraController';

const PITCH_STEP = Math.PI / 36; // 5°

export function PitchControl() {
  const cameraPitch = useElevationStore((s) => s.cameraPitch);
  const appMode = useUIStore((s) => s.appMode);

  if (appMode !== 'simulation') return null;

  const absPitch = Math.abs(Math.round(cameraPitch));

  // Map pitch to a visual indicator: -90 = top-down, -5 = oblique
  // Normalized: 0 = top-down (bottom), 1 = oblique (top)
  const normalized = Math.max(0, Math.min(1, (cameraPitch + 90) / 85));

  return (
    <div className="absolute bottom-36 right-4 z-10 select-none flex flex-col items-center gap-1.5">
      {/* Label */}
      <div className="text-[10px] tracking-widest uppercase text-[var(--text-dim)]">
        TILT
      </div>

      {/* Oblique button (more horizontal — see relief) */}
      <button
        onClick={() => activeCameraController?.adjustPitch(PITCH_STEP)}
        className="w-8 h-6 flex items-center justify-center rounded border border-[var(--border)] bg-[var(--bg-card)]/80 text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:border-[var(--border-bright)] cursor-pointer transition-colors text-[10px] font-mono"
        title="More oblique — see terrain relief (PgUp)"
      >
        3D
      </button>

      {/* Visual angle track */}
      <div className="relative w-6 h-20 flex items-center justify-center">
        {/* Track bar */}
        <div className="absolute w-[3px] h-full rounded-full bg-[var(--border)]" />
        {/* Thumb indicator */}
        <div
          className="absolute w-4 h-1.5 rounded-full bg-[var(--accent)] transition-[bottom] duration-150"
          style={{ bottom: `${normalized * 100}%`, transform: 'translateY(50%)' }}
        />
      </div>

      {/* Degree readout */}
      <div className="text-[10px] font-mono text-[var(--text-secondary)] tracking-wider">
        {absPitch}°
      </div>

      {/* Top-down button (more vertical — tactical view) */}
      <button
        onClick={() => activeCameraController?.adjustPitch(-PITCH_STEP)}
        className="w-8 h-6 flex items-center justify-center rounded border border-[var(--border)] bg-[var(--bg-card)]/80 text-[var(--text-dim)] hover:text-[var(--text-primary)] hover:border-[var(--border-bright)] cursor-pointer transition-colors text-[10px] font-mono"
        title="More top-down — tactical view (PgDn)"
      >
        2D
      </button>
    </div>
  );
}
