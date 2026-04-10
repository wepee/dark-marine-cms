import { create } from 'zustand';
import type { MissionPlan, MissionPhase, PlaybackState, PlaybackSpeed, FormationType, Waypoint } from '../types';

export type WizardStep = 'identity' | 'vessels' | 'phases' | 'events' | 'review';
const WIZARD_STEPS: WizardStep[] = ['identity', 'vessels', 'phases', 'events', 'review'];

// Draft phase mirrors the JSON format exactly
export interface DraftPhase {
  id: string;
  name: string;
  description: string;
  formation: FormationType;
  defaultSpeed: number;
  durationSeconds: number;
  waypoints: (Waypoint & { id: string; label: string })[];
}

export interface DraftEvent {
  id: string;
  time: number;
  type: 'fault' | 'comms-degraded' | 'comms-lost' | 'comms-restored' | 'formation-change';
  vesselId: string | null;
  payload: Record<string, unknown>;
}

export interface WizardDraft {
  name: string;
  description: string;
  area: { center: [number, number]; radiusKm: number };
  assignedVessels: string[];
  leaderId: string;
  phases: DraftPhase[];
  events: DraftEvent[];
  // Which phase is currently being edited (for waypoint clicking)
  activePhaseIndex: number;
}

const emptyDraft: WizardDraft = {
  name: '',
  description: '',
  area: { center: [26.5, 56.3], radiusKm: 30 },
  assignedVessels: ['mothership', 'dm-01', 'dm-02', 'dm-03', 'dm-04'],
  leaderId: 'mothership',
  phases: [],
  events: [],
  activePhaseIndex: 0,
};

interface MissionStore {
  plan: MissionPlan | null;
  currentPhaseIndex: number;
  simulationTime: number;
  playbackState: PlaybackState;
  playbackSpeed: PlaybackSpeed;
  wizardOpen: boolean;
  wizardStep: WizardStep;
  wizardDraft: WizardDraft;
  // Plan actions
  setPlan: (plan: MissionPlan) => void;
  setSimulationTime: (time: number) => void;
  setCurrentPhaseIndex: (index: number) => void;
  setPlaybackState: (state: PlaybackState) => void;
  setPlaybackSpeed: (speed: PlaybackSpeed) => void;
  togglePlayback: () => void;
  // Wizard actions
  openWizard: () => void;
  closeWizard: () => void;
  nextStep: () => void;
  prevStep: () => void;
  updateDraft: (patch: Partial<WizardDraft>) => void;
  // Phase management
  addPhase: () => void;
  removePhase: (index: number) => void;
  updatePhase: (index: number, patch: Partial<DraftPhase>) => void;
  setActivePhaseIndex: (index: number) => void;
  // Waypoint management (adds to active phase)
  addWaypoint: (wp: Waypoint) => void;
  removeWaypoint: (phaseIndex: number, wpIndex: number) => void;
  setWaypointElevation: (phaseIndex: number, wpIndex: number, elevation: number) => void;
  // Event management
  addEvent: (event: DraftEvent) => void;
  removeEvent: (index: number) => void;
  updateEvent: (index: number, patch: Partial<DraftEvent>) => void;
  // Finalize
  finalizeMission: () => MissionPlan;
}

