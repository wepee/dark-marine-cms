// Runtime vessel state (used by stores)
export interface VesselState {
  id: string;
  position: { lat: number; lon: number; elevation?: number };
  heading: number; // degrees
  speed: number; // knots
  mission: "formation" | "rtb" | "loiter" | "independent";
  autonomyMode: "HITL" | "HOTL"; // Human In/On The Loop
  commStatus: "active" | "degraded" | "lost";
  commQuality: number; // 0-1
}

// Mission types
export type FormationType =
  | "duck"
  | "echelon"
  | "diamond"
  | "circle-patrol";

export interface Waypoint {
  lat: number;
  lon: number;
  speed: number; // knots
  elevation?: number; // meters (negative = underwater)
}

export interface ElevationSample {
  lat: number;
  lon: number;
  elevation: number; // meters (negative = underwater)
  distance: number; // meters from route start
}

export interface MissionPhase {
  id: string;
  name: string;
  startTime: number; // simulation seconds
  waypoints: Waypoint[];
  formation: FormationType;
}

export interface MissionPlan {
  id: string;
  name: string;
  description: string;
  area: { center: [number, number]; radiusKm: number };
  assignedVessels: string[];
  leaderId: string;
  phases: MissionPhase[];
}

// Diagnostics types
export interface DiagnosticMetricDef {
  id: string;
  category: string;
  label: string;
  unit: string;
  nominal: { min: number; max: number };
  warning: { min: number; max: number };
  critical: { min: number; max: number };
  driver: string;
}

export interface DiagnosticReading {
  metricId: string;
  value: number;
  status: "nominal" | "warning" | "critical";
  timestamp: number;
}

export interface VesselDiagnostics {
  vesselId: string;
  readings: Record<string, DiagnosticReading>;
  alerts: Alert[];
  history: Record<string, { time: number; value: number }[]>;
}

export interface Alert {
  id: string;
  vesselId: string;
  metricId: string;
  severity: "info" | "warning" | "critical";
  message: string;
  timestamp: number;
  acknowledged: boolean;
}

// Events
export interface ScriptedEvent {
  time: number;
  type: string;
  target: string;
  payload: Record<string, any>;
}

// Simulation
export type PlaybackState = "stopped" | "playing" | "paused";
export type PlaybackSpeed = 1 | 2 | 4 | 10 | 30;
