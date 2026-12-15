import { accounts, documents, importBatches, openDb, stagedTransactions, type Db } from '@ledgerly/db';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { stageStatement } from './imports/batches.ts';
import { learnParser, setAiParsers } from './imports/learn.ts';
import { looksLikePayslip, PAYSLIP_HINT } from './payslips.ts';
import { commitBatch, createAccount, createPayslip, createTransaction, deletePayslip, ensureStarterCategories, getBalances, getCashFlow, listPayslips, listTransactions, parsePayslipText, payslipTotals, seedDefaults } from './index.ts';

const SLIP = `
ACME TECHNOLOGIES PVT LTD
Pay Slip for the month of October 2026
Employee: A. Sharma          PAN: XXXXX1234X

Earnings                          Deductions
Basic              60,000.00      Provident Fund      7,200.00
HRA                30,000.00      Professional Tax      200.00
Special Allowance  30,000.00      Income Tax (TDS)   12,500.00
Gross Salary      1,20,000.00     Total Deductions   19,900.00
                                  Employer PF (not deducted)  7,200.00
Net Pay            1,00,100.00
`;

describe('a payslip given to the statement upload', () => {
  const file = { sha256: 'slip', filename: 'slip.pdf', mimeType: 'application/pdf', size: 1, storedName: 'slip.pdf' };

  it('is recognised, and pointed to Payslips instead of reported as an unknown bank', () => {
    expect(looksLikePayslip(SLIP)).toBe(true);
    expect(looksLikePayslip('Statement of Account\nDate Narration Debit Credit Balance')).toBe(false);
    const db = openDb(':memory:');
    seedDefaults(db);
    expect(() => stageStatement(db, { text: SLIP, file })).toThrow(PAYSLIP_HINT);
    expect(() => stageStatement(db, { text: 'something else entirely', file })).toThrow(/not supported yet/);
  });

  it('is never sent to a model to learn as a bank layout', async () => {
    const db = openDb(':memory:');
    seedDefaults(db);
    setAiParsers(db, true);
    let called = false;
    const fetcher = (async () => { called = true; return new Response('{}'); }) as unknown as typeof fetch;
    await expect(learnParser(db, { provider: 'openai', model: 'm', baseUrl: 'http://localhost:1/v1' }, SLIP, fetcher)).rejects.toThrow(PAYSLIP_HINT);
    expect(called).toBe(false);
  });
});

// A layout with the employer on top and an account number printed beside the PF label.
const SLIP_WITH_IDS = `
                    DEMO SYSTEMS PRIVATE LIMITED
              1 Demo Road, Demo City
                    Pay Slip For the Month of Nov-2026
Employee Name       : A SHARMA                         Employee Code          :1
PF A/c No           : ABCDE12345670000010001           Bank A/c No.           : 123456789012345
Bank Name           : DEMO BANK                        UAN                    : 100000000001

Earnings                   Actual Salary       Amount Rs.     Deductions                     Actual Salary     Amount Rs.
BASIC SALARY                 100,000.00       100,000.00    PF                                   3,000.00          3,000.00
HRA                           50,000.00        50,000.00    PROFESSIONAL TAX                        200.00           200.00
SPECIAL ALLOWANCE             20,000.00        20,000.00    TDS                                  15,000.00         15,000.00
Total Earnings               170,000.00       170,000.00    Total Deductions                     18,200.00         18,200.00
Net Pay      : Rs. 151,800.00
`;

describe('reading a payslip with ids printed beside the labels', () => {
  const draft = parsePayslipText(SLIP_WITH_IDS);

  it('takes the deduction from its row, not the PF or bank account number', () => {
    expect(draft.deductions.map((d) => [d.kind, d.amount])).toEqual([['tax', 1_500_000], ['pf', 300_000], ['professional_tax', 20_000]]);
    expect(draft.gross! - draft.deductions.reduce((s, d) => s + d.amount, 0)).toBe(draft.net);
    expect(draft.notes).toEqual([]);
  });

  it('names the employer from the top, in words rather than capitals', () => {
    expect(draft.employer).toBe('Demo Systems Private Limited');
    expect(parsePayslipText(SLIP).employer).toBe('Acme Technologies Pvt Ltd');
    expect(parsePayslipText('Pay Slip\nCompany: Example Traders LLP\nNet Pay 10,000.00').employer).toBe('Example Traders LLP');
    expect(parsePayslipText('Pay slip\nNet Pay 10,000.00').employer).toBeNull();
  });

  it('does not accept a number as large as the pay itself as a deduction', () => {
    const odd = SLIP_WITH_IDS.replace('3,000.00          3,000.00', '99,999,999.00      99,999,999.00');
    expect(parsePayslipText(odd).deductions.some((d) => d.kind === 'pf' && d.amount > 17_000_000)).toBe(false);
  });
});

