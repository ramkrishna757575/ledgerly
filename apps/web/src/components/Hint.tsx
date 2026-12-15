import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

// A short explanation that stays out of the way until it is asked for. `compact` shows only the
// small "i", for lists where a line of text under every item would be noise.
export function Hint({ title = 'What does this mean?', compact = false, children }: { title?: string; compact?: boolean; children: ReactNode }) {
  return (
    <details className="group text-sm">
      <summary
        title={compact ? title : undefined}
        aria-label={compact ? title : undefined}
        className="inline-flex cursor-pointer list-none items-center gap-1.5 text-muted transition-colors hover:text-ink [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden="true" className="inline-flex size-4 items-center justify-center rounded-full border border-current text-[10px] leading-none font-semibold italic group-open:bg-surface-2">i</span>
        {!compact && <span className="text-xs">{title}</span>}
      </summary>
      <div className="mt-2 flex max-w-2xl flex-col gap-2 rounded-lg bg-surface-2 p-3 text-muted">
        {children}
        <p>
          More examples in the <Link to="/guide" className="text-accent underline">guide</Link>.
        </p>
      </div>
    </details>
  );
}
