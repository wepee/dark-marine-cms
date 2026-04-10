import type {
  MissionPlan,
  VesselState,
  ScriptedEvent,
} from '../types'
import { useFleetStore } from '../store/fleetStore'
import { useMissionStore } from '../store/missionStore'
import { useDiagnosticsStore } from '../store/diagnosticsStore'
import { useLogStore } from '../store/logStore'
import {
  type VesselPhysicsConfig,
  getFormation,
  getVesselParam,
  computeFormationPosition,
  computeLoiterPosition,
  computeRtbStep,
} from './PhysicsLayer'
import { terrainService } from '../../cesium/terrainService'
import {
  type DiagnosticsConfig,
  type MetricRule,
  computeMetricValue,
  getMetricStatus,
} from './DiagnosticsLayer'
import { handleScriptedEvent, type ReactionContext } from './EventReactions'

// ── Waypoint timeline (unchanged) ──

interface TimedWaypoint {
  lat: number; lon: number; speed: number; time: number
}

function buildWaypointTimeline(plan: MissionPlan): TimedWaypoint[] {
  const allWps: { lat: number; lon: number; speed: number }[] = []
  for (let p = 0; p < plan.phases.length; p++) {
    const wps = plan.phases[p].waypoints
    for (let w = 0; w < wps.length; w++) {
      // Only deduplicate the junction: last WP of prev phase vs first WP of this phase
      if (w === 0 && allWps.length > 0) {
        const prev = allWps[allWps.length - 1]
        if (Math.abs(prev.lat - wps[w].lat) < 0.0001 && Math.abs(prev.lon - wps[w].lon) < 0.0001) continue
      }
      allWps.push({ lat: wps[w].lat, lon: wps[w].lon, speed: wps[w].speed })
    }
  }
  if (allWps.length === 0) return []

  const distances: number[] = [0]
  for (let i = 1; i < allWps.length; i++) {
    const dLat = allWps[i].lat - allWps[i - 1].lat
    const dLon = allWps[i].lon - allWps[i - 1].lon
    distances.push(distances[i - 1] + Math.sqrt(dLat * dLat + dLon * dLon))
  }
  const totalDist = distances[distances.length - 1]
  const lastPhase = plan.phases[plan.phases.length - 1]
  const totalDuration = (lastPhase as any).endTime ?? lastPhase.startTime + 300

  return allWps.map((wp, i) => ({
    lat: wp.lat, lon: wp.lon, speed: wp.speed,
    time: totalDist > 0 ? (distances[i] / totalDist) * totalDuration : 0,
  }))
}

function interpolateTimeline(timeline: TimedWaypoint[], time: number) {
  if (timeline.length === 0) return { lat: 0, lon: 0, heading: 0, speed: 0 }
  if (timeline.length === 1) return { lat: timeline[0].lat, lon: timeline[0].lon, heading: 0, speed: timeline[0].speed }

  if (time <= timeline[0].time) {
    const h = Math.atan2(timeline[1].lon - timeline[0].lon, timeline[1].lat - timeline[0].lat) * 180 / Math.PI
    return { lat: timeline[0].lat, lon: timeline[0].lon, heading: h, speed: timeline[0].speed }
  }
  if (time >= timeline[timeline.length - 1].time) {
    const last = timeline[timeline.length - 1], prev = timeline[timeline.length - 2]
    const h = Math.atan2(last.lon - prev.lon, last.lat - prev.lat) * 180 / Math.PI
    return { lat: last.lat, lon: last.lon, heading: h, speed: last.speed }
  }

  for (let i = 0; i < timeline.length - 1; i++) {
    const a = timeline[i], b = timeline[i + 1]
    if (time >= a.time && time <= b.time) {
      const t = b.time > a.time ? (time - a.time) / (b.time - a.time) : 0
      return {
        lat: a.lat + (b.lat - a.lat) * t,
        lon: a.lon + (b.lon - a.lon) * t,
        speed: a.speed + (b.speed - a.speed) * t,
        heading: Math.atan2(b.lon - a.lon, b.lat - a.lat) * 180 / Math.PI,
      }
    }
  }
  const last = timeline[timeline.length - 1]
  return { lat: last.lat, lon: last.lon, heading: 0, speed: last.speed }
}

// ── Engine ──

