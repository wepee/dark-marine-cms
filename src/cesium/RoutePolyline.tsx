import { Entity, PointGraphics, PolylineGraphics } from 'resium';
import * as Cesium from 'cesium';
import { useMissionStore } from '../core/store/missionStore';

const ROUTE_COLOR = Cesium.Color.fromBytes(74, 222, 128, 51); // rgba(74,222,128,0.2)
const WAYPOINT_COLOR = Cesium.Color.fromBytes(74, 222, 128, 128);

export function RoutePolyline() {
  const plan = useMissionStore((s) => s.plan);

  if (!plan) return null;

  // Collect all waypoints across all phases
  const allWaypoints = plan.phases.flatMap((phase) => phase.waypoints);

  if (allWaypoints.length === 0) return null;

  const routePositions = allWaypoints.map((wp) =>
    Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat),
  );

  return (
    <>
      {/* Route polyline */}
      <Entity name="">
        <PolylineGraphics
          positions={routePositions}
          width={2}
          material={ROUTE_COLOR}
          clampToGround={false}
        />
      </Entity>

      {/* Waypoint markers */}
      {allWaypoints.map((wp, index) => (
        <Entity
          key={`waypoint-${index}`}
          name=""
          position={Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat)}
        >
          <PointGraphics
            pixelSize={6}
            color={WAYPOINT_COLOR}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      ))}
    </>
  );
}
