'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api, User } from './api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string, role?: string) => Promise<void>;
  logout: () => Promise<void>;
  activeWorkspaceId: string | null;
  setActiveWorkspaceId: (id: string | null) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const savedToken = localStorage.getItem('dataforge_token');
    const savedWs = localStorage.getItem('dataforge_active_workspace');
    if (savedWs) setActiveWorkspaceId(savedWs);

    if (savedToken) {
      setToken(savedToken);
      api
        .getMe()
        .then((userData) => setUser(userData))
        .catch(() => {
          localStorage.removeItem('dataforge_token');
          setToken(null);
          setUser(null);
        })
        .finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
  }, []);

  const handleSetActiveWorkspaceId = (id: string | null) => {
    setActiveWorkspaceId(id);
    if (id) localStorage.setItem('dataforge_active_workspace', id);
    else localStorage.removeItem('dataforge_active_workspace');
  };

  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await api.login({ email, password });
      localStorage.setItem('dataforge_token', res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      router.push('/overview');
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (name: string, email: string, password: string, role?: string) => {
    setIsLoading(true);
    try {
      const res = await api.register({ name, email, password, role });
      localStorage.setItem('dataforge_token', res.access_token);
      setToken(res.access_token);
      setUser(res.user);
      router.push('/overview');
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    } finally {
      localStorage.removeItem('dataforge_token');
      localStorage.removeItem('dataforge_active_workspace');
      setToken(null);
      setUser(null);
      setActiveWorkspaceId(null);
      router.push('/login');
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user, token, isLoading, login, register, logout,
        activeWorkspaceId, setActiveWorkspaceId: handleSetActiveWorkspaceId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