export class SimulationEngine {
  private rafId: number | null = null
  private lastTimestamp = 0
  private plan: MissionPlan | null = null
  private waypointTimeline: TimedWaypoint[] = []
  private events: ScriptedEvent[] = []
  private firedEvents = new Set<number>()
  private vesselOverrides = new Map<string, Partial<VesselState>>()
  private currentOffsets = new Map<string, { x: number; y: number }>()
  private loiterCenters = new Map<string, { lat: number; lon: number }>()
  // Position offset from formation slot — decays to 0 during rejoin
  private rejoinDelta = new Map<string, { dLat: number; dLon: number }>()
  private smoothHeading = 0
  private leaderPos = { lat: 0, lon: 0 }
  private missionEnded = false
  private deltaSec = 0 // simulation seconds elapsed since last frame — used by all movement code
  // Config layers (loaded from JSON)
  private physics: VesselPhysicsConfig | null = null
  private diagConfig: DiagnosticsConfig | null = null
  private diagRules: MetricRule[] = []
  // Decay tracking per vessel×metric
  private decayState = new Map<string, number>()
  // Throttled elevation sampling
  private lastElevationSample = 0
  private elevationPending = false

  async init(plan: MissionPlan) {
    this.plan = plan
    this.waypointTimeline = buildWaypointTimeline(plan)
    this.events = (plan as any).events ?? []
    this.firedEvents.clear()
    this.vesselOverrides.clear()
    this.currentOffsets.clear()
    this.loiterCenters.clear()
    this.rejoinDelta.clear()
    this.decayState.clear()
    this.missionEnded = false
    this.smoothHeading = 0

    // Load config layers
    const [physicsJson, diagJson] = await Promise.all([
      fetch('/data/vessel-physics.json').then(r => r.json()).catch(() => null),
      fetch('/data/diagnostics-rules.json').then(r => r.json()).catch(() => null),
    ])
    this.physics = physicsJson as VesselPhysicsConfig
    this.diagConfig = diagJson as DiagnosticsConfig
    this.diagRules = this.diagConfig?.metrics ?? []

    // Init stores
    const fleetStore = useFleetStore.getState()
    fleetStore.initVessels(plan.assignedVessels)
    fleetStore.setFormation(plan.phases[0]?.formation ?? 'duck')

    const diagStore = useDiagnosticsStore.getState()
    diagStore.initDiagnostics(plan.assignedVessels, this.diagRules.map(r => ({
      id: r.id, category: r.category as any, label: r.label, unit: r.unit,
      nominal: r.nominal, warning: r.warning, critical: r.critical, driver: r.driver.type as any,
    })))

    // Set correct initial values for all metrics
    for (const vid of plan.assignedVessels) {
      for (const rule of this.diagRules) {
        const mid = (rule.nominal.min + rule.nominal.max) / 2
        let initValue = mid
        if (rule.driver.type === 'decay') {
          initValue = rule.driver.startValue ?? mid
          this.decayState.set(`${vid}:${rule.id}`, initValue)
        } else if (rule.driver.type === 'constant') {
          initValue = rule.driver.value ?? mid
        } else if (rule.driver.type === 'noise') {
          initValue = rule.driver.center ?? mid
        } else if (rule.driver.type === 'speed-proportional') {
          // At rest (speed 0), use baseRatio * midpoint
          initValue = mid * (rule.driver.baseRatio ?? 0.5)
        }
        diagStore.updateReading(vid, rule.id, initValue, 'nominal', 0)
      }
    }

    useMissionStore.getState().setPlan(plan)
    useMissionStore.getState().setSimulationTime(0)
    useMissionStore.getState().setCurrentPhaseIndex(0)

    // Position leader at first waypoint, followers at formation slots with correct heading
    const firstWp = this.waypointTimeline[0]
    const secondWp = this.waypointTimeline[1]
    if (firstWp && this.physics) {
      // Compute initial heading from first to second waypoint
      const initHeading = secondWp
        ? Math.atan2(secondWp.lon - firstWp.lon, secondWp.lat - firstWp.lat) * 180 / Math.PI
        : 0
      const formationCfg = getFormation(this.physics, plan.phases[0]?.formation ?? 'duck')
      const startPositions: Record<string, { lat: number; lon: number; heading: number; speed: number }> = {}
      startPositions[plan.leaderId] = { lat: firstWp.lat, lon: firstWp.lon, heading: initHeading, speed: 0 }
      this.leaderPos = { lat: firstWp.lat, lon: firstWp.lon }
      const followers = plan.assignedVessels.filter(id => id !== plan.leaderId)
      followers.forEach((vid, i) => {
        const off = formationCfg.offsets[i] ?? { x: 0, y: 0 }
        const pos = computeFormationPosition(firstWp.lat, firstWp.lon, initHeading, off)
        startPositions[vid] = { lat: pos.lat, lon: pos.lon, heading: initHeading, speed: 0 }
        this.currentOffsets.set(vid, { x: off.x, y: off.y })
      })
      fleetStore.setAllPositions(startPositions)
      this.smoothHeading = initHeading
    } else {
      this.smoothHeading = 0
    }
    this.deltaSec = 0

    useLogStore.getState().addEntry({
      id: `l-init-${Date.now()}`, timestamp: 0, severity: 'info', vesselId: null,
      message: `Mission "${plan.name}" loaded — ${plan.phases.length} phases, ${plan.assignedVessels.length} vessels`,
    }, true)
  }

