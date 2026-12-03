// src/repositories/analyticsRepository.js
// UI → Hooks → Repository → Supabase (never query Supabase directly in components)

import { supabase } from '../lib/supabase';

const guard = (name) => {
  if (!supabase) { console.warn(`${name}: Supabase not initialised`); return true; }
  return false;
};

// ─────────────────────────────────────────────
// Date Helpers (IST UTC+5:30)
// ─────────────────────────────────────────────
export const getISTDateStr = (date = new Date()) => {
  const ist = new Date(date.getTime() + (5.5 * 60 * 60 * 1000));
  return ist.toISOString().slice(0, 10);
};

const generateAttemptId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `att_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
};

// ─────────────────────────────────────────────
// Write helpers (atomic & idempotent via Supabase RPCs)
// ─────────────────────────────────────────────

/**
 * Record a single practice attempt and atomically update the daily_activity rollup.
 * Retrying with the same attemptId is idempotent (counted once).
 */
export const recordSession = async (userId, { questionId, topic, solved, timeSeconds, attemptId }) => {
  if (guard('recordSession')) return null;
  const today = getISTDateStr();
  const idempotencyKey = attemptId || generateAttemptId();

  const { error: rpcErr } = await supabase.rpc('record_practice_attempt', {
    p_attempt_id: idempotencyKey,
    p_question_id: questionId || 'unknown',
    p_topic: topic || null,
    p_solved: !!solved,
    p_time_seconds: timeSeconds || 0,
    p_activity_date: today,
  });

  if (rpcErr) {
    console.error('recordSession rpc:', rpcErr.message);
    return null;
  }

  // Recalculate streak & dispatch update
  getCurrentStreak(userId).catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('streak-updated'));
  }

  return true;
};

/**
 * Record multiple practice attempts atomically and idempotently in a single RPC call.
 * Retrying with the same attemptId is a safe no-op (counted once).
 */
export const recordBulkSessions = async (userId, topic, totalTimeSeconds, results, attemptId) => {
  if (guard('recordBulkSessions')) return null;
  if (!results || results.length === 0) return true;

  const today = getISTDateStr();
  const idempotencyKey = attemptId || generateAttemptId();

  const { error: rpcErr } = await supabase.rpc('record_bulk_practice_attempts', {
    p_attempt_id: idempotencyKey,
    p_topic: topic || null,
    p_total_time_seconds: totalTimeSeconds || 0,
    p_results: results,
    p_activity_date: today,
  });

  if (rpcErr) {
    console.error('recordBulkSessions rpc:', rpcErr.message);
    return null;
  }

  // Recalculate streak & notify UI components
  getCurrentStreak(userId).catch(() => {});
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('streak-updated'));
  }

  return true;
};

// ─────────────────────────────────────────────
// Read helpers
// ─────────────────────────────────────────────

/**
 * Weekly progress for the last N weeks.
 * Returns [{week, weekLabel, problemsSolved, minutesPracticed}]
 */
export const getWeeklyProgress = async (userId, weeks = 12) => {
  if (guard('getWeeklyProgress')) return [];

  const since = new Date();
  since.setDate(since.getDate() - weeks * 7);
  const sinceStr = since.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('daily_activity')
    .select('activity_date, problems_solved, minutes_practiced')
    .eq('user_id', userId)
    .gte('activity_date', sinceStr)
    .order('activity_date', { ascending: true });

  if (error) { console.error('getWeeklyProgress:', error.message); return []; }

  // Bucket by ISO week
  const map = new Map();
  (data || []).forEach((row) => {
    const d = new Date(row.activity_date);
    // ISO week number
    const jan4 = new Date(d.getFullYear(), 0, 4);
    const weekNum = Math.ceil(((d - jan4) / 86400000 + jan4.getDay() + 1) / 7);
    const key = `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    const existing = map.get(key) || { week: key, weekLabel: `W${weekNum}`, problemsSolved: 0, minutesPracticed: 0 };
    existing.problemsSolved += row.problems_solved;
    existing.minutesPracticed += row.minutes_practiced;
    map.set(key, existing);
  });

  // Fill missing weeks with zeros
  const result = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i * 7);
    const jan4 = new Date(d.getFullYear(), 0, 4);
    const weekNum = Math.ceil(((d - jan4) / 86400000 + jan4.getDay() + 1) / 7);
    const key = `${d.getFullYear()}-W${String(weekNum).padStart(2, '0')}`;
    result.push(map.get(key) || { week: key, weekLabel: `W${weekNum}`, problemsSolved: 0, minutesPracticed: 0 });
  }
  return result;
};

