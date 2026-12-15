import { Link } from '@tanstack/react-router';

// Tabs that are really separate pages, drawn the usual way: a line under them, and a bar under the
// one you are on.
export function TabBar({ label, tabs }: { label: string; tabs: { to: string; label: string }[] }) {
  return (
    <nav aria-label={label} className="-mb-px flex gap-5 overflow-x-auto border-b border-line [scrollbar-width:none]">
      {tabs.map((t) => (
        <Link
          key={t.to}
          to={t.to as never}
          className="-mb-px border-b-2 border-transparent pt-1 pb-2.5 text-sm whitespace-nowrap text-muted transition-colors hover:text-ink"
          activeProps={{ className: 'border-accent! font-medium text-ink!' }}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
