/**
 * Event Reactions Layer
 *
 * Defines how the simulation reacts to scripted events.
 * This is the single source of truth for vessel behavior when incidents occur.
 *
 * ## Fault Events
 *
 * WARNING severity:
 *   - Vessel reduces speed to 5 kn to lower system load
 *   - Stays in formation (degraded performance)
 *   - Remains in HITL mode (operator still in control)
 *
 * CRITICAL severity — propulsion system (engine.rpm, engine.temp, fuel.level):
 *   - Vessel is DEAD IN WATER — no maneuver capability
 *   - Switches to HOTL mode (autonomous, no operator control needed)
 *   - Drifts with current (no loiter, can't turn)
 *   - Formation reconfigures: remaining vessels close the gap
 *
 * CRITICAL severity — non-propulsion system (radar, generator, hull, battery):
 *   - Vessel enters SAFETY LOITER — circles in place at low speed
 *   - Switches to HOTL mode
 *   - Formation reconfigures
 *
 * ## Communication Events
 *
 * DEGRADED:
 *   - Vessel switches to HOTL mode (latency too high for HITL)
 *   - Stays in formation (can still receive waypoints)
 *   - Backup SATCOM channel active
 *
 * LOST:
 *   - Vessel enters autonomous LOITER
 *   - HOTL mode (pre-programmed safety behavior)
 *   - Operator controls DISABLED (no link)
 *   - Formation reconfigures
 *
 * RESTORED:
 *   - Vessel rejoins formation
 *   - Returns to HITL mode
 *   - Operator controls re-enabled
 */

import type { ScriptedEvent, FormationType, VesselState } from '../types'
import { useFleetStore } from '../store/fleetStore'
import { useDiagnosticsStore } from '../store/diagnosticsStore'
import { useMissionStore } from '../store/missionStore'
import { useLogStore } from '../store/logStore'
import { useAlertStore } from '../store/alertStore'
import { simulationEngine } from './SimulationEngine'

// Propulsion-related metrics — critical failure = dead in water
const PROPULSION_METRICS = new Set(['engine.rpm', 'engine.temp', 'fuel.level'])

export interface ReactionContext {
  /** Override vessel mission behavior (used by SimulationEngine.updatePositions) */
  setOverride: (vesselId: string, mission: VesselState['mission']) => void
  /** Remove override so vessel returns to formation */
  clearOverride: (vesselId: string) => void
  /** Force formation slot redistribution */
  redistributeFormation: (droppedVesselId: string, time: number) => void
}

