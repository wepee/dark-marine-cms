import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import { useFleetStore } from '../core/store/fleetStore';
import { useMissionStore } from '../core/store/missionStore';

const ACTIVE_COLOR = Cesium.Color.fromCssColorString('#4ade80');
const DEGRADED_COLOR = Cesium.Color.fromCssColorString('#fb923c');
const LOST_COLOR = Cesium.Color.fromCssColorString('#ef4444');

/**
 * Formation lines using Cesium's imperative API with CallbackProperty
 * so positions update every frame without React re-renders.
 */
export function useFormationLines(viewer: Cesium.Viewer | null) {
  const entitiesRef = useRef<Map<string, Cesium.Entity>>(new Map());

  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;

    const entities = entitiesRef.current;

    // Animation frame loop to update lines
    let running = true;
    const update = () => {
      if (!running || viewer.isDestroyed()) return;

      const plan = useMissionStore.getState().plan;
      const vessels = useFleetStore.getState().vessels;
      const leaderId = plan?.leaderId;
      const leader = leaderId ? vessels[leaderId] : undefined;

      // Remove lines for vessels that no longer exist
      for (const [id, entity] of entities) {
        if (!vessels[id] || id === leaderId) {
          viewer.entities.remove(entity);
          entities.delete(id);
        }
      }

      if (!leader?.position) {
        requestAnimationFrame(update);
        return;
      }

      for (const vessel of Object.values(vessels)) {
        if (vessel.id === leaderId || !vessel.position) continue;

        let entity = entities.get(vessel.id);
        if (!entity) {
          // Create new entity with CallbackProperty for positions
          entity = viewer.entities.add({
            name: '',
            polyline: {
              positions: new Cesium.CallbackProperty(() => {
                const v = useFleetStore.getState().vessels[vessel.id];
                const l = useFleetStore.getState().vessels[leaderId!];
                if (!v?.position || !l?.position) return [];
                return [
                  Cesium.Cartesian3.fromDegrees(l.position.lon, l.position.lat),
                  Cesium.Cartesian3.fromDegrees(v.position.lon, v.position.lat),
                ];
              }, false),
              width: 1.5,
              material: ACTIVE_COLOR,
              clampToGround: false,
            },
          });
          entities.set(vessel.id, entity);
        }

        // Update material based on comm status
        if (entity.polyline) {
          const color = vessel.commStatus === 'lost' ? LOST_COLOR
            : vessel.commStatus === 'degraded' ? DEGRADED_COLOR
            : ACTIVE_COLOR;
          const w = vessel.commStatus === 'lost' ? 1.0 : 1.5;

          if (vessel.commStatus === 'lost' || vessel.commStatus === 'degraded') {
            entity.polyline.material = new Cesium.PolylineDashMaterialProperty({
              color,
              dashLength: vessel.commStatus === 'lost' ? 6 : 12,
            }) as any;
          } else {
            entity.polyline.material = new Cesium.ColorMaterialProperty(color) as any;
          }
          entity.polyline.width = new Cesium.ConstantProperty(w);
        }
      }

      requestAnimationFrame(update);
    };

    requestAnimationFrame(update);

    return () => {
      running = false;
      for (const entity of entities.values()) {
        if (!viewer.isDestroyed()) viewer.entities.remove(entity);
      }
      entities.clear();
    };
  }, [viewer]);
}
