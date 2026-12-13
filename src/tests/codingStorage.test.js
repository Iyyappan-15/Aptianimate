import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: {
    user: { id: 'student-b' }, access_token: 'fixture',
  } } }) } },
}));

let coding;
beforeEach(async () => {
  vi.stubEnv('VITE_CODING_PROVIDER', 'onlinecompiler');
  vi.resetModules();
  coding = await import('../services/hexawareCoding');
});
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllEnvs();
});

test('shared tabs isolate accounts, legacy drafts, reports and company progress', async () => {
  const track = 'tcs-nqt';
  const first = coding.beginCoding(null, 'student-a', track);
  first.drafts = { problem: 'python', 'problem-java': 'java', 'problem-cpp': 'cpp' };
  coding.saveAttemptStorage(first, 'student-a', track);
  sessionStorage.setItem(track + '-attempt-v1', JSON.stringify(first));
  expect(coding.readAttempt('student-b', track)).toBeNull();
  expect(coding.readAttempt(null, track)).toBeNull();
  expect(coding.readAttempt('student-a', 'infosys-mock')).toBeNull();
  expect(coding.reportKey(track, 'student-a')).not.toBe(coding.reportKey(track, 'student-b'));
  expect(coding.assessmentKey(track, 'progress', 'student-a')).not.toBe(
    coding.assessmentKey('infosys-mock', 'progress', 'student-a'));
  await expect(coding.codingHeaders('student-a')).rejects.toThrow('Account changed');
  const second = coding.beginCoding(null, 'student-b', track);
  expect(second.token).not.toBe(first.token);
  coding.clearAttemptStorage('student-b', track);
  sessionStorage.clear();
  expect(coding.readAttempt('student-a', track)).toEqual(first);
});

test('a full mock cannot overwrite an existing hosted practice draft', () => {
  const current = coding.beginCoding(null, 'student-a', 'infosys-mock');
  const assessment = { sections: [{ id: 'aptitude' }] };
  const resumed = coding.beginCoding(assessment, 'student-a', 'infosys-mock');
  expect(resumed.token).toBe(current.token);
  expect(resumed.nextAssessment).toEqual(assessment);
});

test.each([3, 4])('scores the actual %i-problem assignment', count => {
  const problems = Array.from({ length: count }, (_, id) => ({ id, title: String(id), privateCount: 5 }));
  const result = coding.codingSummary({ problems, best: { 0: 5, 1: 3 }, seconds: 2700, deadline: 2700000, ended: 60000 });
  expect(result).toMatchObject({ score: 16, total: count * 10, timeUsed: 60 });
});
