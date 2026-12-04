import { supabase } from '../lib/supabase';

export const hostedCoding = import.meta.env.VITE_CODING_PROVIDER === 'onlinecompiler';
export const codingEnabled = import.meta.env.DEV || hostedCoding;
export const codingApi = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '') + '/api/coding/';

export async function codingHeaders() {
  if (!hostedCoding) return {};
  const session = (await supabase?.auth.getSession())?.data?.session;
  if (!session) throw Error('Sign in with your invited account to start coding.');
  return { Authorization: 'Bearer ' + session.access_token };
}

export async function codingLanguages(signal) {
  const res = await fetch(codingApi + 'languages', { headers: await codingHeaders(), signal });
  const data = await res.json();
  if (!res.ok || (hostedCoding && !data.hosted)) throw Error(data.error || 'Hosted grading is unavailable.');
  return data.languages;
}

/**
 * Check whether the current visitor/user can access the coding round without throwing.
 * Returns { status: 'invited' | 'signin' | 'uninvited' | 'unavailable', languages: string[], message?: string }.
 */
export async function checkCodingAccess(signal) {
  if (!hostedCoding) {
    try {
      const languages = await codingLanguages(signal);
      return { status: 'invited', languages };
    } catch (e) {
      return { status: 'unavailable', languages: [], message: e.message };
    }
  }
  const session = (await supabase?.auth.getSession())?.data?.session;
  if (!session?.user) {
    return { status: 'signin', languages: [], message: 'Sign in with an invited account to attend the coding problems.' };
  }
  try {
    const res = await fetch(codingApi + 'languages', {
      headers: { Authorization: 'Bearer ' + session.access_token },
      signal,
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.hosted) {
      return { status: 'invited', languages: data.languages || [] };
    }
    if (res.status === 401) {
      return { status: 'signin', languages: [], message: data.error || 'Sign in with an invited account to attend the coding problems.' };
    }
    if (res.status === 403) {
      return { status: 'uninvited', languages: [], message: data.error || 'Invite-only pilot: only invited accounts can attend the coding problems.' };
    }
    return { status: 'unavailable', languages: [], message: data.error || 'Hosted grading is unavailable.' };
  } catch (e) {
    return { status: 'unavailable', languages: [], message: e.message };
  }
}

export async function fetchActiveCodingRound(signal) {
  if (!hostedCoding) return null;
  try {
    const res = await fetch(codingApi + 'active', { headers: await codingHeaders(), signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.active ? data : null;
  } catch {
    return null;
  }
}

export const attemptKey = 'hexaware-coding-attempt-v1';
export const resultsKey = 'hexaware-mock-results-v1';
const localAttemptKey = (userId) => (userId ? `${attemptKey}:${userId}` : attemptKey);

export function saveAttemptStorage(attempt, userId = null) {
  const raw = JSON.stringify(attempt);
  sessionStorage.setItem(attemptKey, raw);
  try {
    localStorage.setItem(localAttemptKey(userId), raw);
  } catch { /* ignore quota */ }
}

export function clearAttemptStorage(userId = null) {
  sessionStorage.removeItem(attemptKey);
  try {
    localStorage.removeItem(localAttemptKey(userId));
    if (userId) localStorage.removeItem(attemptKey);
  } catch { /* ignore */ }
}

export function beginCoding(mcqState = null, userId = null) {
  const attempt = { token: crypto.randomUUID(), mcqState, drafts: {}, index: 0 };
  saveAttemptStorage(attempt, userId);
  return attempt;
}

export function readAttempt(userId = null) {
  try {
    const raw = sessionStorage.getItem(attemptKey) || localStorage.getItem(localAttemptKey(userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function codingSummary(round) {
  const problems = round.problems.map((p) => ({
    title: p.title,
    passed: round.best[p.id] ?? 0,
    cases: p.privateCount,
    points: (10 * (round.best[p.id] ?? 0)) / p.privateCount,
  }));
  return {
    problems,
    score: problems.reduce((sum, p) => sum + p.points, 0),
    total: problems.length * 10,
    timeUsed: round.seconds - Math.ceil((round.deadline - round.ended) / 1000),
  };
}
