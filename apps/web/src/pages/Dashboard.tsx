import { formatAmount } from '@ledgerly/core/money';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { api, isMoneyAccount, type Account } from '../api.ts';
import { Attention } from '../components/Attention.tsx';
import { CheckIn } from '../components/CheckIn.tsx';
import { GettingStarted } from '../components/GettingStarted.tsx';
import { Hint } from '../components/Hint.tsx';
import { owedLabel } from '../plain.ts';

function monthRange(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  return {
    from: `${year}-${pad(month)}-01`,
    to: `${year}-${pad(month)}-${pad(lastDay)}`,
    label: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
  };
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: 'good' | 'bad' }) {
  return (
    <div className="card flex items-baseline justify-between gap-3 px-4 py-3 sm:block sm:p-4">
      <p className="eyebrow">{label}</p>
      <p className={`text-lg font-semibold tracking-tight sm:mt-1.5 sm:text-2xl ${tone === 'good' ? 'text-accent' : tone === 'bad' ? 'text-danger' : ''}`}>
        {value === undefined ? '…' : formatAmount(value)}
      </p>
    </div>
  );
}

function AccountGroup({ title, total, accounts }: { title: string; total: number; accounts: Account[] }) {
  if (accounts.length === 0) return null;
  return (
    <div className="card overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        <p className="text-sm text-muted">{formatAmount(total)}</p>
      </div>
      <ul className="divide-y divide-line">
        {accounts.map((account) => {
          const owed = owedLabel(account.type, account.balance);
          return (
            <li key={account.id} className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
              <span className="min-w-0 truncate">{account.name}</span>
              <span className="shrink-0">
                {formatAmount(owed?.amount ?? account.balance, account.currency)}
                {owed && <span className="ml-1.5 text-xs text-muted">{owed.word}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function DashboardPage() {
  const { from, to, label } = monthRange();
  const netWorth = useQuery({ queryKey: ['net-worth'], queryFn: api.netWorth });
  const cashFlow = useQuery({ queryKey: ['cash-flow', from, to], queryFn: () => api.cashFlow(from, to) });
  const accounts = useQuery({ queryKey: ['accounts'], queryFn: api.accounts });
  const money = accounts.data?.filter(isMoneyAccount) ?? [];
  const have = money.filter((a) => a.type === 'asset');
  const owe = money.filter((a) => a.type === 'liability');

  if (netWorth.isError) return <p className="text-sm text-danger">{netWorth.error.message}</p>;

  return (
    <div className="flex flex-col gap-7">
      <section className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <p className="eyebrow">Net worth</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight md:text-5xl">{netWorth.data ? formatAmount(netWorth.data.netWorth) : '…'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            {netWorth.data && (
              <>
                <span>{formatAmount(netWorth.data.assets)} in assets</span>
                <span>{formatAmount(netWorth.data.liabilities)} owed</span>
              </>
            )}
            <Hint compact title="What is net worth?">
              <p>Everything you own (bank balances, cash, mutual funds, deposits) minus everything you owe (credit card balances, loans).</p>
              <p>Spending on a credit card lowers it straight away, because you owe more. Paying the card bill does not change it. A market rise in your funds raises it without any transaction.</p>
            </Hint>
          </div>
        </div>
        <nav aria-label="Common tasks" className="flex flex-wrap gap-2">
          <Link to="/add" className="button">Add a transaction</Link>
          <Link to="/import" className="button-quiet">Import statements</Link>
          <Link to="/ask" className="button-quiet">Ask the coach</Link>
        </nav>
      </section>

      <section aria-labelledby="month-heading" className="flex flex-col gap-3">
        <h2 id="month-heading" className="section-title">{label}</h2>
        <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
          <Stat label="Income" value={cashFlow.data?.income} />
          <Stat label="Spending" value={cashFlow.data?.expenses} />
          <Stat label="Saved" value={cashFlow.data?.net} tone={cashFlow.data ? (cashFlow.data.net >= 0 ? 'good' : 'bad') : undefined} />
        </div>
        <Hint title="How are these worked out?">
          <p><strong>Income</strong> is salary, interest and other money coming in. <strong>Spending</strong> is what you used up, including card purchases. <strong>Saved</strong> is income minus spending, so money you put into a SIP counts as saved.</p>
          <p>Paying a card bill, repaying a loan and moving money between your own accounts are not spending.</p>
        </Hint>
      </section>

      <GettingStarted />

      <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-7">
          <Attention />
          <CheckIn />
        </div>

        <section aria-labelledby="accounts-heading" className="flex min-w-0 flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="accounts-heading" className="section-title">Accounts and cards</h2>
            <Link to="/accounts" className="text-sm text-muted hover:text-ink">Manage</Link>
          </div>
          {accounts.isSuccess && money.length === 0 ? (
            <div className="card p-5 text-sm text-muted">
              No accounts yet. <Link to="/accounts" className="text-accent underline">Add your first account or card</Link> to start tracking.
            </div>
          ) : (
            <>
              <AccountGroup title="What you have" total={have.reduce((t, a) => t + a.balance, 0)} accounts={have} />
              <AccountGroup title="What you owe" total={owe.reduce((t, a) => t + Math.max(a.balance, 0), 0)} accounts={owe} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
