import { describe, expect, it } from 'vitest';
import { findSecrets, parseEnv } from '../scripts/check-secrets';

describe('check:secrets', () => {
  it('finds a Google key shape and the known secret values, naming them without the value', () => {
    const fakeKey = `AIza${'Sy0123456789abcdefghijklmnopqrstuvw'}`; // 35 characters after AIza, built here so this file is not a match itself
    expect(findSecrets(`const k = "${fakeKey}"`, {})).toEqual(['a Google API key (AIza…)']);
    expect(findSecrets('x-coach-passcode: hunter2-gym', { COACH_PASSCODE: 'hunter2-gym' })).toEqual(['the value of COACH_PASSCODE']);
    const found = findSecrets('nothing here', { GEMINI_API_KEY: 'new-style-auth-key-123' });
    expect(found).toEqual([]);
    expect(findSecrets('uses new-style-auth-key-123', { GEMINI_API_KEY: 'new-style-auth-key-123' })).toEqual(['the value of GEMINI_API_KEY']);
  });

  it('ignores names alone, empty values and very short values', () => {
    expect(findSecrets('GEMINI_API_KEY=\nCOACH_PASSCODE=', { GEMINI_API_KEY: '', COACH_PASSCODE: 'abc' })).toEqual([]);
  });

  it('reads KEY=value lines from a .env file', () => {
    expect(parseEnv('# comment\nGEMINI_API_KEY="abc def"\nexport COACH_PASSCODE=xyz123\nEMPTY=\n')).toEqual({ GEMINI_API_KEY: 'abc def', COACH_PASSCODE: 'xyz123', EMPTY: '' });
  });
});
