import { CesiumGlobe } from './cesium/CesiumGlobe'
import { FleetStatusBar } from './modules/fleet/FleetStatusBar'
import { MissionPanel } from './modules/mission/MissionPanel'
import { LogPanel } from './modules/mission/LogPanel'
import { DiagnosticsPanel } from './modules/diagnostics/DiagnosticsPanel'
import { TimelineBar } from './modules/mission/TimelineBar'
import { MissionSelector } from './modules/mission/MissionSelector'
import { MissionWizard } from './modules/mission/MissionWizard'
import { ToastContainer } from './modules/ui/ToastContainer'
import { CriticalAlertModal } from './modules/ui/CriticalAlertModal'
import { TutorialOverlay } from './modules/tutorial/TutorialOverlay'
import { useUIStore } from './core/store/uiStore'
import { useMissionStore } from './core/store/missionStore'
import { useSimulation } from './core/simulation/useSimulation'
import { useKeyboardShortcuts } from './modules/ui/useKeyboardShortcuts'

export default function App() {
  const appMode = useUIStore((s) => s.appMode)
  const missionPanelOpen = useUIStore((s) => s.missionPanelOpen)
  const logPanelOpen = useUIStore((s) => s.logPanelOpen)
  const selectedVesselId = useUIStore((s) => s.selectedVesselId)
  const plan = useMissionStore((s) => s.plan)
  const isDemo = plan?.id === 'mission-trident-shield'

  useSimulation()
  useKeyboardShortcuts()

  return (
    <div className="flex flex-col w-full h-full bg-[var(--bg-primary)]">
      {/* Globe always mounted — full screen */}
      <div className="absolute inset-0">
        <CesiumGlobe />
      </div>

      {/* Selector overlay */}
      {appMode === 'selector' && <MissionSelector />}

      {/* Planning: wizard panel floats on the right */}
      {appMode === 'planning' && (
        <div className="fixed top-0 right-0 bottom-0 z-20">
          <MissionWizard />
        </div>
      )}

      {/* Simulation: combat mode layout — globe-first */}
      {appMode === 'simulation' && (
        <div className="relative z-10 flex flex-col w-full h-full pointer-events-none">
          {/* Top: Fleet Status Bar */}
          <div className="pointer-events-auto">
            <FleetStatusBar />
          </div>

          {/* Middle: side panels over globe */}
          <div className="flex flex-1 min-h-0">
            {/* Left: Mission Panel + Log — hidden by default, toggle with M/E keys */}
            {(missionPanelOpen || logPanelOpen) && (
              <div
                className="flex flex-col pointer-events-auto bg-[var(--bg-panel)]/95 backdrop-blur-sm border-r border-[var(--border)]"
                style={{ width: 320, maxWidth: '40vw' }}
              >
                {missionPanelOpen && (
                  <div className="flex-shrink-0 overflow-y-auto" style={{ maxHeight: logPanelOpen ? '45%' : '100%' }}>
                    <MissionPanel />
                  </div>
                )}
                {logPanelOpen && (
                  <div className="flex-1 min-h-0 overflow-hidden border-t border-[var(--border)]">
                    <LogPanel />
                  </div>
                )}
              </div>
            )}

            {/* Globe fills the center */}
            <div className="flex-1" />

            {/* Right: Diagnostics — slide-in when vessel selected */}
            {selectedVesselId && (
              <div
                className="pointer-events-auto bg-[var(--bg-panel)]/95 backdrop-blur-sm border-l border-[var(--border)] overflow-y-auto"
                style={{ width: 360, maxWidth: '40vw' }}
              >
                <DiagnosticsPanel />
              </div>
            )}
          </div>

          {/* Bottom: Timeline Bar */}
          <div className="pointer-events-auto">
            <TimelineBar />
          </div>
        </div>
      )}

      <ToastContainer />
      <CriticalAlertModal />

      {/* Tutorial — only for the demo mission */}
      {isDemo && <TutorialOverlay />}
    </div>
  )
}
