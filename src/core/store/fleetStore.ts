import { create } from 'zustand';
import type { VesselState, FormationType } from '../types';

interface FleetStore {
  vessels: Record<string, VesselState>;
  activeFormation: FormationType;
  // Actions
  setVesselState: (id: string, state: Partial<VesselState>) => void;
  setAllPositions: (positions: Record<string, { lat: number; lon: number; heading: number; speed: number; elevation?: number }>) => void;
  setFormation: (formation: FormationType) => void;
  setCommStatus: (id: string, status: "active" | "degraded" | "lost", quality: number) => void;
  initVessels: (vesselIds: string[]) => void;
}

export const useFleetStore = create<FleetStore>()((set) => ({
  vessels: {},
  activeFormation: 'duck',

  setVesselState: (id, state) =>
    set((prev) => ({
      vessels: {
        ...prev.vessels,
        [id]: { ...prev.vessels[id], ...state },
      },
    })),

  setAllPositions: (positions) =>
    set((prev) => {
      const updated = { ...prev.vessels };
      for (const [id, pos] of Object.entries(positions)) {
        if (updated[id]) {
          updated[id] = {
            ...updated[id],
            position: { lat: pos.lat, lon: pos.lon, elevation: pos.elevation ?? updated[id].position.elevation },
            heading: pos.heading,
            speed: pos.speed,
          };
        }
      }
      return { vessels: updated };
    }),

  setFormation: (formation) =>
    set({ activeFormation: formation }),

  setCommStatus: (id, status, quality) =>
    set((prev) => ({
      vessels: {
        ...prev.vessels,
        [id]: {
          ...prev.vessels[id],
          commStatus: status,
          commQuality: quality,
        },
      },
    })),

  initVessels: (vesselIds) =>
    set({
      vessels: Object.fromEntries(
        vesselIds.map((id) => [
          id,
          {
            id,
            position: { lat: 26.4, lon: 56.2 },
            heading: 0,
            speed: 0,
            mission: 'formation',
            autonomyMode: 'HITL',
            commStatus: 'active',
            commQuality: 1,
          } satisfies VesselState,
        ]),
      ),
    }),
}));
