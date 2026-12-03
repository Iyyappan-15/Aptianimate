/* global process */
// api/interview.js
// ─────────────────────────────────────────────────────────────────
// Secure Server-Side Proxy for Groq AI Voice Interview
// Runs on Vercel Serverless Functions.
// The GROQ_API_KEY / GROQ_INTERVIEW_KEY / GROQ_SCORECARD_KEY
// stays 100% hidden on the server and is NEVER sent to the browser.
// ─────────────────────────────────────────────────────────────────

const ALLOWED_MODELS = new Set(['llama-3.1-8b-instant', 'llama-3.3-70b-versatile']);
const MAX_MESSAGES = 30;
const MAX_TOTAL_CHARS = 12000;
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes (aligned with backend aiLimiter)
const RATE_MAX_REQUESTS = 15;
const ipBuckets = new Map();

function checkRateLimit(req) {
  const rawIp = req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const ip = String(rawIp).split(',')[0].trim();
  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  const timestamps = (ipBuckets.get(ip) || []).filter((ts) => ts > windowStart);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    ipBuckets.set(ip, timestamps);
    return false;
  }
  timestamps.push(now);
  ipBuckets.set(ip, timestamps);
  return true;
}

function isAllowedOrigin(origin) {
  if (!origin) return process.env.NODE_ENV !== 'production';
  try {
    const url = new URL(origin);
    if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
    if (url.hostname === 'aptianimate.vercel.app') return true;
    if (url.hostname.startsWith('aptianimate-') && url.hostname.endsWith('.vercel.app')) return true;
  } catch {
    return false;
  }
  return false;
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (!isAllowedOrigin(origin)) {
    return res.status(403).json({ error: 'Forbidden origin' });
  }

  // Only allow POST requests
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  if (!checkRateLimit(req)) {
    res.setHeader('Retry-After', '600');
    return res.status(429).json({
      error: `Too many requests. Limit is ${RATE_MAX_REQUESTS} interview requests per 10 minutes. Please wait and try again.`,
    });
  }

  const { model, messages, temperature, max_tokens } = req.body || {};

  if (!messages || !Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return res.status(400).json({ error: `Invalid "messages" array (must contain 1-${MAX_MESSAGES} items).` });
  }

  const totalChars = messages.reduce((sum, m) => sum + (typeof m?.content === 'string' ? m.content.length : 0), 0);
  if (totalChars > MAX_TOTAL_CHARS) {
    return res.status(400).json({ error: `Conversation payload too large (max ${MAX_TOTAL_CHARS} chars).` });
  }

  const safeModel = ALLOWED_MODELS.has(model) ? model : 'llama-3.1-8b-instant';
  const safeMaxTokens = typeof max_tokens === 'number' ? Math.min(Math.max(1, Math.floor(max_tokens)), 1024) : 150;

  // Determine which server secret to use
  const isScorecard = safeModel === 'llama-3.3-70b-versatile';
  const apiKey = isScorecard
    ? (process.env.GROQ_SCORECARD_KEY || process.env.GROQ_API_KEY || process.env.GROQ_INTERVIEW_KEY)
    : (process.env.GROQ_INTERVIEW_KEY || process.env.GROQ_API_KEY || process.env.GROQ_SCORECARD_KEY);

  if (!apiKey) {
    return res.status(500).json({
      error: 'GROQ_API_KEY environment variable is not configured on the server.'
    });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: safeModel,
        messages,
        temperature: typeof temperature === 'number' ? Math.min(Math.max(0, temperature), 1.5) : 0.7,
        max_tokens: safeMaxTokens
      })
    });
    clearTimeout(timer);

    const data = await groqResponse.json();

    if (!groqResponse.ok) {
      return res.status(groqResponse.status).json(data);
    }

    return res.status(200).json(data);
  } catch (err) {
    console.error('Serverless Groq proxy error:', err);
    return res.status(500).json({
      error: err.message || 'Failed to communicate with Groq AI API.'
    });
  }
}
