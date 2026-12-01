/*
 * Quiz sign-in switch and service URL.
 *
 * QUIZ_LOGIN_REQUIRED: true  = the quiz asks for a username and password and saves each result on the server.
 *                      false = sign-in is switched off (temporarily): anyone can take the quiz, the name is typed
 *                              in, and nothing is stored on the server (use Download CSV / Print on the result page).
 * To switch sign-in back on, set it to true, run `npm run build`, commit public/ and publish.
 * (A page may pre-define window.QUIZ_LOGIN_REQUIRED / window.QUIZ_API_BASE, for example a test harness; the
 * values below are then not used.)
 *
 * QUIZ_API_BASE: base URL of the deployed Cloudflare Worker (no trailing slash). While it contains REPLACE,
 * the sign-in screen shows "Quiz sign-in is not configured yet".
 */
if (typeof window.QUIZ_LOGIN_REQUIRED === 'undefined') window.QUIZ_LOGIN_REQUIRED = false;
window.QUIZ_API_BASE = window.QUIZ_API_BASE || 'https://embedded-training.vskgopus.workers.dev';
