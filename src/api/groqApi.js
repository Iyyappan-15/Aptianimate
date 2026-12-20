import {sessionHeaders} from '../services/privateSession';
// src/api/groqApi.js
// ─────────────────────────────────────────────────────────────────
//  Frontend API client — UPDATED for secure backend proxy.
//  API key (GEMINI_API_KEY) lives on the server, never in the browser.
//
//  Backend URL:
//    Development : VITE_API_URL=http://localhost:3000
//    Production  : https://aptianimate-api.onrender.com (fallback)
//
//  Features:
//    • Auto-retry with exponential backoff (rate limit / cold start)
//    • Render wake-ping on demand (called from AskPage on mount)
// ─────────────────────────────────────────────────────────────────

const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://aptianimate-api.onrender.com';


function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options, timeoutMs = 90000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// ── Render Wake-Ping ──────────────────────────────────────────────
// Call this once when the AI page mounts.
// Returns { cold: boolean } — cold=true means Render just woke from sleep (uptime < 60s).
// The UI uses this to show a "server warming up..." notice so the user waits instead of
// submitting into a cold-start race that will time out.
export async function pingBackend() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000); // 25s max warm-up wait
    const res = await fetch(`${API_BASE_URL}/health`, { method: 'GET', signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const json = await res.json().catch(() => ({}));
      // uptime < 60s means the server just cold-started — warn the UI
      const uptimeSec = parseFloat(json.uptime) || 999;
      return { cold: uptimeSec < 60 };
    }
  } catch {
    // ignore — server unreachable or timed out
  }
  return { cold: false };
}

/**
 * Send a question (and optional chart/table image) to the backend.
 * The backend calls Gemini Flash and returns a structured animation JSON.
 *
 * @param {string}      questionText  - The raw aptitude question typed by the user
 * @param {string|null} imageBase64   - Base64 data-URL of a compressed chart/table image,
 *                                      or null for text-only mode
 * @param {Function}    [onRetry]     - Optional callback called before each retry with
 *                                      the retry message string, so the UI can update.
 * @returns {Promise<Object>}  Parsed question object with animation_script
 * @throws  {Error}            If the backend returns an error after all retries
 */
export async function parseUserQuestion(questionText, imageBase64 = null, onRetry) {
  if ((!questionText || !questionText.trim()) && !imageBase64) {
    throw new Error('Please enter a question or upload an image.');
  }

  const payload = {
    question: questionText ? questionText.trim() : '',
    ...(imageBase64 ? { image: imageBase64 } : {}),
  };

  const options = {
    method: 'POST',
    headers: await sessionHeaders(),
    body: JSON.stringify(payload),
  };

  // Up to 2 attempts total for transient gateway/cold-start errors
  const MAX = 2;
  const RETRYABLE_STATUS = new Set([502, 503, 504]);
  let lastError;

  for (let attempt = 1; attempt <= MAX; attempt++) {
    let response;
    try {
      response = await fetchWithTimeout(`${API_BASE_URL}/api/generate`, options, 90000);
    } catch (err) {
      const isTimeout = err?.name === 'AbortError';
      lastError = new Error(
        isTimeout
          ? 'The AI is taking longer than usual (server may be waking up). Please tap "Solve Visually" again.'
          : 'Could not connect to the server. Please check your internet connection.',
        { cause: err }
      );
      if (attempt < MAX) {
        const waitMs = 2000;
        if (onRetry) onRetry(`${isTimeout ? 'Request timed out' : 'Connection failed'}. Retrying in 2s… (${attempt}/${MAX})`);
        await sleep(waitMs);
        continue;
      }
      throw lastError;
    }

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('Server returned an unexpected response. Please try again.');
    }

    if (response.ok && data.success) return data.data;

    if (RETRYABLE_STATUS.has(response.status) && attempt < MAX) {
      const waitMs = attempt * 2500;
      const msg = `AI is under high demand. Retrying in ${waitMs / 1000}s… (${attempt}/${MAX})`;
      lastError = new Error(msg);
      if (onRetry) onRetry(msg);
      await sleep(waitMs);
      continue;
    }

    throw new Error(data?.error || `Server error (${response.status}). Please try again.`);
  }

  throw new Error(
    lastError?.message || 'The AI is under high demand. Please wait a moment and try again.'
  );
}

/**
 * Send extracted resume text to the backend proxy for analysis.
 *
 * @param {string} resumeText - Raw text extracted from the user's resume
 * @returns {Promise<Object>} Analyzed resume report data and generated questions
 */
export async function analyzeUserResume(resumeText) {
  if (!resumeText || !resumeText.trim()) {
    throw new Error('Please select a valid resume file to extract text.');
  }

  const payload = { text: resumeText.trim() };

  let response;
  try {
    response = await fetchWithTimeout(`${API_BASE_URL}/api/analyze-resume`, {
      method: 'POST',
      headers: await sessionHeaders(),
      body: JSON.stringify(payload),
    }, 50000);
  } catch (err) {
    throw new Error(
      err?.name === 'AbortError'
        ? 'Resume analysis timed out. Please try again.'
        : 'Could not connect to the server. Please check your internet connection.',
      { cause: err }
    );  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Server returned an unexpected response. Please try again.');
  }

  if (!response.ok || !data.success) {
    throw new Error(data?.error || `Server error (${response.status}). Please try again.`);
  }

  return data.data;
}
