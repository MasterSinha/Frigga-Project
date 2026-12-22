import { cn } from '../../utils/cn';

export function Tooltip({ content, children, position = 'top', className }) {
  const posClasses =
    position === 'bottom'
      ? 'top-full mt-1.5 left-1/2 -translate-x-1/2'
      : 'bottom-full mb-1.5 left-1/2 -translate-x-1/2';

  return (
    <span className={cn('group relative inline-flex', className)}>
      {children}
      {content && (
        <span
          role="tooltip"
          className={cn(
            'pointer-events-none absolute z-50 hidden whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-primary)] shadow-md group-hover:block group-focus-within:block',
            posClasses
          )}
        >
          {content}
        </span>
      )}
    </span>
  );
}
