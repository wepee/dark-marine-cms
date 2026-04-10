import { useEffect } from 'react';
import { useUIStore } from '../../core/store/uiStore';
import { useFleetStore } from '../../core/store/fleetStore';
import { useMissionStore } from '../../core/store/missionStore';
import { useElevationStore } from '../../core/store/elevationStore';
import { simulationEngine } from '../../core/simulation/SimulationEngine';
import { activeCameraController } from '../../cesium/CameraController';
import type { PlaybackSpeed } from '../../core/types';

const PITCH_STEP = Math.PI / 36; // 5° per keypress

const SPEEDS: PlaybackSpeed[] = [1, 2, 4, 10, 30];

export function useKeyboardShortcuts() {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Ignore when typing in inputs
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const appMode = useUIStore.getState().appMode;
      if (appMode !== 'simulation') return;

      switch (e.code) {
        // Play/Pause
        case 'Space': {
          e.preventDefault();
          useMissionStore.getState().togglePlayback();
          break;
        }

        // Vessel selection 1-5
        case 'Digit1':
        case 'Digit2':
        case 'Digit3':
        case 'Digit4':
        case 'Digit5': {
          e.preventDefault();
          const idx = parseInt(e.code.replace('Digit', '')) - 1;
          const vesselIds = Object.keys(useFleetStore.getState().vessels);
          if (vesselIds[idx]) {
            const current = useUIStore.getState().selectedVesselId;
            useUIStore.getState().selectVessel(current === vesselIds[idx] ? null : vesselIds[idx]);
          }
          break;
        }

        // RTB selected vessel
        case 'KeyR': {
          e.preventDefault();
          const vid = useUIStore.getState().selectedVesselId;
          if (vid && vid !== 'mothership') {
            const vessel = useFleetStore.getState().vessels[vid];
            if (vessel?.commStatus !== 'lost') {
              simulationEngine.setVesselMission(vid, 'rtb');
            }
          }
          break;
        }

        // Loiter selected vessel
        case 'KeyL': {
          e.preventDefault();
          const vid = useUIStore.getState().selectedVesselId;
          if (vid && vid !== 'mothership') {
            const vessel = useFleetStore.getState().vessels[vid];
            if (vessel?.commStatus !== 'lost') {
              simulationEngine.setVesselMission(vid, 'loiter');
            }
          }
          break;
        }

        // Rejoin formation
        case 'KeyJ': {
          e.preventDefault();
          const vid = useUIStore.getState().selectedVesselId;
          if (vid && vid !== 'mothership') {
            const vessel = useFleetStore.getState().vessels[vid];
            if (vessel?.commStatus !== 'lost') {
              simulationEngine.setVesselMission(vid, 'formation');
            }
          }
          break;
        }

        // Deselect / close panels
        case 'Escape': {
          e.preventDefault();
          const ui = useUIStore.getState();
          if (ui.selectedVesselId) {
            ui.selectVessel(null);
          } else if (ui.logPanelOpen) {
            ui.toggleLogPanel();
          } else if (ui.missionPanelOpen) {
            ui.toggleMissionPanel();
          }
          break;
        }

        // Focus camera on selected vessel
        case 'KeyF': {
          e.preventDefault();
          const ui = useUIStore.getState();
          if (!ui.fleetTrack) ui.toggleFleetTrack();
          break;
        }

        // Toggle tracking
        case 'KeyT': {
          e.preventDefault();
          useUIStore.getState().toggleFleetTrack();
          break;
        }

        // Speed up
        case 'Equal':
        case 'NumpadAdd': {
          e.preventDefault();
          const current = useMissionStore.getState().playbackSpeed;
          const idx = SPEEDS.indexOf(current);
          if (idx < SPEEDS.length - 1) {
            useMissionStore.getState().setPlaybackSpeed(SPEEDS[idx + 1]);
          }
          break;
        }

        // Speed down
        case 'Minus':
        case 'NumpadSubtract': {
          e.preventDefault();
          const current = useMissionStore.getState().playbackSpeed;
          const idx = SPEEDS.indexOf(current);
          if (idx > 0) {
            useMissionStore.getState().setPlaybackSpeed(SPEEDS[idx - 1]);
          }
          break;
        }

        // Toggle mission panel
        case 'KeyM': {
          e.preventDefault();
          useUIStore.getState().toggleMissionPanel();
          break;
        }

        // Toggle log panel
        case 'KeyE': {
          e.preventDefault();
          useUIStore.getState().toggleLogPanel();
          break;
        }

        // Toggle elevation legend + terrain coloring
        case 'KeyB': {
          e.preventDefault();
          useElevationStore.getState().toggleLegend();
          break;
        }

        // Camera pitch — more oblique (see terrain relief)
        case 'PageUp': {
          e.preventDefault();
          activeCameraController?.adjustPitch(PITCH_STEP); // toward horizontal
          break;
        }

        // Camera pitch — more top-down (tactical view)
        case 'PageDown': {
          e.preventDefault();
          activeCameraController?.adjustPitch(-PITCH_STEP); // toward vertical
          break;
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
