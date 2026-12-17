import { supabase } from '../lib/supabase';

export const hostedCoding = import.meta.env.VITE_CODING_PROVIDER === 'onlinecompiler';
export const codingEnabled = import.meta.env.DEV || hostedCoding;
export const codingApi = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '') + '/api/coding/';

export async function codingHeaders(ownerId) {
  if (!hostedCoding) return {};
  const session = (await supabase?.auth.getSession())?.data?.session;
  if (ownerId && session?.user?.id !== ownerId) throw Error('Account changed. Reopen your round.');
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

export async function fetchActiveCodingRound(signal,track="hexaware") {
  if (!hostedCoding) return null;
  try {
    const res = await fetch(codingApi + 'active?track='+encodeURIComponent(track), { headers: await codingHeaders(), signal });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.active ? data : null;
  } catch {
    return null;
  }
}

export function assessmentKey(track, kind, userId) {
  return 'assessment-v2:' + track + ':' + kind + ':' + (userId || 'guest');
}
export const reportKey = (track, userId) => assessmentKey(track, 'results', userId);

// Only legacy drafts explicitly owned by this account are safe to restore online.
function attemptStorageKey(userId, track) {
  const base = track === 'hexaware' ? 'hexaware-coding-attempt-v1' : track + '-attempt-v1';
  if (userId) return base + ':' + userId;
  return hostedCoding ? assessmentKey(track, 'attempt', null) : base;
}

export function saveAttemptStorage(attempt, userId, track = 'hexaware') {
  const key = attemptStorageKey(userId, track);
  const raw = JSON.stringify(attempt);
  sessionStorage.setItem(key, raw);
  try { localStorage.setItem(key, raw); } catch { /* session copy remains */ }
}

export function clearAttemptStorage(userId, track = 'hexaware') {
  const key = attemptStorageKey(userId, track);
  sessionStorage.removeItem(key);
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}

export function beginCoding(mcqState = null, userId = null, track='hexaware') {
  const current = hostedCoding && mcqState && readAttempt(userId, track);
  if (current) {
    // Keep the existing practice round intact until it has been finished.
    const resumed = { ...current, nextAssessment: mcqState };
    saveAttemptStorage(resumed, userId, track);
    return resumed;
  }
  const attempt = { token: crypto.randomUUID(), mcqState, drafts: {}, index: 0 };
  saveAttemptStorage(attempt, userId, track);
  return attempt;
}

export function readAttempt(userId = null, track='hexaware') {
  try {
    if (hostedCoding && !userId) return null;
    const key = attemptStorageKey(userId, track);
    let raw = sessionStorage.getItem(key);
    try { raw = localStorage.getItem(key) || raw; } catch { /* session copy remains */ }
    const saved = raw ? JSON.parse(raw) : null;
    return saved?.token && saved.drafts && Number.isInteger(saved.index) ? saved : null;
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

export async function enterExam(){
  if(document.fullscreenElement===document.documentElement)return;
  if(!document.fullscreenEnabled)throw Error('Fullscreen is unavailable. Use a supported desktop browser.');
  await document.documentElement.requestFullscreen();
}
