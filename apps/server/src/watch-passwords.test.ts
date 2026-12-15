import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb } from '@ledgerly/db';
import { beforeAll, describe, expect, it } from 'vitest';
import { readWatch, saveWatch } from './ledger-settings.ts';
import { initSecrets } from './secrets.ts';

beforeAll(() => initSecrets(mkdtempSync(join(tmpdir(), 'ledgerly-secrets-'))));

describe('saved passwords for locked PDFs', () => {
  it('adds and removes one at a time, with a name, without touching the others', () => {
    const db = openDb(':memory:');
    saveWatch(db, { passwords: ['old-one', 'old-two'] });
    saveWatch(db, { add: { password: 'scapia-pw', label: 'Scapia card' } });
    expect(readWatch(db).passwords).toEqual(['old-one', 'old-two', 'scapia-pw']);
    expect(readWatch(db).saved).toEqual([{ label: null, length: 7 }, { label: null, length: 7 }, { label: 'Scapia card', length: 9 }]);

    saveWatch(db, { remove: 0 });
    expect(readWatch(db).passwords).toEqual(['old-two', 'scapia-pw']);
  });

  it('never gives the passwords back to the page, only a name and a length', () => {
    const db = openDb(':memory:');
    saveWatch(db, { add: { password: 'hunter22' } });
    expect(JSON.stringify(readWatch(db).saved)).not.toContain('hunter22');
  });

  it('does not save the same password twice, but can name it, and keeps the folder switch', () => {
    const db = openDb(':memory:');
    saveWatch(db, { enabled: true, add: { password: 'abc123' } });
    saveWatch(db, { add: { password: ' abc123 ', label: 'HDFC' } });
    expect(readWatch(db)).toMatchObject({ enabled: true, passwords: ['abc123'], saved: [{ label: 'HDFC', length: 6 }] });
    saveWatch(db, { add: { password: '   ' } });
    expect(readWatch(db).passwords).toHaveLength(1);
  });

  it('allows ten at most', () => {
    const db = openDb(':memory:');
    for (let i = 0; i < 10; i++) saveWatch(db, { add: { password: `p${i}` } });
    expect(() => saveWatch(db, { add: { password: 'eleventh' } })).toThrow(/Ten passwords/);
    expect(readWatch(db).passwords).toHaveLength(10);
  });
});
