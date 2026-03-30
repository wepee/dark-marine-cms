import { useEffect } from 'react'
import { simulationEngine } from './SimulationEngine'
import { useMissionStore } from '../store/missionStore'
import { useUIStore } from '../store/uiStore'

export function useSimulation() {
  const playbackState = useMissionStore((s) => s.playbackState)
  const appMode = useUIStore((s) => s.appMode)

  useEffect(() => {
    if (playbackState === 'playing' && appMode === 'simulation') {
      simulationEngine.start()
    }
  }, [playbackState, appMode])

  useEffect(() => {
    return () => { simulationEngine.stop() }
  }, [])
}
