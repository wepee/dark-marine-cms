import { create } from 'zustand';

export interface LogEntry {
  id: string;
  timestamp: number;
  severity: 'info' | 'warning' | 'critical';
  vesselId: string | null;
  message: string;
}

interface LogStore {
  entries: LogEntry[];
  toasts: LogEntry[];
  addEntry: (entry: LogEntry, silent?: boolean) => void;
  dismissToast: (id: string) => void;
}

export const useLogStore = create<LogStore>()((set) => ({
  entries: [],
  toasts: [],

  addEntry: (entry, silent = false) =>
    set((prev) => ({
      entries: [...prev.entries, entry],
      toasts: silent ? prev.toasts : [...prev.toasts, entry],
    })),

  dismissToast: (id) =>
    set((prev) => ({
      toasts: prev.toasts.filter((t) => t.id !== id),
    })),
}));
