import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api } from '../api.ts';

// The first things to do in a new account, ticked off from what is already there. It shows the one
// next step, with a bar for how far along you are, and goes away when you hide it.
export function GettingStarted() {
  const client = useQueryClient();
  const setup = useQuery({ queryKey: ['setup'], queryFn: api.setup });
  const hide = useMutation({ mutationFn: api.hideSetup, onSuccess: () => client.invalidateQueries({ queryKey: ['setup'] }) });
  if (!setup.data || setup.data.hidden) return null;
  const { steps } = setup.data;
  const done = steps.filter((step) => step.done).length;
  const next = steps.find((step) => !step.done);
  return (
    <section className="card flex flex-col gap-3 p-4" aria-labelledby="start-heading">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3">
          <h2 id="start-heading" className="section-title">Getting started</h2>
          <span className="badge-accent">{done} of {steps.length}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Link to="/guide" className="text-muted hover:text-ink">How it works</Link>
          <button className="text-muted hover:text-ink" disabled={hide.isPending} onClick={() => hide.mutate()}>Hide</button>
        </div>
      </header>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      {next ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Next: {next.title}</p>
            <p className="text-sm text-muted">{next.detail}</p>
          </div>
          <Link to={next.to} className="button shrink-0">
            {next.label}
          </Link>
        </div>
      ) : (
        <p className="text-sm text-muted">You are all set. Hide this whenever you like.</p>
      )}
      {done > 0 && (
        <ul className="flex flex-wrap gap-1.5 text-xs text-muted">
          {steps.filter((s) => s.done).map((s) => (
            <li key={s.key} className="badge gap-1">
              <span aria-hidden="true" className="text-accent">✓</span>
              {s.title}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
