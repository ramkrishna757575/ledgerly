import { useQuery } from '@tanstack/react-query';
import { api } from '../api.ts';
import { TabBar } from './TabBar.tsx';

type Tab = { to: string; label: string; admin?: boolean; ownerOnly?: boolean };

export const SECTIONS = {
  organise: [
    { to: '/categories', label: 'Categories' },
    { to: '/rules', label: 'Rules' },
  ],
  automation: [
    { to: '/alerts', label: 'Alerts', ownerOnly: true },
    { to: '/agents', label: 'Agents', ownerOnly: true },
    { to: '/activity', label: 'Change log' },
  ],
  settings: [
    { to: '/settings', label: 'General', ownerOnly: true },
    { to: '/backups', label: 'Backups and export', ownerOnly: true },
    { to: '/users', label: 'People and password' },
    { to: '/admin', label: 'Site overview', admin: true },
  ],
} satisfies Record<string, Tab[]>;

const TITLES = { organise: 'Categories and rules', automation: 'Alerts and agents', settings: 'Settings' } satisfies Record<keyof typeof SECTIONS, string>;

// Pages that belong together share one heading and one row of tabs.
export function SectionTabs({ section }: { section: keyof typeof SECTIONS }) {
  const auth = useQuery({ queryKey: ['auth'], queryFn: api.authStatus });
  const tabs: Tab[] = SECTIONS[section].filter((t: Tab) => (!t.admin || (auth.data?.multiUser && auth.data.isAdmin)) && !(t.ownerOnly && auth.data?.viewing));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="page-title">{TITLES[section]}</h1>
      <TabBar label={TITLES[section]} tabs={tabs} />
    </div>
  );
}