  start() {
    if (this.rafId !== null) return
    this.lastTimestamp = performance.now()

    if (this.plan) {
      const t = useMissionStore.getState().simulationTime
      useLogStore.getState().addEntry({
        id: `l-start-${Date.now()}`, timestamp: t, severity: 'info', vesselId: null,
        message: `Simulation started — ${this.plan.phases[0]?.name ?? 'Phase 1'} begins`,
      }, true)
    }

    this.tick(this.lastTimestamp)
  }

  stop() {
    if (this.rafId !== null) { cancelAnimationFrame(this.rafId); this.rafId = null }
  }

  private tick = (timestamp: number) => {
    const ms = useMissionStore.getState()
    if (ms.playbackState !== 'playing') {
      this.lastTimestamp = timestamp
      this.rafId = requestAnimationFrame(this.tick)
      return
    }

    const delta = Math.min(timestamp - this.lastTimestamp, 100)
    this.lastTimestamp = timestamp
    this.deltaSec = (delta / 1000) * ms.playbackSpeed
    const deltaSec = this.deltaSec
    const totalDuration = this.getMissionDuration()
    const newTime = Math.min(ms.simulationTime + deltaSec, totalDuration)
    ms.setSimulationTime(newTime)

    // Check if mission is complete: all vessels are effectively stopped
    if (newTime >= totalDuration && !this.missionEnded) {
      const fs = useFleetStore.getState()
      const allStopped = Object.values(fs.vessels).every(
        (v) => !v || v.speed < 1
      )
      if (allStopped) {
        this.missionEnded = true
        ms.setPlaybackState('paused')
        useLogStore.getState().addEntry({
          id: `l-end-${Date.now()}`, timestamp: newTime, severity: 'info', vesselId: null,
          message: 'Mission complete — all vessels stationary',
        })
      }
    }

    if (this.plan) {
      this.updatePhase(newTime)
      this.updatePositions(newTime)
      this.checkEvents(newTime)
      this.updateDiagnostics(newTime)
      this.updateElevations(newTime)
    }

    this.rafId = requestAnimationFrame(this.tick)
  }

  private updatePhase(time: number) {
    if (!this.plan) return
    const ms = useMissionStore.getState()
    const fs = useFleetStore.getState()
    for (let i = this.plan.phases.length - 1; i >= 0; i--) {
      if (time >= this.plan.phases[i].startTime) {
        if (ms.currentPhaseIndex !== i) {
          const phase = this.plan.phases[i]
          ms.setCurrentPhaseIndex(i)
          fs.setFormation(phase.formation)
          useLogStore.getState().addEntry({
            id: `l-phase-${i}-${Date.now()}`, timestamp: time, severity: 'info', vesselId: null,
            message: `Phase ${i + 1}/${this.plan.phases.length}: ${phase.name} — formation ${phase.formation}`,
          }, true)
        }
        break
      }
    }
  }

