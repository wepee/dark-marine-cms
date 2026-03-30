import { useCallback, useEffect, useRef, useState } from 'react';
import { useMissionStore } from '../../core/store/missionStore';
import { useUIStore } from '../../core/store/uiStore';

interface TutorialStep {
  target: string;
  position: 'top' | 'bottom' | 'left' | 'right' | 'center';
  title: string;
  text: string;
  triggerAtTime?: number;
  waitForAction?: 'play' | 'select-vessel';
}

const STEPS: TutorialStep[] = [
  // ── Intro ──
  { target: '[data-tutorial="play-btn"]', position: 'top', title: 'Dark Marine CMS — Guided Demo', text: 'Fleet command and control for autonomous naval vessels. Press this button to start the mission.', waitForAction: 'play' },

  // ── Speed control early ──
  { target: '[data-tutorial="speed-control"]', position: 'top', title: 'Playback Speed', text: 'Use 1x–30x to control simulation speed. You can speed up at any time to fast-forward between events.', triggerAtTime: 8 },

  // ── Phase 2: Transit ──
  { target: 'center', position: 'center', title: 'High-Speed Transit', text: 'The fleet shifts to wedge formation at 35 knots. Watch the smooth transition to new positions.', triggerAtTime: 32 },

  // ── First warning ──
  { target: 'center', position: 'center', title: 'Engine Warning — DM-03', text: 'Engine temperature anomaly detected. The vessel automatically reduces speed. Check diagnostics for details.', triggerAtTime: 62 },
  { target: '[data-tutorial="diagnostics-panel"]', position: 'left', title: 'Vessel Diagnostics', text: 'Click any vessel to see detailed system status, alerts, and trend charts.', waitForAction: 'select-vessel' },

  // ── Phase 3: Secure ──
  { target: 'center', position: 'center', title: 'Comm Degraded — DM-02', text: 'SATCOM backup due to interference. Switched to HOTL — operator can send commands with latency.', triggerAtTime: 152 },
  { target: 'center', position: 'center', title: 'Critical: DM-03 Engine Failure', text: 'Propulsion lost — vessel dead in the water, drifting. Remaining vessels reconfigure formation.', triggerAtTime: 192 },
  { target: '[data-tutorial="event-log"]', position: 'right', title: 'Event Log', text: 'All incidents, phase changes, and operator commands recorded in real-time.' },

  // ── Phase 4: Patrol ──
  { target: 'center', position: 'center', title: 'Comm Lost — DM-04', text: 'All links down. Autonomous loiter engaged. Operator controls disabled until restored.', triggerAtTime: 282 },
  { target: 'center', position: 'center', title: 'Remote Control', text: 'Select a USV for RTB, Loiter, Rejoin, or HITL/HOTL toggle. Disabled when comms are lost.' },
  { target: 'center', position: 'center', title: 'Comms Restored', text: 'DM-04 and DM-02 re-established communication. Automatically rejoining formation in HITL mode.', triggerAtTime: 332 },

  // ── Phase 5: RTB ──
  { target: 'center', position: 'center', title: 'Return to Base', text: 'Mission complete. Fleet returns in line-abreast at cruise speed.', triggerAtTime: 362 },

  // ── End ──
  { target: 'center', position: 'center', title: 'Tutorial Complete', text: 'You\'ve seen the full CMS: mission phases, fleet tracking, diagnostics, event handling, and remote control. Use the menu to create your own mission.' },
];

