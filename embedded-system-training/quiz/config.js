/*
 * Quiz sign-in service. Set this to the base URL of the deployed Cloudflare Worker (no trailing slash).
 * While it still contains REPLACE, the quiz shows "Quiz sign-in is not configured yet" and does not start.
 * (A page may pre-define window.QUIZ_API_BASE, for example a test harness; the value below is then not used.)
 */
window.QUIZ_API_BASE = window.QUIZ_API_BASE || 'https://embedded-training.vskgopus.workers.dev';
