import { create } from 'zustand';

export type AppMode = 'selector' | 'planning' | 'simulation';

interface UIStore {
  appMode: AppMode;
  selectedVesselId: string | null;
  missionPanelOpen: boolean;
  logPanelOpen: boolean;
  fleetTrack: boolean;
  setAppMode: (mode: AppMode) => void;
  selectVessel: (id: string | null) => void;
  toggleFleetTrack: () => void;
  toggleMissionPanel: () => void;
  toggleLogPanel: () => void;
}

export const useUIStore = create<UIStore>()((set) => ({
  appMode: 'selector',
  selectedVesselId: null,
  missionPanelOpen: false,
  logPanelOpen: false,
  fleetTrack: true,

  setAppMode: (mode) => set({ appMode: mode }),
  selectVessel: (id) => set({ selectedVesselId: id }),
  toggleFleetTrack: () => set((prev) => ({ fleetTrack: !prev.fleetTrack })),
  toggleMissionPanel: () => set((prev) => ({ missionPanelOpen: !prev.missionPanelOpen })),
  toggleLogPanel: () => set((prev) => ({ logPanelOpen: !prev.logPanelOpen })),
}));