/**
 * Raw daily_activity for the last 365 days (for heatmap).
 */
export const getHeatmapData = async (userId) => {
  if (guard('getHeatmapData')) return [];

  const since = new Date();
  since.setDate(since.getDate() - 364);
  const sinceStr = since.toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('daily_activity')
    .select('activity_date, problems_solved, minutes_practiced, topics_studied, sessions_count')
    .eq('user_id', userId)
    .gte('activity_date', sinceStr);

  if (error) { console.error('getHeatmapData:', error.message); return []; }
  return data || [];
};

/**
 * Aggregate statistics for the profile dashboard.
 */
export const getStatistics = async (userId) => {
  if (guard('getStatistics')) return null;

  const { data: sessions, error: se } = await supabase
    .from('practice_sessions')
    .select('solved, time_seconds, session_date, topic')
    .eq('user_id', userId);

  if (se) { console.error('getStatistics sessions:', se.message); return null; }

  const { data: activity, error: ae } = await supabase
    .from('daily_activity')
    .select('activity_date, problems_solved, minutes_practiced, topics_studied, sessions_count')
    .eq('user_id', userId)
    .order('activity_date', { ascending: true });

  if (ae) { console.error('getStatistics activity:', ae.message); return null; }

  const rows = sessions || [];
  const days = activity || [];

  const totalSolved = rows.filter(r => r.solved).length;
  const totalMinutes = days.reduce((a, d) => a + d.minutes_practiced, 0);
  const activeDays = days.filter(d => d.problems_solved > 0 || d.minutes_practiced > 0).length;
  const totalSessions = days.reduce((a, d) => a + d.sessions_count, 0);

  // Unique topics
  const allTopics = new Set();
  days.forEach(d => (d.topics_studied || []).forEach(t => allTopics.add(t)));

  // Solve times (for solved sessions only, ignore 0s)
  const solveTimes = rows.filter(r => r.solved && r.time_seconds > 0).map(r => r.time_seconds);
  const avgSolveTime = solveTimes.length ? Math.round(solveTimes.reduce((a, b) => a + b, 0) / solveTimes.length) : 0;
  const fastestSolve = solveTimes.length ? Math.min(...solveTimes) : 0;

  // Avg problems/day (over active days)
  const avgProblemsPerDay = activeDays > 0 ? +(totalSolved / activeDays).toFixed(1) : 0;

  const totalTimeSeconds = rows.reduce((a, r) => a + (r.time_seconds || 0), 0);

  return {
    totalSolved,
    totalMinutes,
    totalTimeSeconds,
    activeDays,
    totalSessions,
    topicsCompleted: allTopics.size,
    avgSolveTime,
    fastestSolve,
    avgProblemsPerDay,
  };
};

/**
 * Current streak (consecutive days with activity up to today) with Freeze support and IST timezone.
 */
