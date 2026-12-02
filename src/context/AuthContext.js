import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api, getUser, setUser as storeUser, clearUser, getToken, setToken, clearToken } from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [token, setTokenState] = useState(() => getToken());
  const [user, setUserState] = useState(() => getUser());
  const [loading, setLoading] = useState(true);

  // Verifikasi token saat app start
  useEffect(() => {
    const currentToken = getToken();
    const currentUser = getUser();
    if (currentToken && currentUser) {
      setTokenState(currentToken);
      setUserState(currentUser);
    } else if (!currentToken) {
      clearUser();
      setUserState(null);
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    const res = await api.login(email, password);
    const accessTok = res?.access_token || getToken();
    const userData = res?.data || getUser();
    setTokenState(accessTok);
    setUserState(userData);
    return res;
  };

  const googleLogin = async (idToken) => {
    const res = await api.googleLogin(idToken);
    const accessTok = res?.access_token || getToken();
    const userData = res?.data || getUser();
    setTokenState(accessTok);
    setUserState(userData);
    return res;
  };

  const register = async (payload) => {
    return await api.register(payload);
  };

  const logout = useCallback(() => {
    api.logout();
    setTokenState(null);
    setUserState(null);
  }, []);

  const value = {
    user,
    token,
    loading,
    isAuthenticated: Boolean(token && user),
    isAdmin: user?.role === 'admin',
    login,
    googleLogin,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider');
  }
  return context;
};

export default AuthContext;