export function TutorialOverlay() {
  const [stepIndex, setStepIndex] = useState(0);
  const [visible, setVisible] = useState(true);
  const simulationTime = useMissionStore((s) => s.simulationTime);
  const playbackState = useMissionStore((s) => s.playbackState);
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);
  const appMode = useUIStore((s) => s.appMode);
  const lastPausedStep = useRef(-1);

  const step = STEPS[stepIndex] as TutorialStep | undefined;

  // Is this step ready to show?
  const isReady = step && (step.triggerAtTime === undefined || simulationTime >= step.triggerAtTime);

  const handleNext = useCallback(() => {
    if (stepIndex < STEPS.length - 1) {
      setStepIndex((i) => i + 1);
      useMissionStore.getState().setPlaybackState('playing');
    } else {
      setVisible(false);
      useMissionStore.getState().setPlaybackState('playing');
    }
  }, [stepIndex]);

  const handleSkip = useCallback(() => {
    setVisible(false);
    useMissionStore.getState().setPlaybackState('playing');
  }, []);

  // Pause when a step becomes visible (except waitForAction: 'play')
  useEffect(() => {
    if (!isReady || !visible || !step) return;
    if (step.waitForAction === 'play') return;
    if (lastPausedStep.current === stepIndex) return; // already paused for this step

    lastPausedStep.current = stepIndex;
    // Small delay so the user sees the event happen before pause
    const t = setTimeout(() => {
      useMissionStore.getState().setPlaybackState('paused');
    }, step.triggerAtTime !== undefined ? 300 : 0);
    return () => clearTimeout(t);
  }, [isReady, stepIndex, step, visible]);

  // Auto-advance on play action
  useEffect(() => {
    if (step?.waitForAction === 'play' && playbackState === 'playing') {
      const t = setTimeout(handleNext, 300);
      return () => clearTimeout(t);
    }
  }, [playbackState, step?.waitForAction, handleNext]);

  // Auto-advance on vessel selection
  useEffect(() => {
    if (step?.waitForAction === 'select-vessel' && selectedVesselId) {
      const t = setTimeout(handleNext, 800);
      return () => clearTimeout(t);
    }
  }, [selectedVesselId, step?.waitForAction, handleNext]);

  // Compute tooltip position after DOM is ready
  const [pos, setPos] = useState<React.CSSProperties>({});
  useEffect(() => {
    if (!step || !isReady || !visible) return;
    if (step.target === 'center') { setPos({}); return; }
    // Retry until element is found (it may mount after the tooltip)
    const tryFind = () => {
      const style = getPositionStyle(step.target, step.position);
      setPos(style);
      // If fallback (centered), retry
      if ('transform' in style && style.transform === 'translate(-50%, -50%)') {
        return requestAnimationFrame(tryFind);
      }
    };
    const id = requestAnimationFrame(tryFind);
    return () => cancelAnimationFrame(id);
  }, [step, isReady, visible, stepIndex]);

  // ── Render ──
  if (appMode !== 'simulation' || !visible || !step || !isReady) return null;

  const isCenter = step.target === 'center';

  return (
    <div className="fixed inset-0 z-40 pointer-events-none">
      {isCenter && <div className="absolute inset-0 bg-black/30 pointer-events-auto" onClick={handleNext} />}
      <div
        className={`pointer-events-auto ${isCenter ? 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2' : 'absolute'}`}
        style={isCenter ? {} : pos}
      >
        <div className="bg-[var(--bg-panel)] border border-[var(--accent)] rounded-lg p-4 max-w-sm shadow-[0_0_20px_rgba(74,222,128,0.2)]">
          <div className="text-xs font-bold text-[var(--accent)] tracking-wider uppercase mb-2">{step.title}</div>
          <div className="text-xs text-[var(--text-secondary)] leading-relaxed mb-3">{step.text}</div>
          <div className="flex items-center justify-between">
            <span className="text-[10px] text-[var(--text-muted)]">{stepIndex + 1}/{STEPS.length}</span>
            <div className="flex items-center gap-2">
              <button onClick={handleSkip} className="text-[10px] text-[var(--text-dim)] hover:text-[var(--text-primary)] cursor-pointer px-2 py-1">Skip</button>
              {step.waitForAction === 'play' ? (
                <span className="text-[10px] text-[var(--text-dim)] italic">Press ▶ Play...</span>
              ) : step.waitForAction === 'select-vessel' ? (
                <span className="text-[10px] text-[var(--text-dim)] italic">Click a vessel...</span>
              ) : (
                <button onClick={handleNext} className="px-3 py-1 text-[10px] tracking-wider bg-[var(--accent)] text-[var(--bg-primary)] rounded cursor-pointer hover:brightness-110 font-bold">
                  {stepIndex === STEPS.length - 1 ? 'FINISH' : 'NEXT →'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function getPositionStyle(selector: string, position: string): React.CSSProperties {
  const fallback: React.CSSProperties = { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
  try {
    const el = document.querySelector(selector);
    if (!el) return fallback;
    const rect = el.getBoundingClientRect();
    const maxW = 320, pad = 16;
    const clampX = (x: number) => Math.max(pad, Math.min(x, window.innerWidth - maxW - pad));
    const clampY = (y: number) => Math.max(pad, Math.min(y, window.innerHeight - 120));
    switch (position) {
      case 'bottom': return { top: clampY(rect.bottom + 8), left: clampX(rect.left + rect.width / 2 - maxW / 2) };
      case 'top': return { bottom: Math.max(pad, window.innerHeight - rect.top + 8), left: clampX(rect.left + rect.width / 2 - maxW / 2) };
      case 'right': return { top: clampY(rect.top), left: Math.min(rect.right + 8, window.innerWidth - maxW - pad) };
      case 'left': return { top: clampY(rect.top), right: Math.max(pad, window.innerWidth - rect.left + 8) };
      default: return fallback;
    }
  } catch { return fallback; }
}
