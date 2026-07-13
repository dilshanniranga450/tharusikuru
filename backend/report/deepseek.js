// DeepSeek API wrapper — port of the relevant pieces of sibookrator/llm.py.
//
// Exposes:
//   chat(opts)     — plain-text chat completion (returns string)
//   chatJson(opts) — JSON-mode chat completion (returns parsed object)
//
// Both handle 429 / 5xx with exponential backoff + retry-after, and surface
// finish_reason='length' as a "truncated" flag so callers can avoid silently
// overwriting the source with a clipped rewrite.

'use strict';

const RETRY_MAX_ATTEMPTS = 5;
const RETRY_BASE_BACKOFF_MS = 1000;
const RETRY_MAX_BACKOFF_MS = 30000;

const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com/v1';
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-chat';

function requireKey() {
  const k = (process.env.DEEPSEEK_API_KEY || '').trim();
  if (!k) {
    throw new Error(
      'DEEPSEEK_API_KEY is not set. Add it to backend/.env.'
    );
  }
  return k;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function parseRetryAfter(raw) {
  if (!raw) return null;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const date = Date.parse(raw);
  if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  return null;
}

// POSTs and fully reads the response body inside the retry loop. Both the
// fetch *and* the body read are guarded by the same abort timer and the same
// retry policy — DeepSeek (or a proxy in front of it) sometimes drops the TLS
// socket mid-body, which undici surfaces as `TypeError: terminated`. Reading
// the body outside the loop meant that failure escaped uncaught; now it's
// just another retryable transport error.
//
// Returns { status, headers, text }.
async function postWithRetry(url, body, { timeoutMs = 60000, label = 'DeepSeek' } = {}) {
  const payload = JSON.stringify(body);
  let attempt = 0;
  while (true) {
    attempt++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${requireKey()}`,
          'Content-Type': 'application/json',
        },
        body: payload,
        signal: controller.signal,
      });

      const status = res.status;
      const retryableStatus =
        status === 429 || status === 529 || (status >= 500 && status < 600);

      if (status >= 400 && retryableStatus && attempt < RETRY_MAX_ATTEMPTS) {
        clearTimeout(timer);
        const retryAfter = parseRetryAfter(res.headers.get('retry-after'));
        const wait = retryAfter != null
          ? retryAfter + Math.floor(Math.random() * 500)
          : Math.min(RETRY_MAX_BACKOFF_MS, RETRY_BASE_BACKOFF_MS * 2 ** (attempt - 1)) + Math.floor(Math.random() * 1000);
        await sleep(wait);
        continue;
      }

      // Read the body while the abort timer is still armed — a terminated
      // socket here throws, and we want that caught by the retry path.
      const text = await res.text();
      clearTimeout(timer);
      return { status, headers: res.headers, text };
    } catch (err) {
      clearTimeout(timer);
      if (attempt >= RETRY_MAX_ATTEMPTS) {
        throw new Error(`${label} request failed after ${attempt} attempts: ${err.message}`);
      }
      const wait = Math.min(RETRY_MAX_BACKOFF_MS, RETRY_BASE_BACKOFF_MS * 2 ** (attempt - 1));
      await sleep(wait + Math.floor(Math.random() * 1000));
      continue;
    }
  }
}

// ---------------------------------------------------------------- chat ------

async function chatRaw({
  system,
  user,
  jsonMode = false,
  modelOverride = null,
  temperature = 0.4,
  maxTokens = 4096,
  timeoutMs = 120000,
  meta = null,
}) {
  const model = (modelOverride || DEEPSEEK_MODEL).trim();
  // The old "reasoner" model ignores temperature / penalties — we still send a
  // model-appropriate body to stay forward-compatible with the chat model.
  const isReasoner = /reasoner/i.test(model);
  // DeepSeek v4 (flash/pro) and the reasoner emit hidden chain-of-thought that
  // is billed against max_tokens *before* the visible answer — so a tight cap
  // can leave the real output empty/truncated. Give thinking models extra
  // headroom so each caller's intended output budget survives. (v4 accepts
  // max_tokens well past 64k; reasoning for these tasks is typically light.)
  const isThinking = isReasoner || /\bv4\b|v4-/i.test(model);
  const REASONING_HEADROOM = 4096;
  const body = {
    model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens + (isThinking ? REASONING_HEADROOM : 0),
    stream: false,
  };
  if (!isReasoner) body.temperature = temperature;
  if (jsonMode) body.response_format = { type: 'json_object' };

  const { status, text } = await postWithRetry(
    `${DEEPSEEK_BASE_URL}/chat/completions`,
    body,
    { timeoutMs, label: 'DeepSeek' },
  );
  if (status >= 400) {
    throw new Error(`DeepSeek HTTP ${status}: ${text.slice(0, 400)}`);
  }
  let data;
  try { data = JSON.parse(text); }
  catch { throw new Error(`DeepSeek returned non-JSON: ${text.slice(0, 200)}`); }

  const choice = (data.choices && data.choices[0]) || {};
  const finishReason = choice.finish_reason || null;
  const out = (choice.message && choice.message.content) || '';
  if (meta) {
    meta.finish_reason = finishReason;
    meta.truncated = finishReason === 'length';
    meta.usage = data.usage || null;
  }
  return out;
}

async function chat(opts) { return chatRaw({ ...opts, jsonMode: false }); }

async function chatJson(opts) {
  const raw = await chatRaw({ ...opts, jsonMode: true });
  // Strip ```json fences if the model added them despite json_object mode.
  let text = (raw || '').trim();
  if (text.startsWith('```')) {
    const nl = text.indexOf('\n');
    if (nl >= 0) text = text.slice(nl + 1);
    if (text.endsWith('```')) text = text.slice(0, -3).trim();
  }
  return JSON.parse(text);
}

module.exports = {
  chat,
  chatJson,
};
