import { create } from 'zustand';

export interface CriticalAlert {
  id: string;
  vesselId: string;
  title: string;
  message: string;
  timestamp: number;
  actions: CriticalAlertAction[];
}

export interface CriticalAlertAction {
  label: string;
  icon: string;
  variant: 'primary' | 'danger' | 'warning';
  action: () => void;
}

interface AlertStore {
  queue: CriticalAlert[];
  push: (alert: CriticalAlert) => void;
  dismiss: (id: string) => void;
}

export const useAlertStore = create<AlertStore>()((set) => ({
  queue: [],

  push: (alert) =>
    set((prev) => ({
      queue: [...prev.queue, alert],
    })),

  dismiss: (id) =>
    set((prev) => ({
      queue: prev.queue.filter((a) => a.id !== id),
    })),
}));
