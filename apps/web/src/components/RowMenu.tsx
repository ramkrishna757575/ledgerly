import { useEffect, useRef, type ReactNode } from 'react';

// The "⋯" at the end of a row: the occasional actions, out of sight until wanted. It closes when an
// item is chosen, when you click elsewhere, or on Escape.
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (event: Event) => {
      const el = ref.current;
      if (el?.open && !(event.target instanceof Node && el.contains(event.target))) el.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && ref.current?.open) ref.current.open = false;
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={label} title={label} className="button-ghost list-none px-2 text-lg leading-none [&::-webkit-details-marker]:hidden">
        ⋯
      </summary>
      <div
        role="menu"
        className="absolute right-0 z-20 mt-1 flex w-56 flex-col rounded-lg border border-line bg-surface p-1 shadow-lg"
        onClick={(event) => {
          if (event.target instanceof Element && event.target.closest('button') && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