export const getCurrentStreak = async (userId) => {
  if (guard('getCurrentStreak')) return 0;

  // 1. Fetch user's profile to check streak_freeze_count
  let freezeCount = 0;
  try {
    const { data: prof } = await supabase
      .from('profiles')
      .select('streak_freeze_count')
      .eq('id', userId)
      .maybeSingle();
    freezeCount = prof?.streak_freeze_count || 0;
  } catch {
    // Column might not exist yet
  }

  const { data, error } = await supabase
    .from('daily_activity')
    .select('activity_date, problems_solved, minutes_practiced')
    .eq('user_id', userId)
    .order('activity_date', { ascending: false });

  if (error || !data?.length) return 0;

  const activeDates = new Set(
    data.filter(d => (d.problems_solved || 0) > 0 || (d.minutes_practiced || 0) > 0).map(d => d.activity_date)
  );

  let streak = 0;
  let freezesAvailable = freezeCount;

  // Reference date in IST
  const nowIST = new Date(Date.now() + 5.5 * 3600000);

  for (let i = 0; i <= 365; i++) {
    const d = new Date(nowIST);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);

    if (activeDates.has(key)) {
      streak++;
    } else if (i === 0) {
      // Today not completed yet — streak from yesterday is still valid!
      continue;
    } else if (freezesAvailable > 0) {
      // User missed day i (e.g. yesterday). Streak freeze protects it!
      freezesAvailable--;
      streak++;
    } else {
      break; // gap found and no freeze available
    }
  }

  // Update denormalized streak in profiles if column exists
  try {
    await supabase.from('profiles').update({ current_streak: streak }).eq('id', userId);
  } catch (err) {
    // Column might not exist yet
    console.debug('Streak update skipped:', err?.message);
  }

  return streak;
};

/**
 * Longest ever streak.
 */
export const getLongestStreak = async (userId) => {
  if (guard('getLongestStreak')) return 0;

  const { data, error } = await supabase
    .from('daily_activity')
    .select('activity_date, problems_solved, minutes_practiced')
    .eq('user_id', userId)
    .order('activity_date', { ascending: true });

  if (error || !data?.length) return 0;

  const activeDates = data
    .filter(d => (d.problems_solved || 0) > 0 || (d.minutes_practiced || 0) > 0)
    .map(d => d.activity_date)
    .sort();

  if (!activeDates.length) return 0;

  let longest = 1;
  let current = 1;
  for (let i = 1; i < activeDates.length; i++) {
    const prev = new Date(activeDates[i - 1]);
    const curr = new Date(activeDates[i]);
    const diff = (curr - prev) / 86400000;
    if (diff === 1) {
      current++;
      longest = Math.max(longest, current);
    } else if (diff > 1) {
      current = 1;
    }
  }

  try {
    await supabase.from('profiles').update({ longest_streak_ever: longest }).eq('id', userId);
  } catch (err) {
    console.debug('Longest streak update skipped:', err?.message);
  }

  return longest;
};

/**
 * Get today's activity progress for logged-in user.
 */
export const getTodayActivity = async (userId) => {
  if (guard('getTodayActivity')) return { problems_solved: 0, target: 5, isComplete: false, percentage: 0 };
  const today = getISTDateStr();
  try {
    const { data } = await supabase
      .from('daily_activity')
      .select('problems_solved, minutes_practiced')
      .eq('user_id', userId)
      .eq('activity_date', today)
      .maybeSingle();

    const solved = data?.problems_solved || 0;
    return {
      problems_solved: solved,
      target: 5,
      isComplete: solved >= 5,
      percentage: Math.min(100, Math.round((solved / 5) * 100)),
    };
  } catch {
    return { problems_solved: 0, target: 5, isComplete: false, percentage: 0 };
  }
};

/**
 * Record daily challenge completion atomically and award 1 Streak Freeze.
 */
export const recordDailyChallenge = async (_userId, _score = 5) => {
  if (guard('recordDailyChallenge')) return null;
  const today = getISTDateStr();

  try {
    const { data, error } = await supabase.rpc('complete_daily_challenge', {
      p_activity_date: today,
    });
    if (error) throw error;
    return data || { alreadyCompleted: false, streakFreezeCount: 1 };
  } catch (err) {
    console.warn('recordDailyChallenge error:', err.message);
    return { alreadyCompleted: false, streakFreezeCount: 1 };
  }
};

/**
 * Save updated badges to user's profile.
 */
