# Dark Marine CMS — Technical Documentation

## Overview

Fleet Command & Control System for autonomous Dark Marine USVs. Web-based POC with simulated data, 3D globe visualization, and mission planning.

**Stack:** Vite 8 + React 19 + TypeScript + CesiumJS + Resium + Zustand + Recharts + Tailwind CSS 4

**Live:** https://dark-marine-cms.vercel.app

---

## Architecture

```
src/
├── App.tsx                          # Root — 3 modes: selector, planning, simulation
├── main.tsx                         # Entry point
├── index.css                        # Theme variables + global styles
│
├── core/
│   ├── types/index.ts               # All TypeScript interfaces
│   ├── store/                       # Zustand stores (state management)
│   │   ├── fleetStore.ts            # Vessel positions, comm status, formations
│   │   ├── missionStore.ts          # Mission plan, playback, wizard state
│   │   ├── diagnosticsStore.ts      # Per-vessel metrics, alerts, history
│   │   ├── logStore.ts              # Event log entries + toast queue
│   │   └── uiStore.ts              # App mode, selection, panel visibility
│   └── simulation/                  # Simulation engine + config layers
│       ├── SimulationEngine.ts      # Main loop (rAF), coordinates everything
│       ├── PhysicsLayer.ts          # Formation offsets, loiter, RTB calculations
│       ├── DiagnosticsLayer.ts      # Metric value computation from rules
│       ├── EventReactions.ts        # How vessels react to scripted events
│       └── useSimulation.ts         # React hook to start/stop engine
│
├── cesium/                          # 3D globe (CesiumJS)
│   ├── CesiumGlobe.tsx             # Viewer setup, click handling, scene config
│   ├── CameraController.ts         # Camera states: idle rotation, fly-to, tracking
│   ├── VesselEntities.tsx          # Vessel points + labels on globe (Resium)
│   ├── FormationLines.tsx          # Lines between vessels (imperative Cesium API)
│   ├── RoutePolyline.tsx           # Mission route waypoints (Resium)
│   ├── ZoneLayer.tsx               # Tactical zone ellipse (Resium)
│   └── WizardOverlay.tsx           # Waypoints during mission creation (Resium)
│
└── modules/                         # UI components
    ├── fleet/
    │   ├── FleetStatusBar.tsx       # Top bar — vessel chips with mini-gauges
    │   ├── VesselCard.tsx           # Vessel card with metric bars
    │   └── RemoteControl.tsx        # RTB / Loiter / Rejoin / Autonomy buttons
    ├── mission/
    │   ├── MissionSelector.tsx      # Landing screen — load demo or create/import
    │   ├── MissionPanel.tsx         # Left panel — phases, progress, menu button
    │   ├── MissionWizard.tsx        # Mission creation (5 steps + export JSON)
    │   ├── TimelineBar.tsx          # Bottom bar — play/pause, speed, progress
    │   └── LogPanel.tsx             # Event log (below mission panel)
    ├── diagnostics/
    │   ├── DiagnosticsPanel.tsx     # Right panel — fleet grid or vessel detail
    │   └── TrendChart.tsx           # Sparkline chart (Recharts)
    ├── tutorial/
    │   └── TutorialOverlay.tsx      # Guided demo tooltips (demo mission only)
    └── ui/
        ├── ResizablePanel.tsx       # Drag-to-resize panel wrapper
        └── ToastContainer.tsx       # Toast notifications
```

---

## Data Flow

```
JSON configs ──► SimulationEngine.init()
                       │
                 ┌─────┴─────┐
                 │  rAF loop  │
                 │  (tick)    │
                 └─────┬─────┘
                       │ each frame:
          ┌────────────┼────────────┬──────────────┐
          ▼            ▼            ▼              ▼
    updatePhase   updatePositions  checkEvents  updateDiagnostics
          │            │            │              │
          ▼            ▼            ▼              ▼
     missionStore  fleetStore   EventReactions  diagnosticsStore
                                    │
                                    ▼
                               logStore (toasts)
                                    │
          ┌─────────────────────────┼──────────────┐
          ▼                         ▼              ▼
    React components          CesiumGlobe    ToastContainer
```

---

## JSON Configuration Files

### `public/data/mission-plan.json`
Complete mission scenario: phases, waypoints, formations, events.