describe('reading a payslip', () => {
  it('finds the month, the gross, the net, and the deductions, and names what it found', () => {
    const draft = parsePayslipText(SLIP);
    expect(draft.month).toBe('2026-10');
    expect(draft.gross).toBe(12_000_000);
    expect(draft.net).toBe(10_010_000);
    expect(draft.notes).toEqual([]);
    const byKind = Object.fromEntries(draft.deductions.map((d) => [d.kind, d.amount]));
    expect(byKind).toMatchObject({ tax: 1_250_000, professional_tax: 20_000 });
    expect(byKind.pf).toBe(720_000); // the employee's share, not the employer's line
    expect(draft.deductions.reduce((s, d) => s + d.amount, 0)).toBe(1_990_000);
  });

  it('says what it could not find, so the person fills it in', () => {
    const draft = parsePayslipText('Some other layout\nBasic 50,000');
    expect(draft.notes).toEqual(expect.arrayContaining(['Could not find the month', 'Could not find the gross pay', 'Could not find the net pay']));
  });
});

let db: Db;
let bank: number;
beforeEach(() => {
  db = openDb(':memory:');
  seedDefaults(db);
  ensureStarterCategories(db);
  bank = createAccount(db, { name: 'Axis Savings', type: 'asset', subtype: 'bank' }).id;
});
const slip = (over = {}) => ({ month: '2026-10', employer: 'Acme', accountId: bank, gross: 12_000_000, deductions: [{ label: 'Provident fund', kind: 'pf' as const, amount: 720_000 }, { label: 'Income tax', kind: 'tax' as const, amount: 1_250_000 }, { label: 'Professional tax', kind: 'professional_tax' as const, amount: 20_000 }], ...over });

describe('a payslip added after the bank statement is already imported', () => {
  const NET = 12_000_000 - 1_990_000;
  // What an import makes of a salary credit: a plain credit to Other Income, linked to its statement.
  function importedCredit(over: { date?: string; amount?: number; payee?: string } = {}) {
    const income = db.select().from(accounts).where(eq(accounts.name, 'Other Income')).get()!.id;
    return createTransaction(db, { date: over.date ?? '2026-10-24', description: over.payee ?? 'Acme', payee: over.payee ?? 'Acme', notes: 'NEFT-ACME-SALARY', source: 'import:7', postings: [{ accountId: bank, amount: over.amount ?? NET }, { accountId: income, amount: -(over.amount ?? NET) }] });
  }

  it('turns the bank credit into the split entry, so the salary is counted once', () => {
    const credit = importedCredit();
    const made = createPayslip(db, slip());
    expect(made.adopted).toBe(true);
    expect(made.transactionId).toBe(credit.id);
    const all = listTransactions(db, {}).items;
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ date: '2026-10-24', description: 'Salary 2026-10', source: 'import:7' });
    expect(all[0]!.notes).toContain('NEFT-ACME-SALARY'); // the bank's wording is kept
    expect(all[0]!.postings).toHaveLength(5);
    expect(getBalances(db).find((b) => b.id === bank)!.balance).toBe(NET); // not twice
    expect(getCashFlow(db, { from: '2026-10-01', to: '2026-10-31' }).income).toBe(12_000_000);
  });

  it('puts the credit back as it was when the payslip is removed, and never deletes the bank\'s entry', () => {
    const credit = importedCredit();
    const made = createPayslip(db, slip());
    deletePayslip(db, made.id);
    const entry = listTransactions(db, {}).items.find((t) => t.id === credit.id)!;
    expect(entry.postings).toHaveLength(2);
    expect(entry.source).toBe('import:7');
    expect(getBalances(db).find((b) => b.id === bank)!.balance).toBe(NET);
  });

  it('adds a new entry when nothing clearly matches: another amount, too early or late, or two candidates', () => {
    importedCredit({ amount: NET + 100 }); // not the net pay
    importedCredit({ date: '2026-09-20' }); // before the month
    importedCredit({ date: '2026-11-20' }); // well after
    expect(createPayslip(db, slip()).adopted).toBe(false);

    const two = openDb(':memory:');
    seedDefaults(two);
    ensureStarterCategories(two);
    const b = createAccount(two, { name: 'Axis', type: 'asset', subtype: 'bank' }).id;
    const inc = createAccount(two, { name: 'Misc', type: 'income' }).id;
    for (const payee of ['Somebody', 'Other']) createTransaction(two, { date: '2026-10-24', description: payee, payee, source: 'import:1', postings: [{ accountId: b, amount: NET }, { accountId: inc, amount: -NET }] });
    expect(createPayslip(two, slip({ accountId: b })).adopted).toBe(false);
  });

  it('prefers the credit from the employer when two have the same amount', () => {
    importedCredit({ payee: 'Somebody Else' });
    const mine = importedCredit({ payee: 'Acme Technologies' });
    expect(createPayslip(db, slip()).transactionId).toBe(mine.id);
  });

  it('still adds an entry when no statement has the credit yet, to be taken over later', () => {
    const made = createPayslip(db, slip());
    expect(made.adopted).toBe(false);
    expect(listTransactions(db, {}).items[0]!.source).toBe('payslip:2026-10');
  });
});

