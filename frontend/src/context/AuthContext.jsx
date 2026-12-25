import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import api, { clearAuthToken } from '@/services/api';

const AuthContext = createContext(null);

export function getRoleHomePath(role) {
  return role === 'admin' ? '/admin' : '/dashboard';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me', {
        skipErrorToast: true,
        skipAuthRedirect: true,
      });
      setUser(data?.user || null);
      return data?.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  // Clear local user state if any API request returns 401
  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
      clearAuthToken();
    };
    window.addEventListener('snapmemories:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('snapmemories:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials, {
      skipErrorToast: true,
      skipAuthRedirect: true,
    });
    setUser(data.user);
    toast.success(`Welcome back, ${data.user.name.split(' ')[0]}!`);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload, {
      skipErrorToast: true,
      skipAuthRedirect: true,
    });
    setUser(data.user);
    toast.success('Your studio account is ready!');
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout', {}, { skipErrorToast: true, skipAuthRedirect: true });
    } catch {
      // Even if network fails, clear client state cleanly
    } finally {
      clearAuthToken();
      setUser(null);
      toast.success('You have been signed out.');
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      register,
      logout,
      refreshUser,
      getRoleHomePath,
    }),
    [user, isLoading, login, register, logout, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}

export default AuthContext;
