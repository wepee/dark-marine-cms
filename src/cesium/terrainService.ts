import * as Cesium from 'cesium';
import type { ElevationSample } from '../core/types';

const CACHE_MAX = 2000;
const PRECISION = 5; // decimal places (~1m)

function cacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(PRECISION)},${lon.toFixed(PRECISION)}`;
}

class TerrainService {
  private provider: Cesium.TerrainProvider | null = null;
  private cache = new Map<string, number>();

  setProvider(provider: Cesium.TerrainProvider) {
    this.provider = provider;
  }

  isReady(): boolean {
    return this.provider !== null;
  }

  async sampleElevation(lat: number, lon: number): Promise<number | null> {
    const results = await this.sampleElevations([{ lat, lon }]);
    return results[0] ?? null;
  }

  async sampleElevations(positions: { lat: number; lon: number }[]): Promise<(number | null)[]> {
    if (!this.provider) return positions.map(() => null);

    // Check cache, find uncached
    const results: (number | null)[] = new Array(positions.length);
    const uncached: { index: number; lat: number; lon: number }[] = [];

    for (let i = 0; i < positions.length; i++) {
      const key = cacheKey(positions[i].lat, positions[i].lon);
      if (this.cache.has(key)) {
        results[i] = this.cache.get(key)!;
      } else {
        results[i] = null;
        uncached.push({ index: i, ...positions[i] });
      }
    }

    if (uncached.length === 0) return results;

    try {
      const cartographics = uncached.map((p) =>
        Cesium.Cartographic.fromDegrees(p.lon, p.lat)
      );
      const sampled = await Cesium.sampleTerrainMostDetailed(this.provider, cartographics);

      for (let j = 0; j < uncached.length; j++) {
        const height = sampled[j].height;
        const elevation = height !== undefined ? Math.round(height * 10) / 10 : null;
        results[uncached[j].index] = elevation;

        if (elevation !== null) {
          const key = cacheKey(uncached[j].lat, uncached[j].lon);
          this.cache.set(key, elevation);

          // Evict oldest entries if cache is full
          if (this.cache.size > CACHE_MAX) {
            const firstKey = this.cache.keys().next().value!;
            this.cache.delete(firstKey);
          }
        }
      }
    } catch {
      // Terrain sampling failed — return nulls for uncached
    }

    return results;
  }

  async sampleRouteProfile(
    waypoints: { lat: number; lon: number }[],
    numSamples = 50,
  ): Promise<ElevationSample[]> {
    if (waypoints.length < 2 || !this.provider) return [];

    // Compute cumulative distances (degrees → meters)
    const segDistances: number[] = [0];
    for (let i = 1; i < waypoints.length; i++) {
      const dLat = (waypoints[i].lat - waypoints[i - 1].lat) * 111320;
      const dLon = (waypoints[i].lon - waypoints[i - 1].lon) * 111320 *
        Math.cos((waypoints[i - 1].lat * Math.PI) / 180);
      segDistances.push(segDistances[i - 1] + Math.sqrt(dLat * dLat + dLon * dLon));
    }
    const totalDist = segDistances[segDistances.length - 1];
    if (totalDist === 0) return [];

    // Interpolate positions along route
    const samplePoints: { lat: number; lon: number; distance: number }[] = [];
    for (let s = 0; s <= numSamples; s++) {
      const targetDist = (s / numSamples) * totalDist;
      // Find segment
      let segIdx = 0;
      for (let i = 1; i < segDistances.length; i++) {
        if (segDistances[i] >= targetDist) { segIdx = i - 1; break; }
        segIdx = i - 1;
      }
      const segLen = segDistances[segIdx + 1] - segDistances[segIdx];
      const t = segLen > 0 ? (targetDist - segDistances[segIdx]) / segLen : 0;
      samplePoints.push({
        lat: waypoints[segIdx].lat + (waypoints[segIdx + 1].lat - waypoints[segIdx].lat) * t,
        lon: waypoints[segIdx].lon + (waypoints[segIdx + 1].lon - waypoints[segIdx].lon) * t,
        distance: targetDist,
      });
    }

    // Sample elevations
    const elevations = await this.sampleElevations(samplePoints);

    return samplePoints.map((p, i) => ({
      lat: p.lat,
      lon: p.lon,
      elevation: elevations[i] ?? 0,
      distance: p.distance,
    }));
  }
}

export const terrainService = new TerrainService();