  private updatePositions(time: number) {
    if (!this.plan || !this.physics) return
    const fs = useFleetStore.getState()
    const leader = interpolateTimeline(this.waypointTimeline, time)

    // Smooth the leader heading to avoid abrupt rotation at waypoint junctions
    // Use shortest-angle lerp to handle wrapping (e.g. 350° → 10°)
    let dh = leader.heading - this.smoothHeading
    if (dh > 180) dh -= 360
    if (dh < -180) dh += 360
    this.smoothHeading += dh * 0.08
    const heading = this.smoothHeading

    const positions: Record<string, { lat: number; lon: number; heading: number; speed: number }> = {}
    const formationCfg = getFormation(this.physics, fs.activeFormation)
    const followers = this.plan.assignedVessels.filter(id => id !== this.plan!.leaderId)

    // Leader follows the timeline directly — no physical capping
    const leaderMaxSpeed = getVesselParam(this.physics, this.plan.leaderId, 'maxSpeed')
    const leaderSpeed = Math.min(leader.speed, leaderMaxSpeed)
    this.leaderPos.lat = leader.lat
    this.leaderPos.lon = leader.lon
    positions[this.plan.leaderId] = { lat: leader.lat, lon: leader.lon, heading, speed: leaderSpeed }

    followers.forEach((vid, i) => {
      const override = this.vesselOverrides.get(vid)
      const current = fs.vessels[vid]

      // Dead in water — drift slowly with current, no maneuver capability
      if (override?.mission === 'independent' && current?.position) {
        const dt = this.deltaSec
        positions[vid] = {
          lat: current.position.lat + Math.sin(time * 0.01) * 0.000001 * dt,
          lon: current.position.lon + 0.0000005 * dt, // slight eastward drift
          heading: current.heading + Math.sin(time * 0.05) * 0.1 * dt,
          speed: 0,
        }
        return
      }

      // Safety loiter — vessel circles around a fixed point at low speed
      if (override?.mission === 'loiter' && current?.position) {
        // Capture center once when entering loiter
        if (!this.loiterCenters.has(vid)) {
          this.loiterCenters.set(vid, { lat: current.position.lat, lon: current.position.lon })
        }
        const center = this.loiterCenters.get(vid)!
        const loiter = computeLoiterPosition(
          center.lat, center.lon, time,
          getVesselParam(this.physics!, vid, 'loiterRadius'),
          getVesselParam(this.physics!, vid, 'loiterAngularSpeed'),
        )
        positions[vid] = { ...loiter, speed: 3 }
        return
      }

      if (override?.mission === 'rtb' && current?.position) {
        const firstWp = this.waypointTimeline[0]
        const rtbSpeed = getVesselParam(this.physics!, vid, 'rtbSpeed')
        const rtbStep = rtbSpeed * 0.000005 * this.deltaSec
        const rtb = computeRtbStep(
          current.position.lat, current.position.lon,
          firstWp?.lat ?? 0, firstWp?.lon ?? 0,
          getVesselParam(this.physics!, vid, 'rtbArrivalThreshold'),
          rtbStep,
        )
        if (!rtb.arrived) {
          positions[vid] = { lat: rtb.lat, lon: rtb.lon, heading: rtb.heading, speed: rtbSpeed }
        }
        return
      }

      // Move offset toward target, capped at vessel max speed (in meters/sec)
      const targetOff = formationCfg.offsets[i] ?? { x: 0, y: 0 }
      let smooth = this.currentOffsets.get(vid)
      if (!smooth) { smooth = { x: targetOff.x, y: targetOff.y }; this.currentOffsets.set(vid, smooth) }

      const dx = targetOff.x - smooth.x
      const dy = targetOff.y - smooth.y
      const offsetDist = Math.sqrt(dx * dx + dy * dy) // meters

      // maxSpeed knots → m/s: * 0.5144
      const maxSpd = this.physics ? getVesselParam(this.physics, vid, 'maxSpeed') : 40
      const maxStepMeters = maxSpd * 0.5144 * Math.max(this.deltaSec, 1 / 60)

      if (offsetDist <= maxStepMeters || offsetDist < 1) {
        // Can reach target this frame — snap
        smooth.x = targetOff.x
        smooth.y = targetOff.y
      } else {
        // Move at max speed toward target offset
        const ratio = maxStepMeters / offsetDist
        smooth.x += dx * ratio
        smooth.y += dy * ratio
      }

      const pos = computeFormationPosition(this.leaderPos.lat, this.leaderPos.lon, heading, smooth)

      // Apply rejoin delta (decays to 0 as vessel slides into formation)
      const delta = this.rejoinDelta.get(vid)
      if (delta) {
        const maxSpd2 = this.physics ? getVesselParam(this.physics, vid, 'maxSpeed') : 40
        const maxStepDeg = maxSpd2 * 0.000005 * Math.max(this.deltaSec, 1 / 60)
        const ddist = Math.sqrt(delta.dLat * delta.dLat + delta.dLon * delta.dLon)
        if (ddist <= maxStepDeg || ddist < 0.00001) {
          this.rejoinDelta.delete(vid)
        } else {
          const ratio = maxStepDeg / ddist
          delta.dLat -= delta.dLat * ratio
          delta.dLon -= delta.dLon * ratio
        }
        positions[vid] = {
          lat: pos.lat + (delta?.dLat ?? 0),
          lon: pos.lon + (delta?.dLon ?? 0),
          heading: delta ? (Math.atan2(pos.lon - (pos.lon + delta.dLon), pos.lat - (pos.lat + delta.dLat)) * 180 / Math.PI) : heading,
          speed: delta ? maxSpd2 : leaderSpeed,
        }
      } else {
        positions[vid] = { lat: pos.lat, lon: pos.lon, heading, speed: leaderSpeed }
      }
    })

    fs.setAllPositions(positions)
  }