```typescript
{
  id: string,
  name: string,
  area: { center: [lat, lon], radiusKm: number },
  assignedVessels: string[],
  leaderId: string,
  phases: [{
    id, name, startTime, endTime, formation, defaultSpeed,
    waypoints: [{ id, lat, lon, speed, label }]
  }],
  events: [{
    time: number,           // simulation seconds
    type: "fault" | "comms-degraded" | "comms-lost" | "comms-restored",
    vesselId: string | null,
    payload: { ... }
  }]
}
```

### `public/data/diagnostics-rules.json`
Metric definitions with drivers, thresholds, and cross-correlations.

Driver types:
- `speed-proportional` — value scales with vessel speed (RPM, temp, hull stress)
- `decay` — decreases over time (fuel, battery), with `startValue` and `ratePerSecond`
- `noise` — random around a center value (GPS accuracy, heading drift)
- `constant` — fixed value with noise (radar/sonar range)

Correlations: `{ sourceMetric, factor }` — adds `sourceValue * factor` to the metric.

### `public/data/vessel-physics.json`
Formation offsets, transition speeds, vessel physical parameters.

```typescript
{
  formations: {
    "wedge": { offsets: [{x, y}], transitionSpeed: 0.02 }
  },
  vesselDefaults: { maxSpeed, loiterRadius, loiterAngularSpeed, rtbSpeed },
  vesselOverrides: { "mothership": { maxSpeed: 28 } }
}
```

---

## Simulation Engine

### Position Calculation

**Leader:** Follows a timeline of waypoints interpolated by simulation time. Position is set directly from the timeline (temporal interpolation, not physical).

**Followers:** Positioned as an offset from the leader, rotated by the leader's smoothed heading. The offset lerps between values when formation changes — capped at the vessel's physical max speed (knots → meters/sec → degrees/frame via `deltaSec`).

**Rejoin after loiter/RTB:** A `rejoinDelta` (lat/lon difference from formation slot) decays toward 0 at the vessel's max speed. No teleportation.

### Heading Smoothing

The leader's heading is smoothed via shortest-angle lerp (0.08/frame) to prevent abrupt rotation at waypoint junctions. All follower offset rotations use this smoothed heading.

### Event Reactions (`EventReactions.ts`)

| Event | Reaction |
|---|---|
| Fault WARNING | Reduce speed, stay in formation |
| Fault CRITICAL (propulsion) | Dead in water — drift, HOTL, formation reconfigures |
| Fault CRITICAL (other) | Safety loiter, HOTL, formation reconfigures |
| Comm DEGRADED | Switch to HOTL, stay in formation |
| Comm LOST | Autonomous loiter, controls disabled |
| Comm RESTORED | Rejoin formation, HITL |

### Diagnostics Update

Each frame (with probability `updateRate`), metrics are recalculated:
1. Base value from driver (speed-proportional, decay, noise, constant)
2. Gaussian noise applied
3. Cross-correlations applied (e.g. RPM affects temperature)
4. Status determined from thresholds (nominal/warning/critical)

Decay metrics track state per vessel×metric to prevent reset.

---

## Camera Controller (`CameraController.ts`)

State machine with 3 modes:
- **`rotate`** — Idle globe spin for the mission selector background
- **`flying`** — One-shot `flyToBoundingSphere` (intro zoom to mission area)
- **`track`** — Per-frame `lookAt` on fleet center or selected vessel. User zoom/rotate preserved natively by Cesium's lookAt constraint system.

Transition: `rotate → flying → track`. The `fly` unlocks lookAt before flying, then re-enters tracking on complete.

---

## Formation Lines (`FormationLines.tsx`)

Uses Cesium's imperative API with `CallbackProperty` (not Resium components) so positions update every frame without React re-renders. Materials are stable constants — no per-render allocation.

---

## Tutorial (`TutorialOverlay.tsx`)

Standalone layer — reads store state, writes only `playbackState`. 16 steps triggered by simulation time or user actions. Pauses simulation at each step (except `waitForAction: 'play'`). Only active for the demo mission (`plan.id === 'mission-trident-shield'`).

---

## Build & Deploy

```bash
npm run dev          # Development server
npm run build        # Production build (tsc + vite)
vercel deploy --prod # Deploy to Vercel
```

No backend, no persistence, no authentication. All state lives in memory.
