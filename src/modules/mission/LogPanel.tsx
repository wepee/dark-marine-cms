import { useRef, useEffect, useState } from 'react';
import { useLogStore } from '../../core/store/logStore';

const SEVERITY_DOT: Record<string, string> = {
  info: 'bg-[var(--accent)]',
  warning: 'bg-[var(--warning)]',
  critical: 'bg-[var(--critical)] animate-glow-pulse',
};

const SEVERITY_TEXT: Record<string, string> = {
  info: 'text-[var(--text-secondary)]',
  warning: 'text-[var(--warning)]',
  critical: 'text-[var(--critical)]',
};

function formatTime(s: number) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `T+${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function LogPanel() {
  const entries = useLogStore((s) => s.entries);
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isHovering, setIsHovering] = useState(false);

  // Auto-scroll to bottom only when not hovering
  useEffect(() => {
    if (!isHovering) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [entries.length, isHovering]);

  return (
    <div data-tutorial="event-log" className="flex flex-col h-full animate-slide-in-left">
      <div className="px-4 py-3 border-b border-[var(--border)]">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold tracking-widest uppercase text-[var(--text-dim)]">
            EVENT LOG
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {entries.length} {entries.length === 1 ? 'event' : 'events'}
          </span>
        </div>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto"
        onMouseEnter={() => setIsHovering(true)}
        onMouseLeave={() => setIsHovering(false)}
      >
        {entries.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <span className="text-sm text-[var(--text-muted)] tracking-wider uppercase">
              No events yet
            </span>
          </div>
        ) : (
          <div className="flex flex-col">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="flex items-start gap-3 px-4 py-3 border-b border-[var(--border)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <div className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${SEVERITY_DOT[entry.severity] ?? ''}`} />
                <div className="flex-1 min-w-0">
                  <div className={`text-sm leading-relaxed ${SEVERITY_TEXT[entry.severity] ?? ''}`}>
                    {entry.message}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-1">
                    {formatTime(entry.timestamp)}
                    {entry.vesselId && <span className="ml-2 text-[var(--text-dim)] font-bold">{entry.vesselId.toUpperCase()}</span>}
                  </div>
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>
    </div>
  );
}
