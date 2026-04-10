import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import { useElevationStore } from '../../core/store/elevationStore';
import { useUIStore } from '../../core/store/uiStore';

// Elevation color ramp (bottom to top): deep ocean → land
const RAMP_STOPS = [
  { elev: -4000, color: '#0d1b2a', label: '-4km' },
  { elev: -2000, color: '#1b3a5c', label: '-2km' },
  { elev: -200,  color: '#1e6091', label: '-200m' },
  { elev: 0,     color: '#48cae4', label: 'SEA LVL' },
  { elev: 200,   color: '#2d6a4f', label: '+200m' },
  { elev: 1000,  color: '#95d5b2', label: '+1km' },
];

const BAR_HEIGHT = 180;
const BAR_WIDTH = 14;
const MIN_ELEV = -4000;
const MAX_ELEV = 1000;

function elevToPercent(elev: number): number {
  return ((elev - MIN_ELEV) / (MAX_ELEV - MIN_ELEV)) * 100;
}

function elevToPixel(elev: number): number {
  const pct = (elev - MIN_ELEV) / (MAX_ELEV - MIN_ELEV);
  return BAR_HEIGHT * (1 - pct);
}

function formatElevation(elev: number): string {
  if (Math.abs(elev) >= 1000) return `${(elev / 1000).toFixed(1)}km`;
  return `${Math.round(elev)}m`;
}

const gradientStyle = {
  background: `linear-gradient(to bottom, ${
    [...RAMP_STOPS].reverse().map((s) =>
      `${s.color} ${100 - elevToPercent(s.elev)}%`
    ).join(', ')
  })`,
};

interface ElevationLegendProps {
  viewer: Cesium.Viewer | null;
}

export function ElevationLegend({ viewer }: ElevationLegendProps) {
  const legendVisible = useElevationStore((s) => s.legendVisible);
  const cursorElevation = useElevationStore((s) => s.cursorElevation);
  const setCursorElevation = useElevationStore((s) => s.setCursorElevation);
  const appMode = useUIStore((s) => s.appMode);
  const lastMoveRef = useRef(0);

  // Mouse move → cursor elevation tracking
  useEffect(() => {
    if (!viewer || viewer.isDestroyed() || appMode === 'selector') return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(
      (event: { endPosition: Cesium.Cartesian2 }) => {
        const now = Date.now();
        if (now - lastMoveRef.current < 150) return;
        lastMoveRef.current = now;

        const ray = viewer.camera.getPickRay(event.endPosition);
        if (!ray) { setCursorElevation(null); return; }
        const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
        if (!cartesian) { setCursorElevation(null); return; }
        const carto = Cesium.Cartographic.fromCartesian(cartesian);
        const height = viewer.scene.globe.getHeight(carto);
        setCursorElevation(height !== undefined ? Math.round(height * 10) / 10 : null);
      },
      Cesium.ScreenSpaceEventType.MOUSE_MOVE,
    );

    return () => { handler.destroy(); };
  }, [viewer, appMode, setCursorElevation]);

  if (!legendVisible || appMode === 'selector') return null;

  const clampedElev = cursorElevation !== null
    ? Math.max(MIN_ELEV, Math.min(MAX_ELEV, cursorElevation))
    : null;
  const cursorY = clampedElev !== null ? elevToPixel(clampedElev) : null;

  // Determine if cursor is on water or land
  const isWater = cursorElevation !== null && cursorElevation < 0;

  return (
    <div className="absolute bottom-36 left-4 z-10 pointer-events-none select-none">
      {/* Header */}
      <div className="text-[10px] tracking-widest uppercase text-[var(--text-dim)] mb-1.5 flex items-center gap-2">
        BATHYMETRY
        <span className="text-[8px] text-[var(--text-muted)] normal-case tracking-normal">[B] toggle</span>
      </div>

      <div className="relative flex gap-2">
        {/* Color bar with cursor marker overlay */}
        <div className="relative" style={{ width: BAR_WIDTH, height: BAR_HEIGHT }}>
          <div
            className="absolute inset-0 rounded-sm border border-[var(--border)]"
            style={gradientStyle}
          />
          {/* Cursor position marker on the bar itself */}
          {cursorY !== null && (
            <div
              className="absolute left-0 right-0 h-[2px] bg-white transition-[top] duration-150"
              style={{ top: cursorY }}
            >
              {/* Glowing dot */}
              <div
                className="absolute -left-[3px] -top-[3px] w-2 h-2 rounded-full bg-white animate-pulse"
                style={{ boxShadow: '0 0 6px rgba(255,255,255,0.8)' }}
              />
            </div>
          )}
        </div>

        {/* Labels column */}
        <div className="relative" style={{ height: BAR_HEIGHT, width: 52 }}>
          {RAMP_STOPS.map((stop) => {
            const y = elevToPixel(stop.elev);
            const isSea = stop.elev === 0;
            return (
              <div
                key={stop.elev}
                className="absolute flex items-center gap-0.5"
                style={{ top: y, transform: 'translateY(-50%)' }}
              >
                <div className={`h-px ${isSea ? 'w-2 bg-white' : 'w-1.5 bg-[var(--border-bright)]'}`} />
                <span className={`text-[8px] tracking-wider whitespace-nowrap ${
                  isSea ? 'text-white font-bold' : 'text-[var(--text-muted)]'
                }`}>
                  {stop.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cursor readout — prominent, always visible */}
      <div className="mt-2 px-2 py-1.5 rounded bg-[var(--bg-card)]/90 border border-[var(--border)] backdrop-blur-sm">
        <div className="text-[8px] tracking-widest uppercase text-[var(--text-muted)] mb-0.5">
          CURSOR
        </div>
        {cursorElevation !== null ? (
          <div className="flex items-baseline gap-1.5">
            <span className="text-base font-bold tracking-wider" style={{
              color: isWater ? 'var(--info)' : 'var(--accent)',
            }}>
              {formatElevation(cursorElevation)}
            </span>
            <span className="text-[9px] text-[var(--text-muted)]">
              {isWater ? 'depth' : 'elev'}
            </span>
          </div>
        ) : (
          <span className="text-sm text-[var(--text-muted)] font-mono">---</span>
        )}
      </div>

      {/* Pitch hint */}
      <div className="mt-1 text-[8px] text-[var(--text-muted)] tracking-wider">
        PgUp/PgDn: tilt
      </div>
    </div>
  );
}