export const saveUserBadges = async (userId, badges) => {
  if (guard('saveUserBadges')) return false;
  try {
    await supabase.from('profiles').update({ badges }).eq('id', userId);
    return true;
  } catch (err) {
    console.warn('saveUserBadges error:', err.message);
    return false;
  }
};

/**
 * Public Streak Leaderboard (All-time and Weekly).
 */
export const getStreakLeaderboard = async (tab = 'all') => {
  if (guard('getStreakLeaderboard')) return [];
  try {
    if (tab === 'weekly') {
      const now = new Date(Date.now() + 5.5 * 3600000);
      const day = now.getDay();
      const diffToMonday = (day === 0 ? -6 : 1) - day;
      const monday = new Date(now);
      monday.setDate(now.getDate() + diffToMonday);
      const mondayStr = monday.toISOString().slice(0, 10);

      const { data: acts, error: actErr } = await supabase
        .from('daily_activity')
        .select('user_id, problems_solved, activity_date')
        .gte('activity_date', mondayStr);

      if (actErr || !acts || acts.length === 0) return [];

      const userScores = {};
      acts.forEach(a => {
        if (!userScores[a.user_id]) userScores[a.user_id] = { user_id: a.user_id, active_days: 0, problems: 0 };
        if (a.problems_solved > 0) userScores[a.user_id].active_days += 1;
        userScores[a.user_id].problems += (a.problems_solved || 0);
      });

      const userIds = Object.keys(userScores);
      if (!userIds.length) return [];

      const { data: profs } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, current_streak, badges')
        .in('id', userIds);

      const profileMap = Object.fromEntries((profs || []).map(p => [p.id, p]));

      return Object.values(userScores)
        .map(u => ({
          id: u.user_id,
          username: profileMap[u.user_id]?.username || 'Aptitude Learner',
          full_name: profileMap[u.user_id]?.full_name || '',
          avatar_url: profileMap[u.user_id]?.avatar_url || '',
          streak: u.active_days,
          badges: profileMap[u.user_id]?.badges || [],
          problems_this_week: u.problems,
        }))
        .sort((a, b) => b.streak !== a.streak ? b.streak - a.streak : b.problems_this_week - a.problems_this_week)
        .slice(0, 50);
    }

    // All-time:
    const { data: profs, error } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url, current_streak, badges')
      .gt('current_streak', 0)
      .order('current_streak', { ascending: false })
      .limit(50);

    if (error || !profs || profs.length === 0) {
      // Fallback if current_streak column is empty or not created yet
      const { data: topActive } = await supabase
        .from('daily_activity')
        .select('user_id, problems_solved')
        .limit(100);

      if (!topActive?.length) return [];
      const counts = {};
      topActive.forEach(a => {
        counts[a.user_id] = (counts[a.user_id] || 0) + 1;
      });
      const ids = Object.keys(counts).slice(0, 20);
      const { data: fallbackProfs } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, badges')
        .in('id', ids);

      return (fallbackProfs || []).map(p => ({
        id: p.id,
        username: p.username || 'Aptitude Learner',
        full_name: p.full_name || '',
        avatar_url: p.avatar_url || '',
        streak: counts[p.id] || 1,
        badges: p.badges || [],
      })).sort((a, b) => b.streak - a.streak);
    }

    return profs.map(p => ({
      id: p.id,
      username: p.username || 'Aptitude Learner',
      full_name: p.full_name || '',
      avatar_url: p.avatar_url || '',
      streak: p.current_streak || 0,
      badges: p.badges || [],
    }));
  } catch (err) {
    console.error('getStreakLeaderboard error:', err);
    return [];
  }
};

/**
 * Delete all analytics data for a user (used in Reset Progress).
 */
export const deleteAllAnalytics = async (userId) => {
  if (guard('deleteAllAnalytics')) return;
  await supabase.from('practice_sessions').delete().eq('user_id', userId);
  await supabase.from('daily_activity').delete().eq('user_id', userId);
};
