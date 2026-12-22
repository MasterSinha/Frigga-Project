import { cn } from '../../utils/cn';

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-7 w-7 text-xs',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
};

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ name, src, size = 'md', className }) {
  if (src) {
    return (
      <img
        src={src}
        alt={name || 'User avatar'}
        className={cn(
          'rounded-full object-cover border border-[var(--border-subtle)] shrink-0',
          SIZES[size] || SIZES.md,
          className
        )}
      />
    );
  }

  return (
    <span
      aria-label={name || 'User'}
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 font-semibold border border-indigo-500/20 shrink-0 select-none',
        SIZES[size] || SIZES.md,
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}
