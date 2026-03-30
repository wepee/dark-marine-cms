import { useAlertStore } from '../../core/store/alertStore';

const VARIANT_STYLES = {
  primary: 'bg-[var(--accent)] text-[var(--bg-primary)] hover:brightness-110 shadow-[var(--glow-green)]',
  danger: 'bg-[var(--critical)] text-white hover:brightness-110 shadow-[var(--glow-red)]',
  warning: 'bg-[var(--warning)] text-[var(--bg-primary)] hover:brightness-110 shadow-[var(--glow-amber)]',
};

export function CriticalAlertModal() {
  const queue = useAlertStore((s) => s.queue);
  const dismiss = useAlertStore((s) => s.dismiss);

  if (queue.length === 0) return null;

  const alert = queue[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center animate-fade-in" style={{ backgroundColor: 'rgba(10, 15, 10, 0.75)' }}>
      {/* Remaining alerts indicator */}
      {queue.length > 1 && (
        <div className="absolute top-6 right-6 text-sm text-[var(--text-dim)] tracking-wider">
          +{queue.length - 1} ALERT{queue.length > 2 ? 'S' : ''}
        </div>
      )}

      <div className="animate-scale-in animate-pulse-critical max-w-lg w-full mx-6 rounded-xl border-2 border-[var(--critical)] bg-[var(--bg-panel)] p-8">
        {/* Severity badge */}
        <div className="flex items-center gap-3 mb-4">
          <span className="block w-4 h-4 rounded-full bg-[var(--critical)] animate-glow-pulse" />
          <span className="text-base font-bold text-[var(--critical)] tracking-widest uppercase">
            CRITICAL
          </span>
          {alert.vesselId && (
            <span className="ml-auto text-base font-bold text-[var(--text-primary)] tracking-wider">
              {alert.vesselId.toUpperCase()}
            </span>
          )}
        </div>

        {/* Title */}
        <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-wider mb-3">
          {alert.title}
        </h2>

        {/* Message */}
        <p className="text-base text-[var(--text-secondary)] leading-relaxed mb-8">
          {alert.message}
        </p>

        {/* Action buttons — BIG */}
        <div className="flex gap-4">
          {alert.actions.map((action, i) => (
            <button
              key={i}
              onClick={() => {
                action.action();
                dismiss(alert.id);
              }}
              className={`
                flex-1 flex items-center justify-center gap-3
                min-h-[56px] px-6 py-4 rounded-lg
                text-base font-bold tracking-wider uppercase
                cursor-pointer transition-all border-0
                ${VARIANT_STYLES[action.variant]}
              `}
            >
              <span className="text-xl">{action.icon}</span>
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
