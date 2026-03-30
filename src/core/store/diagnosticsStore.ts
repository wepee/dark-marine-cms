import { create } from 'zustand';
import type { VesselDiagnostics, Alert, DiagnosticMetricDef } from '../types';

const MAX_HISTORY_ENTRIES = 120;

interface DiagnosticsStore {
  vesselDiagnostics: Record<string, VesselDiagnostics>;
  // Actions
  updateReading: (vesselId: string, metricId: string, value: number, status: "nominal" | "warning" | "critical", time: number) => void;
  addAlert: (alert: Alert) => void;
  acknowledgeAlert: (alertId: string) => void;
  initDiagnostics: (vesselIds: string[], metrics: DiagnosticMetricDef[]) => void;
}

export const useDiagnosticsStore = create<DiagnosticsStore>()((set) => ({
  vesselDiagnostics: {},

  updateReading: (vesselId, metricId, value, status, time) =>
    set((prev) => {
      const vessel = prev.vesselDiagnostics[vesselId];
      if (!vessel) return prev;

      const existingHistory = vessel.history[metricId] ?? [];
      const updatedHistory = [
        ...existingHistory.slice(-(MAX_HISTORY_ENTRIES - 1)),
        { time, value },
      ];

      return {
        vesselDiagnostics: {
          ...prev.vesselDiagnostics,
          [vesselId]: {
            ...vessel,
            readings: {
              ...vessel.readings,
              [metricId]: { metricId, value, status, timestamp: time },
            },
            history: {
              ...vessel.history,
              [metricId]: updatedHistory,
            },
          },
        },
      };
    }),

  addAlert: (alert) =>
    set((prev) => {
      const vessel = prev.vesselDiagnostics[alert.vesselId];
      if (!vessel) return prev;

      return {
        vesselDiagnostics: {
          ...prev.vesselDiagnostics,
          [alert.vesselId]: {
            ...vessel,
            alerts: [...vessel.alerts, alert],
          },
        },
      };
    }),

  acknowledgeAlert: (alertId) =>
    set((prev) => {
      const updated = { ...prev.vesselDiagnostics };
      for (const [vesselId, diag] of Object.entries(updated)) {
        const alertIndex = diag.alerts.findIndex((a) => a.id === alertId);
        if (alertIndex !== -1) {
          const updatedAlerts = diag.alerts.map((a) =>
            a.id === alertId ? { ...a, acknowledged: true } : a,
          );
          updated[vesselId] = { ...diag, alerts: updatedAlerts };
          break;
        }
      }
      return { vesselDiagnostics: updated };
    }),

  initDiagnostics: (vesselIds, metrics) =>
    set({
      vesselDiagnostics: Object.fromEntries(
        vesselIds.map((vesselId) => {
          const readings: VesselDiagnostics['readings'] = {};
          const history: VesselDiagnostics['history'] = {};

          for (const metric of metrics) {
            const midpoint = (metric.nominal.min + metric.nominal.max) / 2;
            readings[metric.id] = {
              metricId: metric.id,
              value: midpoint,
              status: 'nominal',
              timestamp: 0,
            };
            history[metric.id] = [{ time: 0, value: midpoint }];
          }

          return [
            vesselId,
            { vesselId, readings, alerts: [], history } satisfies VesselDiagnostics,
          ];
        }),
      ),
    }),
}));
