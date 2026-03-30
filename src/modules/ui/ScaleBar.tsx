import { useEffect, useState, useRef } from 'react';
import * as Cesium from 'cesium';

// Nice round distances to snap to (in meters)
const SCALE_STEPS = [
  50, 100, 150, 200, 300, 500, 750,
  1000, 1500, 2000, 3000, 5000, 7500,
  10_000, 15_000, 20_000, 30_000, 50_000,
  100_000, 200_000, 500_000, 1_000_000,
];

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(meters >= 10_000 ? 0 : 1)} km`;
  return `${meters} m`;
}

interface ScaleBarProps {
  viewer: Cesium.Viewer | null;
}

export function ScaleBar({ viewer }: ScaleBarProps) {
  const [scale, setScale] = useState<{ distance: number; widthPx: number } | null>(null);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!viewer || viewer.isDestroyed()) return;

    function update() {
      if (!viewer || viewer.isDestroyed()) return;

      const scene = viewer.scene;
      const canvas = scene.canvas;
      const centerX = canvas.clientWidth / 2;
      const centerY = canvas.clientHeight / 2;

      // Get two points on the globe: center and 200px to the right
      const targetBarPx = 200;
      const left = new Cesium.Cartesian2(centerX - targetBarPx / 2, centerY);
      const right = new Cesium.Cartesian2(centerX + targetBarPx / 2, centerY);

      const leftRay = scene.camera.getPickRay(left);
      const rightRay = scene.camera.getPickRay(right);
      if (!leftRay || !rightRay) return;

      const leftPos = scene.globe.pick(leftRay, scene);
      const rightPos = scene.globe.pick(rightRay, scene);
      if (!leftPos || !rightPos) return;

      const leftCarto = Cesium.Cartographic.fromCartesian(leftPos);
      const rightCarto = Cesium.Cartographic.fromCartesian(rightPos);

      // Geodesic distance in meters
      const geodesic = new Cesium.EllipsoidGeodesic(leftCarto, rightCarto);
      const metersFor200px = geodesic.surfaceDistance;

      if (!metersFor200px || metersFor200px <= 0) return;

      // Find the best round distance that fits in ~100-250px
      const metersPerPx = metersFor200px / targetBarPx;
      let bestStep = SCALE_STEPS[0];
      for (const step of SCALE_STEPS) {
        const px = step / metersPerPx;
        if (px >= 80 && px <= 280) {
          bestStep = step;
          break;
        }
        if (px < 80) bestStep = step;
      }

      const widthPx = Math.round(bestStep / metersPerPx);
      setScale({ distance: bestStep, widthPx: Math.max(40, Math.min(300, widthPx)) });

      rafRef.current = requestAnimationFrame(update);
    }

    // Update less frequently — every 500ms is enough
    const interval = setInterval(() => {
      update();
    }, 500);

    return () => {
      clearInterval(interval);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [viewer]);

  if (!scale) return null;

  return (
    <div className="absolute bottom-16 left-4 z-10 pointer-events-none select-none">
      <div className="flex flex-col items-start gap-1">
        {/* Distance label */}
        <span className="text-xs font-bold text-[var(--text-primary)] tracking-wider">
          {formatDistance(scale.distance)}
        </span>
        {/* Scale bar */}
        <div
          className="h-1 bg-[var(--accent)] rounded-full opacity-70"
          style={{ width: `${scale.widthPx}px` }}
        />
        {/* Ticks */}
        <div className="flex justify-between" style={{ width: `${scale.widthPx}px` }}>
          <div className="w-px h-1.5 bg-[var(--accent)] opacity-70" />
          <div className="w-px h-1.5 bg-[var(--accent)] opacity-70" />
        </div>
      </div>
    </div>
  );
}
