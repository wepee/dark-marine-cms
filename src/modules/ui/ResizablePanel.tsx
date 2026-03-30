import { useCallback, useRef, type ReactNode } from 'react';

interface ResizablePanelProps {
  children: ReactNode;
  side: 'left' | 'right';
  defaultWidth: number;
  minWidth?: number;
  maxWidth?: number;
  className?: string;
}

/**
 * Panel with a draggable resize handle on the inner edge.
 * - side="left" → handle on the right edge (panel is on the left of the screen)
 * - side="right" → handle on the left edge (panel is on the right of the screen)
 */
export function ResizablePanel({
  children,
  side,
  defaultWidth,
  minWidth = 200,
  maxWidth = 600,
  className = '',
}: ResizablePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const widthRef = useRef(defaultWidth);

  const onMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      const startX = e.clientX;
      const startWidth = widthRef.current;

      const onMouseMove = (ev: MouseEvent) => {
        const delta = side === 'left'
          ? ev.clientX - startX
          : startX - ev.clientX;
        const newWidth = Math.min(maxWidth, Math.max(minWidth, startWidth + delta));
        widthRef.current = newWidth;
        if (panelRef.current) {
          panelRef.current.style.width = `${newWidth}px`;
        }
      };

      const onMouseUp = () => {
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    },
    [side, minWidth, maxWidth],
  );

  return (
    <div
      ref={panelRef}
      className={`relative flex-shrink-0 ${className}`}
      style={{ width: defaultWidth }}
    >
      {children}

      {/* Resize handle */}
      <div
        onMouseDown={onMouseDown}
        className={`absolute top-0 bottom-0 w-1 cursor-col-resize z-20 hover:bg-[var(--accent)] transition-colors ${
          side === 'left' ? 'right-0' : 'left-0'
        }`}
        style={{ opacity: 0.3 }}
        onMouseEnter={(e) => { (e.target as HTMLElement).style.opacity = '0.8'; }}
        onMouseLeave={(e) => { (e.target as HTMLElement).style.opacity = '0.3'; }}
      />
    </div>
  );
}
