/**
 * Physics layer — interprets vessel-physics.json.
 * Pure functions, no state. The SimulationEngine calls these.
 */

export interface FormationConfig {
  offsets: { x: number; y: number }[];
  transitionSpeed: number;
}

export interface VesselPhysicsConfig {
  formations: Record<string, FormationConfig>;
  vesselDefaults: {
    maxSpeed: number;
    loiterRadius: number;
    loiterAngularSpeed: number;
    rtbSpeed: number;
    rtbArrivalThreshold: number;
  };
  vesselOverrides: Record<string, Partial<VesselPhysicsConfig['vesselDefaults']>>;
}

const METERS_TO_DEG_LAT = 1 / 111320;
const metersToDegreesLon = (lat: number) => 1 / (111320 * Math.cos((lat * Math.PI) / 180));

export function getFormation(config: VesselPhysicsConfig, name: string): FormationConfig {
  return config.formations[name] ?? config.formations['duck'] ?? { offsets: [], transitionSpeed: 0.04 };
}

export function getVesselParam<K extends keyof VesselPhysicsConfig['vesselDefaults']>(
  config: VesselPhysicsConfig, vesselId: string, param: K
): VesselPhysicsConfig['vesselDefaults'][K] {
  const override = config.vesselOverrides[vesselId];
  if (override && param in override) return override[param as K] as VesselPhysicsConfig['vesselDefaults'][K];
  return config.vesselDefaults[param];
}

export function computeFormationPosition(
  leaderLat: number, leaderLon: number, leaderHeading: number,
  offset: { x: number; y: number },
): { lat: number; lon: number } {
  // Naval heading: clockwise from north
  // Offset convention: x = starboard (right), y = forward (ahead)
  // Rotation: heading 0 = north, heading 90 = east
  const headingRad = (leaderHeading * Math.PI) / 180;
  // East component (lon) = x*cos(h) + y*sin(h)
  // North component (lat) = -x*sin(h) + y*cos(h)
  const rotX = offset.x * Math.cos(headingRad) + offset.y * Math.sin(headingRad);
  const rotY = -offset.x * Math.sin(headingRad) + offset.y * Math.cos(headingRad);
  return {
    lat: leaderLat + rotY * METERS_TO_DEG_LAT,
    lon: leaderLon + rotX * metersToDegreesLon(leaderLat),
  };
}


export function computeLoiterPosition(
  baseLat: number, baseLon: number, time: number,
  radius: number, angularSpeed: number,
): { lat: number; lon: number; heading: number } {
  const angle = (time * angularSpeed) % (2 * Math.PI);
  return {
    lat: baseLat + Math.sin(angle) * radius,
    lon: baseLon + Math.cos(angle) * radius,
    heading: (angle * 180) / Math.PI,
  };
}

export function computeRtbStep(
  currentLat: number, currentLon: number,
  targetLat: number, targetLon: number,
  threshold: number, stepSize: number,
): { lat: number; lon: number; heading: number; arrived: boolean } {
  const dLat = targetLat - currentLat;
  const dLon = targetLon - currentLon;
  const dist = Math.sqrt(dLat * dLat + dLon * dLon);
  if (dist <= threshold) {
    return { lat: currentLat, lon: currentLon, heading: 0, arrived: true };
  }
  return {
    lat: currentLat + (dLat / dist) * stepSize,
    lon: currentLon + (dLon / dist) * stepSize,
    heading: (Math.atan2(dLon, dLat) * 180) / Math.PI,
    arrived: false,
  };
}