  private checkEvents(time: number) {
    for (const event of this.events) {
      if (time >= event.time && !this.firedEvents.has(event.time)) {
        this.firedEvents.add(event.time)
        const target = (event as any).vesselId ?? event.target
        this.handleEvent({ ...event, target })
      }
    }
  }

  private reactionCtx: ReactionContext = {
    setOverride: (vid, mission) => this.vesselOverrides.set(vid, { mission }),
    clearOverride: (vid) => {
      // Calculate rejoin delta: vessel's current position minus where its formation slot is
      const vessel = useFleetStore.getState().vessels[vid]
      if (vessel?.position && this.plan && this.physics) {
        const fs = useFleetStore.getState()
        const followers = this.plan.assignedVessels.filter(id => id !== this.plan!.leaderId)
        const idx = followers.indexOf(vid)
        const formationCfg = getFormation(this.physics, fs.activeFormation)
        const off = formationCfg.offsets[idx] ?? { x: 0, y: 0 }
        const slot = computeFormationPosition(this.leaderPos.lat, this.leaderPos.lon, this.smoothHeading, off)
        this.rejoinDelta.set(vid, {
          dLat: vessel.position.lat - slot.lat,
          dLon: vessel.position.lon - slot.lon,
        })
      }
      this.vesselOverrides.delete(vid)
      this.loiterCenters.delete(vid)
    },
    redistributeFormation: (_vid, time) => {
      if (!this.plan) return
      const active = this.plan.assignedVessels
        .filter(id => id !== this.plan!.leaderId && !this.vesselOverrides.has(id))
      useLogStore.getState().addEntry({
        id: `l-reconfig-${Date.now()}`, timestamp: time, severity: 'info', vesselId: null,
        message: `Formation reconfiguring — ${active.length} vessels remaining`,
      })
      // DON'T delete offsets — let them lerp smoothly to new slots
    },
  }

  /** Delegate event handling to EventReactions module */
  private handleEvent(event: ScriptedEvent) {
    handleScriptedEvent(event, this.reactionCtx)
  }

  private updateDiagnostics(time: number) {
    if (!this.plan || !this.diagConfig) return
    const fs = useFleetStore.getState()
    const ds = useDiagnosticsStore.getState()

    for (const vid of this.plan.assignedVessels) {
      const vessel = fs.vessels[vid]
      if (!vessel) continue

      // Build current readings map for correlations
      const currentReadings: Record<string, number> = {}
      const vd = ds.vesselDiagnostics[vid]
      if (vd) {
        for (const [k, r] of Object.entries(vd.readings)) { currentReadings[k] = r.value }
      }

      for (const rule of this.diagRules) {
        const existing = vd?.readings[rule.id]
        if (existing && existing.status === 'critical') continue // don't overwrite faults

        let value: number
        if (rule.driver.type === 'decay') {
          // Track decay state per vessel×metric
          const key = `${vid}:${rule.id}`
          let current = this.decayState.get(key) ?? rule.driver.startValue ?? 95
          const rate = rule.driver.ratePerSecond ?? 0.01
          const speedMult = 1 + ((rule.driver.speedMultiplier ?? 1) - 1) * (vessel.speed / (rule.driver.refSpeed ?? 15))
          current -= rate * speedMult * (1 / 60) // per-frame decay
          this.decayState.set(key, current)
          value = current + (Math.random() - 0.5) * (rule.driver.noise ?? 0.001) * current
        } else {
          value = computeMetricValue(rule, vessel.speed, time, currentReadings)
        }

        value = Math.max(0, value)
        const status = getMetricStatus(value, rule)

        if (Math.random() < (this.diagConfig.updateRate ?? 0.03)) {
          ds.updateReading(vid, rule.id, value, status, time)
        }
      }
    }
  }

