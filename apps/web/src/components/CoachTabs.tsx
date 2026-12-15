import { TabBar } from './TabBar.tsx';

// Review and Ask are two ways of talking to the same coach, so they share one heading.
export function CoachTabs() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="page-title">Coach</h1>
      <TabBar
        label="Coach"
        tabs={[
          { to: '/analysis', label: 'Review' },
          { to: '/ask', label: 'Ask a question' },
        ]}
      />
    </div>
  );
}
