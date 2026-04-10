import { create } from 'zustand';
import type { ElevationSample } from '../types';

interface ElevationStore {
  routeProfile: ElevationSample[] | null;
  legendVisible: boolean;
  cursorElevation: number | null;
  toggleLegend: () => void;
  setRouteProfile: (profile: ElevationSample[] | null) => void;
  setCursorElevation: (elevation: number | null) => void;
}

export const useElevationStore = create<ElevationStore>()((set) => ({
  routeProfile: null,
  legendVisible: true,
  cursorElevation: null,
  toggleLegend: () => set((s) => ({ legendVisible: !s.legendVisible })),
  setRouteProfile: (profile) => set({ routeProfile: profile }),
  setCursorElevation: (elevation) => set({ cursorElevation: elevation }),
}));
