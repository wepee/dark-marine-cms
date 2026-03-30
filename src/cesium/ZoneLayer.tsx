import { Entity, EllipseGraphics } from 'resium';
import { Cartesian3, Color } from 'cesium';
import { useMissionStore } from '../core/store/missionStore';

export function ZoneLayer() {
  const plan = useMissionStore((s) => s.plan);

  if (!plan) return null;

  const [lat, lon] = plan.area.center;
  const radiusMeters = plan.area.radiusKm * 1000;

  return (
    <Entity
      position={Cartesian3.fromDegrees(lon, lat)}
      name="Mission Area"
    >
      <EllipseGraphics
        semiMajorAxis={radiusMeters}
        semiMinorAxis={radiusMeters}
        material={Color.GREEN.withAlpha(0.08)}
        outline
        outlineColor={Color.GREEN.withAlpha(0.3)}
        outlineWidth={2}
      />
    </Entity>
  );
}
