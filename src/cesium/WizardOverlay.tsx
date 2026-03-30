import { Entity, PointGraphics, LabelGraphics, PolylineGraphics } from 'resium';
import * as Cesium from 'cesium';
import { useMissionStore } from '../core/store/missionStore';

// One color per phase (up to 6)
const PHASE_COLORS = [
  '#4ade80', // green
  '#38bdf8', // blue
  '#f59e0b', // amber
  '#a78bfa', // purple
  '#f472b6', // pink
  '#22d3ee', // cyan
];

function getPhaseColor(index: number): Cesium.Color {
  return Cesium.Color.fromCssColorString(PHASE_COLORS[index % PHASE_COLORS.length]);
}

function getPhaseLineColor(index: number): Cesium.Color {
  return Cesium.Color.fromCssColorString(PHASE_COLORS[index % PHASE_COLORS.length]).withAlpha(0.5);
}

export function WizardOverlay() {
  const wizardOpen = useMissionStore((s) => s.wizardOpen);
  const phases = useMissionStore((s) => s.wizardDraft.phases);
  const activePhaseIndex = useMissionStore((s) => s.wizardDraft.activePhaseIndex);

  if (!wizardOpen) return null;

  // Build inter-phase connector lines (last WP of phase N → first WP of phase N+1)
  const connectors: { from: { lon: number; lat: number }; to: { lon: number; lat: number } }[] = [];
  for (let i = 0; i < phases.length - 1; i++) {
    const curWps = phases[i].waypoints;
    const nextWps = phases[i + 1].waypoints;
    if (curWps.length > 0 && nextWps.length > 0) {
      connectors.push({
        from: curWps[curWps.length - 1],
        to: nextWps[0],
      });
    }
  }

  return (
    <>
      {/* Inter-phase connectors (dashed white) */}
      {connectors.map((c, i) => (
        <Entity key={`connector-${i}`} name="">
          <PolylineGraphics
            positions={[
              Cesium.Cartesian3.fromDegrees(c.from.lon, c.from.lat),
              Cesium.Cartesian3.fromDegrees(c.to.lon, c.to.lat),
            ]}
            width={1.5}
            material={new Cesium.PolylineDashMaterialProperty({
              color: Cesium.Color.WHITE.withAlpha(0.3),
              dashLength: 8,
            })}
            clampToGround={false}
          />
        </Entity>
      ))}

      {/* Phase lines + waypoints */}
      {phases.map((phase, pi) => {
        if (phase.waypoints.length === 0) return null;

        const isActive = pi === activePhaseIndex;
        const color = getPhaseColor(pi);
        const lineColor = getPhaseLineColor(pi);
        const positions = phase.waypoints.map((wp) => Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat));

        return (
          <span key={phase.id}>
            {positions.length >= 2 && (
              <Entity name="">
                <PolylineGraphics
                  positions={positions}
                  width={isActive ? 3 : 1.5}
                  material={lineColor}
                  clampToGround={false}
                />
              </Entity>
            )}

            {phase.waypoints.map((wp, wi) => (
              <Entity key={`wiz-${pi}-${wi}`} name="" position={Cesium.Cartesian3.fromDegrees(wp.lon, wp.lat)}>
                <PointGraphics
                  pixelSize={isActive ? 12 : 8}
                  color={color}
                  outlineColor={Cesium.Color.BLACK}
                  outlineWidth={isActive ? 2 : 1}
                  disableDepthTestDistance={Number.POSITIVE_INFINITY}
                />
                <LabelGraphics
                  text={`P${pi + 1}.${wi + 1}`}
                  font={isActive ? '12px monospace' : '10px monospace'}
                  fillColor={color}
                  pixelOffset={new Cesium.Cartesian2(14, 0)}
                  horizontalOrigin={Cesium.HorizontalOrigin.LEFT}
                  disableDepthTestDistance={Number.POSITIVE_INFINITY}
                  style={Cesium.LabelStyle.FILL}
                />
              </Entity>
            ))}
          </span>
        );
      })}
    </>
  );
}
