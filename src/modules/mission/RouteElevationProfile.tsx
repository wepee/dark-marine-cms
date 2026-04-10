import { useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, ReferenceLine, ResponsiveContainer, Tooltip } from 'recharts';
import { useElevationStore } from '../../core/store/elevationStore';
import { useMissionStore } from '../../core/store/missionStore';
import { terrainService } from '../../cesium/terrainService';

export function RouteElevationProfile() {
  const routeProfile = useElevationStore((s) => s.routeProfile);
  const phases = useMissionStore((s) => s.wizardDraft.phases);

  // Sample route profile when phases change (wizard review)
  useEffect(() => {
    const allWps = phases.flatMap((p) => p.waypoints);
    if (allWps.length < 2 || !terrainService.isReady()) {
      useElevationStore.getState().setRouteProfile(null);
      return;
    }
    terrainService.sampleRouteProfile(allWps, 60).then((profile) => {
      useElevationStore.getState().setRouteProfile(profile);
    });
  }, [phases]);

  if (!routeProfile || routeProfile.length === 0) return null;

  const data = routeProfile.map((s) => ({
    dist: Math.round(s.distance / 100) / 10, // km with 1 decimal
    elev: Math.round(s.elevation),
  }));

  const minElev = Math.min(...data.map((d) => d.elev));
  const maxElev = Math.max(...data.map((d) => d.elev));
  const yMin = Math.min(minElev - 10, -20);
  const yMax = Math.max(maxElev + 10, 20);

  return (
    <div className="mt-3">
      <div className="text-[10px] text-[var(--text-dim)] uppercase tracking-widest mb-2">
        ELEVATION PROFILE
      </div>
      <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-lg p-2">
        <ResponsiveContainer width="100%" height={100}>
          <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <defs>
              <linearGradient id="elevGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2d6a4f" stopOpacity={0.6} />
                <stop offset={`${((yMax) / (yMax - yMin)) * 100}%`} stopColor="#48cae4" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#1b3a5c" stopOpacity={0.6} />
              </linearGradient>
            </defs>
            <XAxis
              dataKey="dist"
              tick={{ fontSize: 9, fill: 'var(--text-muted)' }}
              tickFormatter={(v) => `${v}`}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 9, fill: 'var(--text-muted)' }}
              tickFormatter={(v) => `${v}m`}
              domain={[yMin, yMax]}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine y={0} stroke="rgba(255,255,255,0.3)" strokeDasharray="3 3" />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.[0]) return null;
                const d = payload[0].payload as { dist: number; elev: number };
                return (
                  <div className="bg-[var(--bg-panel)] border border-[var(--border)] rounded px-2 py-1 text-[10px] text-[var(--text-primary)]">
                    {d.elev}m @ {d.dist}km
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="elev"
              stroke="#48cae4"
              strokeWidth={1.5}
              fill="url(#elevGrad)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
        <div className="flex items-center justify-between text-[9px] text-[var(--text-muted)] px-1">
          <span>0 km</span>
          <span>{data[data.length - 1]?.dist ?? 0} km</span>
        </div>
      </div>
    </div>
  );
}
