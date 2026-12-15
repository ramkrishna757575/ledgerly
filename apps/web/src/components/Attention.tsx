import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { api, type Insight } from '../api.ts';
import { INSIGHT_HELP } from '../insightHelp.ts';
import { Hint } from './Hint.tsx';

const SHOWN = 3;

// What Ledgerly found wrong or worth a look in your own books. A finding with a
// safe fix has a button for it; the rest point to where it can be sorted out.
export function Attention() {
  const client = useQueryClient();
  const navigate = useNavigate();
  const insights = useQuery({ queryKey: ['insights'], queryFn: api.insights });
  const [notice, setNotice] = useState('');
  const [all, setAll] = useState(false);

  const fix = useMutation({
    mutationFn: (key: string) => api.fixInsight(key),
    onSuccess: ({ message }) => {
      setNotice(message);
      client.invalidateQueries();
    },
  });
  const dismiss = useMutation({
    mutationFn: (key: string) => api.dismissInsight(key),
    onSuccess: () => client.invalidateQueries({ queryKey: ['insights'] }),
  });

  const items = insights.data ?? [];
  const shown = all ? items : items.slice(0, SHOWN);
  if (items.length === 0 && !notice) return null;

  function act(insight: Insight) {
    const { action } = insight;
    if (!action) return;
    if (action.type === 'fix') {
      if (window.confirm(`${action.label}?\n\n${action.note}`)) fix.mutate(insight.key);
    } else {
      navigate({ to: action.to, search: action.search } as never);
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="attention-heading">
      <h2 id="attention-heading" className="section-title">
        Needs attention{items.length > 0 && ` (${items.length})`}
      </h2>
      {notice && (
        <p className="card p-4 text-sm" role="status">
          {notice}
        </p>
      )}
      {(fix.isError || dismiss.isError) && <p className="text-sm text-danger">{(fix.error ?? dismiss.error)?.message}</p>}
      {items.length > 0 && (
        <ul className="card divide-y divide-line">
          {shown.map((insight) => (
            <li key={insight.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 gap-3">
                <span
                  aria-hidden="true"
                  title={insight.severity === 'attention' ? 'Needs attention' : 'Worth a look'}
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${insight.severity === 'attention' ? 'bg-danger' : 'bg-warn'}`}
                />
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-medium">
                    <span className="sr-only">{insight.severity === 'attention' ? 'Needs attention: ' : 'Worth a look: '}</span>
                    {insight.title}
                    {INSIGHT_HELP[insight.kind] && (
                      <Hint compact title="What does this mean?">
                        {INSIGHT_HELP[insight.kind].map((line) => (
                          <p key={line}>{line}</p>
                        ))}
                      </Hint>
                    )}
                  </p>
                  <p className="mt-0.5 text-sm text-muted">{insight.detail}</p>
                  {insight.action?.type === 'fix' && <p className="mt-0.5 text-xs text-muted">{insight.action.note}</p>}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {insight.action && (
                  <button className={insight.action.type === 'fix' ? 'button' : 'button-quiet'} disabled={fix.isPending} onClick={() => act(insight)}>
                    {insight.action.label}
                  </button>
                )}
                <button className="button-ghost" title="Not a problem. Hide this." disabled={dismiss.isPending} onClick={() => dismiss.mutate(insight.key)}>
                  Dismiss
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && (
        <button className="button-ghost self-start" onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show ${items.length - SHOWN} more`}
        </button>
      )}
    </section>
  );
}
