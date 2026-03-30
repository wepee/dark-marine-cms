import { useEffect } from 'react';
import { useLogStore, type LogEntry } from '../../core/store/logStore';
import { useUIStore } from '../../core/store/uiStore';

const SEVERITY_STYLES: Record<string, string> = {
  info: 'border-[var(--accent)] bg-[var(--accent-dim)]',
  warning: 'border-[var(--warning)] bg-[var(--warning-dim)]',
  critical: 'border-[var(--critical)] bg-[var(--critical-dim)]',
};

const SEVERITY_DOT: Record<string, string> = {
  info: 'bg-[var(--accent)]',
  warning: 'bg-[var(--warning)]',
  critical: 'bg-[var(--critical)] animate-glow-pulse',
};

function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `T+${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function Toast({ entry, onDismiss }: { entry: LogEntry; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 5000);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  return (
    <div
      className={`flex items-start gap-3 px-4 py-3 rounded-lg border-2 backdrop-blur-sm transition-all animate-[slideIn_0.3s_ease-out] ${SEVERITY_STYLES[entry.severity] ?? ''}`}
      style={{ minWidth: 300, maxWidth: 480 }}
    >
      <div className={`w-3 h-3 rounded-full mt-1 shrink-0 ${SEVERITY_DOT[entry.severity] ?? ''}`} />
      <div className="flex-1 min-w-0">
        <div className="text-sm text-[var(--text-primary)] leading-relaxed">{entry.message}</div>
        <div className="text-xs text-[var(--text-dim)] mt-1">{formatTime(entry.timestamp)}</div>
      </div>
      <button
        onClick={onDismiss}
        className="text-[var(--text-dim)] hover:text-[var(--text-primary)] text-base cursor-pointer shrink-0 p-1"
      >
        ✕
      </button>
    </div>
  );
}

export function ToastContainer() {
  const toasts = useLogStore((s) => s.toasts);
  const dismissToast = useLogStore((s) => s.dismissToast);
  const selectedVesselId = useUIStore((s) => s.selectedVesselId);

  if (toasts.length === 0) return null;

  // Position toasts to avoid overlapping with diagnostics panel
  const rightOffset = selectedVesselId ? 'calc(360px + 1rem)' : '1rem';

  return (
    <div className="fixed bottom-20 z-40 flex flex-col gap-2 pointer-events-auto" style={{ right: rightOffset }}>
      {toasts.slice(-4).map((entry) => (
        <Toast key={entry.id} entry={entry} onDismiss={() => dismissToast(entry.id)} />
      ))}
    </div>
  );
}
