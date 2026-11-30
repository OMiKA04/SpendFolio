import { apiResponse, errorMessage, getToken, setToken } from './api.js';

async function authenticate(path, username, password) {
  let result;
  try {
    result = await apiResponse(path, { method: 'POST', data: { username, password }, auth: false });
  } catch {
    throw new Error('Could not reach the Spendfolio server. Check your connection and try again.');
  }
  if (result.status < 200 || result.status >= 300) {
    throw new Error(await errorMessage(result.read, 'Could not complete that. Try again.'));
  }
  const session = await result.read();
  setToken(session.token);
  return session.username;
}

export const signIn = (username, password) => authenticate('/api/auth/login', username, password);
export const signUp = (username, password) => authenticate('/api/auth/register', username, password);

/** The signed-in username, or null when there is no valid session. Throws if the server cannot be reached. */
export async function currentUser(signal) {
  if (!getToken()) return null;
  const { status, read } = await apiResponse('/api/auth/me', { signal });
  if (status === 401) return null;
  if (status !== 200) throw new Error('Could not check your session.');
  return (await read()).username;
}

export async function signOut() {
  try {
    await apiResponse('/api/auth/logout', { method: 'POST' });
  } catch { /* the token is dropped locally either way */ }
  setToken(null);
}
