import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getStoredToken, setStoredToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const hydrateSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setCurrentUser(null);
      setAuthReady(true);
      return;
    }
    try {
      const me = await api.getMe();
      setCurrentUser(me);
    } catch {
      setStoredToken(null);
      setCurrentUser(null);
    } finally {
      setAuthReady(true);
    }
  }, []);

  useEffect(() => {
    hydrateSession();
  }, [hydrateSession]);

  const login = async (email, password) => {
    const res = await api.login(email, password);
    setStoredToken(res.access_token);
    setCurrentUser(res.user);
    return res.user;
  };

  const register = async ({ name, email, password, role = "applicant" }) => {
    const res = await api.register({ name, email, password, role });
    setStoredToken(res.access_token);
    setCurrentUser(res.user);
    return res.user;
  };

  const logout = () => {
    setStoredToken(null);
    setCurrentUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        authReady,
        login,
        register,
        logout,
        refreshSession: hydrateSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