export function handleScriptedEvent(event: ScriptedEvent, ctx: ReactionContext) {
  const fs = useFleetStore.getState()
  const ds = useDiagnosticsStore.getState()
  const t = useMissionStore.getState().simulationTime
  const log = useLogStore.getState()
  const vid = event.target

  switch (event.type) {
    case 'fault': {
      if (!vid) break
      const { metric, value, severity } = event.payload as { metric: string; value: number; severity: string }
      const sev = severity as 'warning' | 'critical'

      // Update diagnostics reading
      ds.updateReading(vid, metric, value, sev, t)
      ds.addAlert({ id: `a-${event.time}-${vid}`, vesselId: vid, metricId: metric, severity: sev,
        message: `${metric} ${severity}: ${value}`, timestamp: t, acknowledged: false })

      if (severity === 'warning') {
        // Reduce speed to lower load, stay in formation
        fs.setVesselState(vid, { speed: 5 })
        log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'warning', vesselId: vid,
          message: `WARNING: ${vid.toUpperCase()} — ${metric} anomaly, reducing speed` })

      } else if (severity === 'critical') {
        const alerts = useAlertStore.getState()
        if (PROPULSION_METRICS.has(metric)) {
          // Propulsion failure → dead in water (drift, no maneuver)
          fs.setVesselState(vid, { autonomyMode: 'HOTL', speed: 0 })
          ctx.setOverride(vid, 'independent')
          log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'critical', vesselId: vid,
            message: `CRITICAL: ${vid.toUpperCase()} — ${metric} failure, vessel dead in water` })
          // Push critical alert modal
          alerts.push({
            id: `ca-${event.time}-${vid}`,
            vesselId: vid,
            title: `${metric.toUpperCase()} FAILURE`,
            message: `${vid.toUpperCase()} is dead in water. Propulsion system failure. No maneuver capability.`,
            timestamp: t,
            actions: [
              { label: 'ACKNOWLEDGE', icon: '✓', variant: 'danger', action: () => {} },
            ],
          })
        } else {
          // Non-propulsion failure → safety loiter (can still maneuver)
          fs.setVesselState(vid, { autonomyMode: 'HOTL' })
          ctx.setOverride(vid, 'loiter')
          log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'critical', vesselId: vid,
            message: `CRITICAL: ${vid.toUpperCase()} — ${metric} failure, entering safety loiter` })
          // Push critical alert with action options
          alerts.push({
            id: `ca-${event.time}-${vid}`,
            vesselId: vid,
            title: `${metric.toUpperCase()} FAILURE`,
            message: `${vid.toUpperCase()} entering safety loiter. System ${metric} is critical.`,
            timestamp: t,
            actions: [
              { label: 'RTB NOW', icon: '⌂', variant: 'warning', action: () => {
                simulationEngine.setVesselMission(vid, 'rtb')
              }},
              { label: 'KEEP LOITER', icon: '⟳', variant: 'primary', action: () => {} },
            ],
          })
        }
        ctx.redistributeFormation(vid, t)
      }
      break
    }

    case 'comms-degraded': {
      if (!vid) break
      const quality = (event.payload as any).quality ?? 0.4
      fs.setCommStatus(vid, 'degraded', quality)
      // HOTL — operator can still send but latency too high for real-time control
      fs.setVesselState(vid, { autonomyMode: 'HOTL' })
      ds.addAlert({ id: `a-${event.time}-${vid}`, vesselId: vid, metricId: 'comm', severity: 'warning',
        message: 'Comm degraded — SATCOM backup, switched to HOTL', timestamp: t, acknowledged: false })
      log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'warning', vesselId: vid,
        message: `${vid.toUpperCase()} — Comm degraded, SATCOM backup, switched to HOTL` })
      break
    }

    case 'comms-lost': {
      if (!vid) break
      fs.setCommStatus(vid, 'lost', 0)
      // Full autonomous loiter — no commands can reach the vessel
      ctx.setOverride(vid, 'loiter')
      fs.setVesselState(vid, { mission: 'loiter', autonomyMode: 'HOTL' })
      ds.addAlert({ id: `a-${event.time}-${vid}`, vesselId: vid, metricId: 'comm', severity: 'critical',
        message: 'Communication lost — autonomous loiter', timestamp: t, acknowledged: false })
      log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'critical', vesselId: vid,
        message: `CRITICAL: ${vid.toUpperCase()} — Communication lost, autonomous loiter` })
      // Push critical alert modal
      useAlertStore.getState().push({
        id: `ca-comms-${event.time}-${vid}`,
        vesselId: vid,
        title: 'COMMUNICATION LOST',
        message: `${vid.toUpperCase()} — All communication links down. Vessel is in autonomous loiter. Controls disabled until comms restored.`,
        timestamp: t,
        actions: [
          { label: 'ACKNOWLEDGE', icon: '✓', variant: 'danger', action: () => {} },
        ],
      })
      ctx.redistributeFormation(vid, t)
      break
    }

    case 'comms-restored': {
      if (!vid) break
      fs.setCommStatus(vid, 'active', 1)
      ctx.clearOverride(vid)
      fs.setVesselState(vid, { mission: 'formation', autonomyMode: 'HITL' })
      ds.addAlert({ id: `a-${event.time}-${vid}`, vesselId: vid, metricId: 'comm', severity: 'info',
        message: 'Communication restored', timestamp: t, acknowledged: false })
      log.addEntry({ id: `l-${event.time}-${vid}`, timestamp: t, severity: 'info', vesselId: vid,
        message: `${vid.toUpperCase()} — Comm restored, rejoining formation` })
      break
    }

    case 'formation-change': {
      const { formation, reason } = event.payload as { formation: FormationType; reason?: string }
      fs.setFormation(formation)
      log.addEntry({ id: `l-${event.time}-f`, timestamp: t, severity: 'info', vesselId: null,
        message: `Formation → ${formation}${reason ? ` — ${reason}` : ''}` })
      break
    }
  }
}
