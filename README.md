# Dark Marine CMS — User Guide

## What is Dark Marine CMS?

A fleet command and control system for autonomous naval vessels (Dark Marines). The operator monitors the fleet on a 3D globe, tracks mission progress, diagnoses system health, and can intervene when incidents occur.

This is a POC with simulated data — no real vessels or backend.

---

## Getting Started

Open https://dark-marine-cms.vercel.app

### Mission Selector

The landing screen presents three options:

- **Operation Trident Shield (DEMO)** — A pre-built scenario in the Strait of Hormuz with scripted events. Includes a guided tutorial.
- **Create New Mission** — Opens the mission wizard to plan a custom mission.
- **Import Mission JSON** — Load a previously exported mission file.

---

## The Demo Mission

Click "Operation Trident Shield" to load the demo. A guided tutorial walks you through every feature.

### Mission Phases

| Phase | Formation | Speed | What happens |
|---|---|---|---|
| Assembly | Line Abreast | 18 kn | Fleet forms up at the rally point |
| High-Speed Transit | Wedge | 26 kn | Fast transit through the strait |
| Secure Area | Diamond | 22 kn | Systematic sweep of the objective area |
| Persistent Patrol | Circle | 12 kn | Continuous surveillance coverage |
| Return to Base | Line Abreast | 28 kn | Fleet returns to the rally point |

### Scripted Events

| Time | Event |
|---|---|
| T+01:00 | Engine temperature warning on DM-03 |
| T+02:30 | Communications degraded on DM-02 (SATCOM backup) |
| T+03:10 | Critical engine failure on DM-03 (dead in water) |
| T+04:40 | Communications lost with DM-04 (autonomous loiter) |
| T+05:30 | Communications restored on DM-04 |
| T+05:50 | Communications restored on DM-02 |

---

## Interface Layout

```
┌──────────────────────────────────────────────────────────────┐
│  FLEET STATUS BAR — vessel chips with comm status + gauges    │
├────────────┬─────────────────────────────────┬───────────────┤
│ MISSION    │                                 │ DIAGNOSTICS   │
│ PANEL      │         3D GLOBE                │ PANEL         │
│ + LOG      │                                 │               │
├────────────┴─────────────────────────────────┴───────────────┤
│  TIMELINE BAR — play/pause, speed, progress, tracking        │
└──────────────────────────────────────────────────────────────┘
```

Both side panels are resizable — drag the inner edge.

---

## Controls

### Playback (Bottom Bar)

| Control | Action |
|---|---|
| **▶ / ⏸** | Play / Pause simulation |
| **⏹ / ↻** | Stop (resets to T+00:00) or Restart when mission is complete |
| **1x 2x 4x 10x 30x** | Simulation speed multiplier |
| **◎ TRACKING / ○ FREE CAM** | Toggle automatic fleet camera tracking |
| **Progress bar** | Shows mission completion |
| **T+MM:SS** | Current simulation time |

### Globe Navigation

| Action | How |
|---|---|
| Zoom | Scroll wheel |
| Rotate | Right-click drag |
| Pan | Left-click drag (in FREE CAM mode) |
| Select vessel | Left-click on a vessel point |
| Deselect | Left-click on empty space |

### Fleet Status Bar (Top)

Click any vessel chip to select it. The comm status dot shows:
- **Green** — Active communication
- **Orange** — Degraded (SATCOM backup)
- **Red/Gray** — Communication lost

### Mission Panel (Left)

Shows the current mission phases with the active phase highlighted. The progress bar shows overall completion. Click **← MENU** to return to the mission selector.

### Event Log (Left, below Mission)

Chronological log of all events: phase changes, incidents, operator commands. Auto-scrolls to the latest entry.

### Diagnostics Panel (Right)

**Fleet Overview** (nothing selected): Grid of vessel cards with mini metric bars for RPM, Temperature, Fuel, Battery.

**Vessel Detail** (vessel selected): Click a vessel to see:
- Large metric gauges with values
- System status grid (Propulsion, Electrical, Navigation, Sensors, Hull)
- Alert feed
- Trend sparklines (RPM, Temp, Fuel, Battery with tooltip on hover)

Click **← FLEET** to return to the overview.

### Remote Control (Right, when USV selected)

Available for Dark Marine USVs (not the mothership):

| Button | Action |
|---|---|
| **RTB** | Return to base (navigates to rally point) |
| **LOITER** | Circle in place at low speed |
| **REJOIN** | Navigate back to formation slot at max speed |
| **HITL / HOTL** | Toggle Human In/On The Loop autonomy mode |

All controls are **disabled** when communications are lost.

---

## Event Reactions

When incidents occur, vessels react automatically:

| Incident | Vessel Behavior |
|---|---|
| **Warning fault** | Reduces speed, stays in formation |
| **Critical engine failure** | Dead in water — drifts, cannot maneuver |
| **Critical system failure** (non-propulsion) | Safety loiter pattern |
| **Comm degraded** | Switches to HOTL (autonomous with latency) |
| **Comm lost** | Autonomous loiter, controls disabled |
| **Comm restored** | Rejoins formation at max speed |

When a vessel drops out, the remaining vessels automatically reconfigure the formation.

---

## Mission Wizard

Click **Create New Mission** from the selector.

### Step 1: Mission
Name and description.

### Step 2: Fleet
Select which vessels to include and designate the formation leader.

### Step 3: Phases
The main step. For each phase:
- **Name** — e.g. "Transit", "Patrol"
- **Formation** — Line Abreast, Wedge, Diamond, Circle Patrol
- **Speed** — Default speed in knots
- **Waypoints** — Click on the globe to add points. Each phase has its own waypoints shown in a distinct color.

Click a phase card to select it, then click the globe. Phases are connected by dashed white lines.

Click **+ ADD PHASE** for additional phases.

### Step 4: Simulation (Optional)
Add scripted incidents for testing:
- System Fault (warning or critical, select the affected system)
- Comm Degraded / Lost / Restored

Each event has a target vessel and trigger time.

### Step 5: Launch
Review summary. Two options:
- **▶ LAUNCH** — Start the simulation immediately
- **↓ JSON** — Export the mission as a JSON file (for sharing or reimporting)

---

## Mission JSON Format

Missions are self-contained JSON files. You can export from the wizard, edit manually, and reimport. The format includes phases (with waypoints and formations), events, fleet composition, and the area of operations.

The area of operations is auto-calculated from the waypoint bounding box when creating via the wizard.

---

## Toast Notifications

Incidents trigger toast notifications that appear to the left of the diagnostics panel. They auto-dismiss after 5 seconds or can be closed manually. Info-level logs (phase changes, mission start/stop) appear only in the event log, not as toasts.

---

## Keyboard Shortcuts

None — all interaction is mouse-based.

---

## Technical Notes

- No backend, no persistence — all state lives in browser memory
- Cesium Ion token required for satellite imagery (optional — globe works without it, just dark green)
- Set `VITE_CESIUM_TOKEN=your_token` in a `.env` file at the project root
- Tested in Chrome and Safari
