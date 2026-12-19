import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

export interface UserProfile {
  id: string;
  userId: string;
  name: string;
  college: string;
  course: string;
  semester: string;
  academicGoals: string;
  subjectsJson: string;
  typicalStudyHours: number;
  preferredSchedule: string;
  dailyTarget: number;
  focusDuration: number;
  dailyEntertainmentAllowance: number;
  distractionCategoriesJson: string;
  accountabilityPartner: string;
  onboardingCompleted: boolean;
  rewardPoints: number;
  streakDays: number;
  longestStreakDays: number;
  avatarUrl: string | null;
  level: number;
  reviewReliabilityScore: number;
  notificationPrefsJson: string;
  aiTone: string;
  themeMode: string;
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  profile: UserProfile | null;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: () => Promise<AuthUser>;
  signup: (email: string, password: string, name: string, role?: 'STUDENT' | 'TEACHER') => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUser | null }>('/api/auth/session');
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    const mode = user?.profile?.themeMode === 'soft-contrast' ? 'soft-contrast' : 'light';
    document.documentElement.dataset.theme = mode;
  }, [user?.profile?.themeMode]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setUser(data.user);
    return data.user;
  };

  const demoLogin = async () => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/demo-login', {
      method: 'POST',
    });
    setUser(data.user);
    return data.user;
  };

  const signup = async (
    email: string,
    password: string,
    name: string,
    role: 'STUDENT' | 'TEACHER' = 'STUDENT'
  ) => {
    const data = await apiFetch<{ user: AuthUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name, role }),
    });
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        searchQuery,
        setSearchQuery,
        refreshUser,
        login,
        demoLogin,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