export const useMissionStore = create<MissionStore>()((set, get) => ({
  plan: null,
  currentPhaseIndex: 0,
  simulationTime: 0,
  playbackState: 'stopped',
  playbackSpeed: 1,
  wizardOpen: false,
  wizardStep: 'identity',
  wizardDraft: { ...emptyDraft },

  setPlan: (plan) => set({ plan }),
  setSimulationTime: (time) => set({ simulationTime: time }),
  setCurrentPhaseIndex: (index) => set({ currentPhaseIndex: index }),
  setPlaybackState: (state) => set({ playbackState: state }),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),

  togglePlayback: () =>
    set((prev) => {
      switch (prev.playbackState) {
        case 'stopped': return { playbackState: 'playing' };
        case 'playing': return { playbackState: 'paused' };
        case 'paused': return { playbackState: 'playing' };
      }
    }),

  openWizard: () =>
    set({
      wizardOpen: true,
      wizardStep: 'identity',
      wizardDraft: {
        ...emptyDraft,
        phases: [{
          id: 'phase-1',
          name: 'Phase 1',
          description: '',
          formation: 'duck',
          defaultSpeed: 25,
          durationSeconds: 180,
          waypoints: [],
        }],
        events: [],
      },
    }),

  closeWizard: () => set({ wizardOpen: false }),

  nextStep: () =>
    set((prev) => {
      const idx = WIZARD_STEPS.indexOf(prev.wizardStep);
      if (idx < WIZARD_STEPS.length - 1) return { wizardStep: WIZARD_STEPS[idx + 1] };
      return {};
    }),

  prevStep: () =>
    set((prev) => {
      const idx = WIZARD_STEPS.indexOf(prev.wizardStep);
      if (idx > 0) return { wizardStep: WIZARD_STEPS[idx - 1] };
      return {};
    }),

  updateDraft: (patch) =>
    set((prev) => ({ wizardDraft: { ...prev.wizardDraft, ...patch } })),

  addPhase: () =>
    set((prev) => {
      const n = prev.wizardDraft.phases.length + 1;
      return {
        wizardDraft: {
          ...prev.wizardDraft,
          phases: [...prev.wizardDraft.phases, {
            id: `phase-${n}`,
            name: `Phase ${n}`,
            description: '',
            formation: 'duck',
            defaultSpeed: 25,
            durationSeconds: 180,
            waypoints: [],
          }],
          activePhaseIndex: prev.wizardDraft.phases.length,
        },
      };
    }),

  removePhase: (index) =>
    set((prev) => ({
      wizardDraft: {
        ...prev.wizardDraft,
        phases: prev.wizardDraft.phases.filter((_, i) => i !== index),
        activePhaseIndex: Math.max(0, prev.wizardDraft.activePhaseIndex - (index <= prev.wizardDraft.activePhaseIndex ? 1 : 0)),
      },
    })),

  updatePhase: (index, patch) =>
    set((prev) => ({
      wizardDraft: {
        ...prev.wizardDraft,
        phases: prev.wizardDraft.phases.map((p, i) => i === index ? { ...p, ...patch } : p),
      },
    })),

  setActivePhaseIndex: (index) =>
    set((prev) => ({ wizardDraft: { ...prev.wizardDraft, activePhaseIndex: index } })),

  addWaypoint: (wp) =>
    set((prev) => {
      const pi = prev.wizardDraft.activePhaseIndex;
      const phase = prev.wizardDraft.phases[pi];
      if (!phase) return {};
      const wpId = `wp-${pi + 1}-${phase.waypoints.length + 1}`;
      const newWp = { ...wp, id: wpId, label: `WP ${phase.waypoints.length + 1}` };
      const phases = prev.wizardDraft.phases.map((p, i) =>
        i === pi ? { ...p, waypoints: [...p.waypoints, newWp] } : p
      );
      return { wizardDraft: { ...prev.wizardDraft, phases } };
    }),

  removeWaypoint: (phaseIndex, wpIndex) =>
    set((prev) => ({
      wizardDraft: {
        ...prev.wizardDraft,
        phases: prev.wizardDraft.phases.map((p, i) =>
          i === phaseIndex ? { ...p, waypoints: p.waypoints.filter((_, wi) => wi !== wpIndex) } : p
        ),
      },
    })),

  setWaypointElevation: (phaseIndex, wpIndex, elevation) =>
    set((prev) => ({
      wizardDraft: {
        ...prev.wizardDraft,
        phases: prev.wizardDraft.phases.map((p, i) =>
          i === phaseIndex
            ? { ...p, waypoints: p.waypoints.map((wp, wi) => wi === wpIndex ? { ...wp, elevation } : wp) }
            : p
        ),
      },
    })),

  addEvent: (event) =>
    set((prev) => ({
      wizardDraft: { ...prev.wizardDraft, events: [...prev.wizardDraft.events, event] },
    })),

  removeEvent: (index) =>
    set((prev) => ({
      wizardDraft: { ...prev.wizardDraft, events: prev.wizardDraft.events.filter((_, i) => i !== index) },
    })),

  updateEvent: (index, patch) =>
    set((prev) => ({
      wizardDraft: {
        ...prev.wizardDraft,
        events: prev.wizardDraft.events.map((e, i) => i === index ? { ...e, ...patch } : e),
      },
    })),

  finalizeMission: () => {
    const { wizardDraft } = get();

    // Calculate phase durations from waypoint distances and speed
    let time = 0;
    const phases: MissionPhase[] = wizardDraft.phases.map((dp) => {
      const startTime = time;

      // Compute total distance in nautical miles
      let totalNm = 0;
      for (let i = 1; i < dp.waypoints.length; i++) {
        const dLat = dp.waypoints[i].lat - dp.waypoints[i - 1].lat;
        const dLon = dp.waypoints[i].lon - dp.waypoints[i - 1].lon;
        totalNm += Math.sqrt(dLat * dLat + dLon * dLon) * 60; // 1° ≈ 60 nm
      }
      // Duration = distance / speed, converted to seconds. Min 60s.
      const speed = dp.defaultSpeed || 10;
      const durationSeconds = Math.max(60, Math.round((totalNm / speed) * 3600));
      time = startTime + durationSeconds;

      return {
        id: dp.id,
        name: dp.name,
        startTime,
        formation: dp.formation,
        waypoints: dp.waypoints.map((wp) => ({ lat: wp.lat, lon: wp.lon, speed: wp.speed, elevation: wp.elevation })),
      };
    });

    // Auto-compute area from all waypoints
    const allWps = wizardDraft.phases.flatMap((p) => p.waypoints);
    let area = wizardDraft.area;
    if (allWps.length > 0) {
      let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
      for (const wp of allWps) {
        if (wp.lat < minLat) minLat = wp.lat;
        if (wp.lat > maxLat) maxLat = wp.lat;
        if (wp.lon < minLon) minLon = wp.lon;
        if (wp.lon > maxLon) maxLon = wp.lon;
      }
      const centerLat = (minLat + maxLat) / 2;
      const centerLon = (minLon + maxLon) / 2;
      const spreadDeg = Math.max(maxLat - minLat, maxLon - minLon, 0.01);
      const radiusKm = Math.round(spreadDeg * 111 * 0.7); // 1° ≈ 111km, with padding
      area = { center: [centerLat, centerLon], radiusKm: Math.max(radiusKm, 5) };
    }

    // Build events array matching JSON format
    const events = wizardDraft.events.map((e) => ({
      time: e.time,
      type: e.type,
      vesselId: e.vesselId,
      payload: e.payload,
    }));

    const plan: MissionPlan & { events: typeof events } = {
      id: `mission-${Date.now()}`,
      name: wizardDraft.name || 'Unnamed Mission',
      description: wizardDraft.description,
      area,
      assignedVessels: wizardDraft.assignedVessels,
      leaderId: wizardDraft.leaderId,
      phases,
      events,
    };

    set({ plan: plan as MissionPlan, wizardOpen: false, playbackState: 'stopped', simulationTime: 0, currentPhaseIndex: 0 });
    return plan as MissionPlan;
  },
}));