  private updateElevations(time: number) {
    // Throttle: every 2 seconds of simulation time, non-blocking
    if (time - this.lastElevationSample < 2 || this.elevationPending || !this.plan) return
    if (!terrainService.isReady()) return

    this.lastElevationSample = time
    this.elevationPending = true

    const fs = useFleetStore.getState()
    const vesselIds = this.plan.assignedVessels
    const positions = vesselIds.map((id) => {
      const v = fs.vessels[id]
      return v ? { lat: v.position.lat, lon: v.position.lon } : { lat: 0, lon: 0 }
    })

    terrainService.sampleElevations(positions).then((elevations) => {
      this.elevationPending = false
      const fs2 = useFleetStore.getState()
      for (let i = 0; i < vesselIds.length; i++) {
        const elev = elevations[i]
        if (elev !== null) {
          const vessel = fs2.vessels[vesselIds[i]]
          if (vessel && vessel.position.elevation !== elev) {
            fs2.setVesselState(vesselIds[i], {
              position: { ...vessel.position, elevation: elev },
            })
          }
        }
      }
    })
  }

  private getMissionDuration(): number {
    if (!this.plan || this.plan.phases.length === 0) return 900
    const last = this.plan.phases[this.plan.phases.length - 1]
    return (last as any).endTime ?? last.startTime + 300
  }

  setVesselMission(vid: string, mission: VesselState['mission']) {
    if (mission === 'formation') {
      // Rejoin: calculate delta between current position and formation slot
      const vessel = useFleetStore.getState().vessels[vid]
      if (vessel?.position && this.plan && this.physics) {
        const fs = useFleetStore.getState()
        const followers = this.plan.assignedVessels.filter(id => id !== this.plan!.leaderId)
        const idx = followers.indexOf(vid)
        const formationCfg = getFormation(this.physics, fs.activeFormation)
        const off = formationCfg.offsets[idx] ?? { x: 0, y: 0 }
        const slot = computeFormationPosition(this.leaderPos.lat, this.leaderPos.lon, this.smoothHeading, off)
        this.rejoinDelta.set(vid, {
          dLat: vessel.position.lat - slot.lat,
          dLon: vessel.position.lon - slot.lon,
        })
      }
      this.vesselOverrides.delete(vid)
      this.loiterCenters.delete(vid)
    } else {
      this.vesselOverrides.set(vid, { mission })
    }
    useFleetStore.getState().setVesselState(vid, { mission })
    const t = useMissionStore.getState().simulationTime
    const labels: Record<string, string> = { rtb: 'Return To Base', loiter: 'Loiter', formation: 'Rejoin Formation', independent: 'Independent' }
    useLogStore.getState().addEntry({
      id: `l-cmd-${Date.now()}-${vid}`, timestamp: t, severity: 'info', vesselId: vid,
      message: `${vid.toUpperCase()} — Operator command: ${labels[mission] ?? mission}`,
    })
  }

  setVesselAutonomy(vid: string, mode: VesselState['autonomyMode']) {
    useFleetStore.getState().setVesselState(vid, { autonomyMode: mode })
    const t = useMissionStore.getState().simulationTime
    useLogStore.getState().addEntry({
      id: `l-auto-${Date.now()}-${vid}`, timestamp: t, severity: 'info', vesselId: vid,
      message: `${vid.toUpperCase()} — Autonomy mode set to ${mode}`,
    })
  }
}

export const simulationEngine = new SimulationEngine()