describe('recording a payslip', () => {
  it('books the full salary and splits out the deductions, so only the net reaches the bank', () => {
    const made = createPayslip(db, slip());
    expect(made.net).toBe(12_000_000 - 1_990_000);
    expect(getBalances(db).find((b) => b.id === bank)!.balance).toBe(made.net);
    const flow = getCashFlow(db, { from: '2026-10-01', to: '2026-10-31' });
    expect(flow.income).toBe(12_000_000); // the whole salary, not only what reached the bank
    expect(flow.expenses).toBe(1_250_000 + 20_000); // tax; PF is saved, not spent
    expect(getBalances(db).find((b) => b.name === 'Provident Fund')!.balance).toBe(720_000);
    expect(listPayslips(db)).toHaveLength(1);
  });

  it('refuses a month that is already there, deductions larger than the pay, and a non-bank account', () => {
    createPayslip(db, slip());
    expect(() => createPayslip(db, slip())).toThrow(/already recorded/);
    expect(() => createPayslip(db, slip({ month: '2026-11', deductions: [{ label: 'x', kind: 'other', amount: 13_000_000 }] }))).toThrow(/more than the gross/);
    expect(() => createPayslip(db, slip({ month: '2026-12', accountId: 99999 }))).toThrow(/bank account/);
  });

  it('is taken over by the bank statement that shows the credit, keeping the split', () => {
    const made = createPayslip(db, slip());
    const doc = db.insert(documents).values({ sha256: 'a', filename: 's.pdf', mimeType: 'application/pdf', size: 1, storedName: 'a.pdf' }).returning().get();
    const batch = db.insert(importBatches).values({ documentId: doc.id, accountId: bank, adapterId: 'x', accountKind: 'bank', reconciliation: 'ok' }).returning().get();
    db.insert(stagedTransactions).values({ batchId: batch.id, position: 0, date: '2026-11-01', description: 'NEFT-ACME TECHNOLOGIES SALARY', amount: made.net, channel: 'other', fingerprint: 'f', status: 'pending' }).run();
    commitBatch(db, batch.id);
    const all = listTransactions(db, {}).items;
    expect(all).toHaveLength(1); // not two salaries
    expect(all[0]!.postings.length).toBe(5);
    expect(all[0]!.description).toBe('Salary 2026-10'); // the split entry keeps its own wording
    expect(all[0]!.source).toMatch(/^import:/);
  });

  it('can be removed, taking its entry with it, and adds up for the tax pack', () => {
    const made = createPayslip(db, slip());
    createPayslip(db, slip({ month: '2026-11' }));
    expect(payslipTotals(db, '2026-04-01', '2027-03-31').rows).toHaveLength(2);
    expect(payslipTotals(db, '2026-04-01', '2027-03-31').rows[0]).toMatchObject({ month: '2026-10', gross: 12_000_000, tax: 1_250_000, pf: 720_000, professionalTax: 20_000 });
    deletePayslip(db, made.id);
    expect(listPayslips(db)).toHaveLength(1);
    expect(listTransactions(db, {}).items).toHaveLength(1);
  });
});
