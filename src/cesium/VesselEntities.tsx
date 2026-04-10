import { Entity, PointGraphics, LabelGraphics } from 'resium';
import * as Cesium from 'cesium';
import { useFleetStore } from '../core/store/fleetStore';
import { useUIStore } from '../core/store/uiStore';
import type { VesselState } from '../core/types';

const NVG_GREEN = Cesium.Color.fromCssColorString('#4ade80');
const NVG_AMBER = Cesium.Color.fromCssColorString('#fbbf24');
const DIM_GRAY = new Cesium.Color(0.5, 0.5, 0.5, 0.5);
const DIM_LABEL = new Cesium.Color(0.5, 0.5, 0.5, 0.4);
const GLOW_GREEN = Cesium.Color.fromCssColorString('rgba(74, 222, 128, 0.5)');

function getCommColor(status: VesselState['commStatus']): Cesium.Color {
  switch (status) {
    case 'active':
      return NVG_GREEN;
    case 'degraded':
      return NVG_AMBER;
    case 'lost':
      return DIM_GRAY;
  }
}

export function VesselEntities() {
  const vessels = useFleetStore((s) => s.vessels);
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);

  return (
    <>
      {Object.values(vessels).map((vessel) => {
        if (!vessel?.position) return null;
        const isSelected = vessel.id === selectedVesselId;
        const isLost = vessel.commStatus === 'lost';
        const color = getCommColor(vessel.commStatus);
        const position = Cesium.Cartesian3.fromDegrees(
          vessel.position.lon,
          vessel.position.lat,
          0, // sea-level — elevation data is read from store, not clamped per-frame
        );

        return (
          <Entity key={vessel.id} id={vessel.id} position={position}>
            <PointGraphics
              pixelSize={isSelected ? 18 : 12}
              color={color}
              outlineColor={isSelected ? GLOW_GREEN : undefined}
              outlineWidth={isSelected ? 6 : 0}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
            <LabelGraphics
              text={vessel.id}
              font="12px monospace"
              fillColor={isLost ? DIM_LABEL : NVG_GREEN}
              pixelOffset={new Cesium.Cartesian2(0, -20)}
              horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
              verticalOrigin={Cesium.VerticalOrigin.BOTTOM}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
              style={Cesium.LabelStyle.FILL}
            />
          </Entity>
        );
      })}
    </>
  );
}
