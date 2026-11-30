import { Capacitor, CapacitorHttp } from '@capacitor/core';

const tokenKey = 'spendfolio.token';
let onUnauthorized = () => {};

// The sign-in token lives in localStorage so it survives reloads, in the browser and in the
// native app webviews alike. Storage can be unavailable (private mode), so every access is guarded.
export function getToken() {
  try { return localStorage.getItem(tokenKey); } catch { return null; }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(tokenKey, token);
    else localStorage.removeItem(tokenKey);
  } catch { /* the user simply has to sign in again next time */ }
}

/** Called when the server rejects the saved token (expired, revoked or deleted account). */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export async function apiResponse(path, { method = 'GET', data, signal, auth = true } = {}) {
  const headers = {};
  if (data) headers['Content-Type'] = 'application/json';
  const token = auth ? getToken() : null;
  if (token) headers.Authorization = `Bearer ${token}`;

  const result = await send(path, { method, data, signal, headers });
  if (result.status === 401 && token) {
    setToken(null);
    onUnauthorized();
  }
  return result;
}

async function send(path, { method, data, signal, headers }) {
  if (!Capacitor.isNativePlatform()) {
    const response = await fetch(path, {
      method, signal: signal ?? AbortSignal.timeout(15000), headers,
      body: data ? JSON.stringify(data) : undefined,
    });
    return { status: response.status, read: () => response.json() };
  }

  const origin = __SPENDFOLIO_MOBILE_API_ORIGIN__;
  if (!origin) throw new Error('The Spendfolio server is missing from this app build.');
  if (signal?.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  let response;
  try {
    response = await CapacitorHttp.request({
      url: origin + path, method, data, headers, responseType: 'json',
      connectTimeout: 8000, readTimeout: 12000, disableRedirects: true,
    });
  } catch {
    throw new Error('Could not reach the Spendfolio server. Check your connection and refresh before retrying a change.');
  }
  if (signal?.aborted) throw new DOMException('The request was aborted.', 'AbortError');
  return { status: response.status, read: () => response.data };
}

/** The `message` the server sent with an error, or the fallback when there is none. */
export async function errorMessage(read, fallback) {
  try {
    const body = await read();
    return typeof body?.message === 'string' && body.message ? body.message : fallback;
  } catch {
    return fallback;
  }
}
