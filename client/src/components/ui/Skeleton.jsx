import { cn } from '../../utils/cn';

export function Skeleton({ className }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-md bg-slate-200/80 dark:bg-zinc-800/80',
        className
      )}
    />
  );
}
