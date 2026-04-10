import { create } from 'zustand';
import type { ElevationSample } from '../types';

interface ElevationStore {
  routeProfile: ElevationSample[] | null;
  legendVisible: boolean;
  cursorElevation: number | null;
  cameraPitch: number; // degrees, negative = looking down
  toggleLegend: () => void;
  setRouteProfile: (profile: ElevationSample[] | null) => void;
  setCursorElevation: (elevation: number | null) => void;
  setCameraPitch: (pitch: number) => void;
}

export const useElevationStore = create<ElevationStore>()((set) => ({
  routeProfile: null,
  legendVisible: true,
  cursorElevation: null,
  cameraPitch: -50,
  toggleLegend: () => set((s) => ({ legendVisible: !s.legendVisible })),
  setRouteProfile: (profile) => set({ routeProfile: profile }),
  setCursorElevation: (elevation) => set({ cursorElevation: elevation }),
  setCameraPitch: (pitch) => set({ cameraPitch: pitch }),
}));
