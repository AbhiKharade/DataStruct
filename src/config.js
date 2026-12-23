export const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

const TRANSIENT_GATEWAY_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAYS_MS = [3000, 4000, 5000, 6000, 7000, 8000, 8000, 8000];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isLocalhostUrl = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url);

/**
 * Fetch wrapper that automatically handles Render free-tier cold starts and
 * transient 502/503/504 proxy responses (which often lack CORS headers while
 * the container boots and appear in browsers as "Failed to fetch").
 */
export async function fetchWithWakeup(url, options = {}, { onWaking, maxWaitMs = 75000 } = {}) {
  if (
    typeof window !== 'undefined' &&
    !['localhost', '127.0.0.1'].includes(window.location.hostname) &&
    isLocalhostUrl(API_BASE_URL)
  ) {
    throw new Error(
      'Backend URL is not configured for production (still using http://127.0.0.1:8000). Set VITE_API_URL in Vercel Environment Variables to your Render URL and redeploy.'
    );
  }

  const startedAt = Date.now();
  let attempt = 0;

  while (true) {
    try {
      const response = await fetch(url, options);
      if (!TRANSIENT_GATEWAY_STATUSES.has(response.status)) {
        return response;
      }
      if (Date.now() - startedAt >= maxWaitMs) {
        return response;
      }
    } catch (err) {
      const isNetworkOrCors = err instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(err?.message || '');
      if (!isNetworkOrCors || Date.now() - startedAt >= maxWaitMs) {
        throw new Error(
          'Unable to reach the backend server. Please wait 30 seconds for the server to wake up and try again.'
        );
      }
    }

    const delay = RETRY_DELAYS_MS[Math.min(attempt, RETRY_DELAYS_MS.length - 1)];
    attempt += 1;
    onWaking?.('Waking up backend server (free hosting cold start takes ~30–60s). Retrying automatically...');
    // Fire a lightweight health ping while waiting so Render wakes quickly
    fetch(`${API_BASE_URL}/health`).catch(() => {});
    await wait(delay);
  }
}
