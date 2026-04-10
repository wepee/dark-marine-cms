import { useCallback, useState } from 'react';
import { useMissionStore } from '../../core/store/missionStore';
import { useUIStore } from '../../core/store/uiStore';

export function TutorialOverlay() {
  const [visible, setVisible] = useState(true);
  const playbackState = useMissionStore((s) => s.playbackState);
  const appMode = useUIStore((s) => s.appMode);

  const dismiss = useCallback(() => setVisible(false), []);

  // Auto-dismiss when user presses play
  if (playbackState === 'playing' && visible) {
    setTimeout(dismiss, 500);
  }

  if (appMode !== 'simulation' || !visible) return null;

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      <div className="absolute inset-0 bg-black/30 pointer-events-auto" onClick={dismiss} />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-auto">
        <div className="bg-[var(--bg-panel)] border border-[var(--accent)] rounded-lg p-6 max-w-md shadow-[0_0_20px_rgba(74,222,128,0.2)]">
          <div className="text-sm font-bold text-[var(--accent)] tracking-wider uppercase mb-3">
            Dark Marine CMS
          </div>
          <div className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
            Fleet command and control for autonomous naval vessels. Press <span className="text-[var(--accent)] font-bold">▶ Play</span> in the bottom bar to start the mission. Click any vessel to inspect its diagnostics.
          </div>
          <div className="flex justify-end">
            <button
              onClick={dismiss}
              className="px-4 py-2 text-xs tracking-wider bg-[var(--accent)] text-[var(--bg-primary)] rounded-lg cursor-pointer hover:brightness-110 font-bold"
            >
              GOT IT
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
