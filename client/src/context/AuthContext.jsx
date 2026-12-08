import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api';

const USER_KEY = 'mcq_user';
const AuthContext = createContext(null);

function readCachedUser() {
  if (!tokenStore.get()) return null;
  try {
    return JSON.parse(localStorage.getItem(USER_KEY));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  // Cached user renders the app instantly; the server re-checks it below.
  // (Changing the cached role only changes the UI: every API call is checked server-side.)
  const [user, setUser] = useState(readCachedUser);

  const saveUser = useCallback((nextUser) => {
    localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    setUser(nextUser);
  }, []);

  const login = useCallback(
    (token, nextUser) => {
      tokenStore.set(token);
      saveUser(nextUser);
    },
    [saveUser]
  );

  const logout = useCallback(() => {
    tokenStore.clear();
    localStorage.removeItem(USER_KEY);
    setUser(null);
  }, []);

  // Any 401 on a logged-in request (expired token, deleted account) logs out
  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  useEffect(() => {
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then(({ user: fresh }) => saveUser(fresh))
      .catch(() => {}); // 401 is handled above; network errors keep the cached session
  }, [saveUser]);

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export const homePath = (user) => (user?.role === 'admin' ? '/admin' : '/dashboard');
