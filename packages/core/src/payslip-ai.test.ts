import { openDb, type Db } from '@ledgerly/db';
import { beforeEach, describe, expect, it } from 'vitest';
import { maskPayslip, needsHelp, readPayslip, setAiPayslips } from './payslip-ai.ts';
import { parsePayslipText } from './payslips.ts';

const AI = { provider: 'openai' as const, model: 'm', baseUrl: 'http://localhost:11434/v1' };

// Wording the fixed rules do not know, with ids that must not leave.
const ODD = `ZENITH SYSTEMS PRIVATE LIMITED
Salary Statement for November 2026
Employee: A SHARMA   PAN ABCDE1234F   mail a.sharma@zenith.example
Bank account 123456789012345   UAN 100200300400
Wages                      90,000.00
Allowances                 30,000.00
Total Pay                 120,000.00
Income Tax Withheld        10,000.00
Retirement Fund             5,000.00
Amount Paid to Bank       105,000.00
`;

const GOOD = { month: '2026-11', employer: 'ZENITH SYSTEMS PRIVATE LIMITED', gross: 120000, net: 105000, deductions: [{ label: 'Income Tax Withheld', kind: 'tax', amount: 10000 }, { label: 'Retirement Fund', kind: 'pf', amount: 5000 }] };

function script(...replies: unknown[]) {
  let i = 0;
  const sent: string[] = [];
  const fetcher = (async (_u: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)).messages[1].content);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(replies[Math.min(i++, replies.length - 1)]) } }] }), { status: 200 });
  }) as unknown as typeof fetch;
  return { fetcher, sent };
}

let db: Db;
beforeEach(() => {
  db = openDb(':memory:');
});

describe('asking a model to read a payslip the rules cannot', () => {
  it('is not asked when the rules read it and the figures add up', async () => {
    const slip = 'Pay Slip for the month of October 2026\nEarnings\nGross Salary 1,20,000.00\nProfessional Tax 200.00\nTotal Deductions 200.00\nNet Pay 1,19,800.00';
    const draft = parsePayslipText(slip);
    expect(needsHelp(draft)).toBe(false);
    setAiPayslips(db, true);
    const { fetcher, sent } = script(GOOD);
    expect((await readPayslip(db, AI, slip, draft, fetcher)).help).toBe('none');
    expect(sent).toEqual([]);
  });

  it('is not asked until the person has turned it on, and says so', async () => {
    const draft = parsePayslipText(ODD);
    expect(needsHelp(draft)).toBe(true);
    const { fetcher, sent } = script(GOOD);
    expect((await readPayslip(db, AI, ODD, draft, fetcher)).help).toBe('off');
    expect((await readPayslip(db, null, ODD, draft, fetcher)).help).toBe('off');
    expect(sent).toEqual([]);
  });

  it('uses figures that add up to the net pay and are printed on the page, after blanking ids', async () => {
    setAiPayslips(db, true);
    const { fetcher, sent } = script(GOOD);
    const out = await readPayslip(db, AI, ODD, parsePayslipText(ODD), fetcher);
    expect(out).toMatchObject({ help: 'used', month: '2026-11', employer: 'Zenith Systems Private Limited', gross: 12_000_000, net: 10_500_000 });
    expect(out.deductions.map((d) => [d.kind, d.amount])).toEqual([['tax', 1_000_000], ['pf', 500_000]]);
    expect(out.notes[0]).toMatch(/Filled in by the model/);
    for (const secret of ['ABCDE1234F', 'a.sharma@zenith.example', '123456789012345', '100200300400']) expect(sent[0]).not.toContain(secret);
    expect(sent[0]).toContain('Total Pay');
  });

  it('asks again when the figures do not add up, and refuses a figure that is not on the page', async () => {
    setAiPayslips(db, true);
    const wrong = { ...GOOD, deductions: [{ label: 'Tax', kind: 'tax', amount: 10000 }, { label: 'Fund', kind: 'pf', amount: 6000 }] };
    const retried = script(wrong, GOOD);
    expect((await readPayslip(db, AI, ODD, parsePayslipText(ODD), retried.fetcher)).help).toBe('used');
    expect(retried.sent[1]).toMatch(/did not hold up/);

    const invented = { ...GOOD, deductions: [{ label: 'Tax', kind: 'tax', amount: 12345 }], net: null };
    const failed = await readPayslip(db, AI, ODD, parsePayslipText(ODD), script(invented).fetcher);
    expect(failed.help).toBe('failed');
    expect(failed.notes.join(' ')).toMatch(/could not read it either/);
  });

  it('blanks long numbers, PAN, Aadhaar and email but leaves the salary lines', () => {
    const masked = maskPayslip('Aadhaar 2708 4236 9826 PAN ABCDE1234F x@y.in acct 1234567890123 Basic 171,069.00');
    expect(masked).toBe('Aadhaar # PAN PAN EMAIL acct ############# Basic 171,069.00');
  });
});
