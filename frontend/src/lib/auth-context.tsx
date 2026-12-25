'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { User, UserRole } from './types';

interface AuthContextType {
  user: User | null;
  role: UserRole;
  isAuthenticated: boolean;
  mounted: boolean;
  loginAs: (role: UserRole) => void;
  loginWithCredentials: (user: User) => void;
  logout: () => void;
  switchRole: (newRole: UserRole) => void;
}

const defaultUsers: Record<UserRole, User> = {
  admin: {
    id: 1,
    name: 'Dr. Sunita Kapoor',
    username: 'admin',
    email: 'principal@edu360.internal',
    role: 'admin',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
    phone: '+91 98111 00001'
  },
  academic_coordinator: {
    id: 6,
    name: 'Prof. Rajeshwari Nair',
    username: 'academic_coord',
    email: 'academic.coord@edu360.internal',
    role: 'academic_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1573497019940-1c28c88b4f3e?w=150',
    phone: '+91 98111 00006'
  },
  exam_coordinator: {
    id: 8,
    name: 'Dr. Hemanth Sen',
    username: 'exam_coord',
    email: 'exam.cell@edu360.internal',
    role: 'exam_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150',
    phone: '+91 98111 00008'
  },
  transport_coordinator: {
    id: 7,
    name: 'Mr. Vikram Malhotra',
    username: 'transport_coord',
    email: 'transport.lead@edu360.internal',
    role: 'transport_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
    phone: '+91 98111 00007'
  },
  inventory_coordinator: {
    id: 9,
    name: 'Mrs. Shalini Rao',
    username: 'inventory_coord',
    email: 'inventory.store@edu360.internal',
    role: 'inventory_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150',
    phone: '+91 98111 00009'
  },
  operation_coordinator: {
    id: 11,
    name: 'Mr. Karthik Rao',
    username: 'operation_coord',
    email: 'ops.lead@edu360.internal',
    role: 'operation_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    phone: '+91 98111 00011'
  },
  admissions_coordinator: {
    id: 10,
    name: 'Ms. Sneha Kulkarni',
    username: 'admissions_coord',
    email: 'admissions.crm@edu360.internal',
    role: 'admissions_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    phone: '+91 98111 00010'
  },
  accounts_coordinator: {
    id: 11,
    name: 'Mr. Arvind Krishnan',
    username: 'accounts_coord',
    email: 'accounts.bursar@edu360.internal',
    role: 'accounts_coordinator',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150',
    phone: '+91 98111 00011'
  },
  teacher: {
    id: 2,
    name: 'Mrs. Ananya Verma',
    username: 'teacher_mat',
    email: 'ananya.verma@edu360.internal',
    role: 'teacher',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150',
    phone: '+91 98111 00002'
  },
  parent: {
    id: 3,
    name: 'Mr. Rajesh Sharma',
    username: 'parent',
    email: 'rajesh.sharma@example.com',
    role: 'parent',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
    phone: '+91 98111 00003'
  },
  student: {
    id: 4,
    name: 'Aarav Sharma',
    username: 'sr_student',
    email: 'aarav.sharma@student.edu360.internal',
    role: 'student',
    school_code: 'EDU-GLOBAL-360',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150',
    phone: '+91 98111 00004'
  }
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://127.0.0.1:8000';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  const [user, setUser] = useState<User | null>(null);
  const [mounted, setMounted] = useState(false);
  const [showBackLogoutModal, setShowBackLogoutModal] = useState(false);

  const GUARDED_PORTALS = [
    '/admin',
    '/academic_coordinator',
    '/exam_coordinator',
    '/admissions_coordinator',
    '/accounts_coordinator',
    '/transport_coordinator',
    '/inventory_coordinator',
    '/operation_coordinator',
    '/teacher',
    '/parent',
    '/student',
    '/junior',
  ];

  // Helper to set session cookie for Next.js route protection
  const syncSessionCookie = (activeRole: string | null) => {
    if (typeof document !== 'undefined') {
      if (activeRole) {
        document.cookie = `edu360_session=${activeRole}; path=/; max-age=86400; SameSite=Lax`;
      } else {
        document.cookie = 'edu360_session=; path=/; max-age=0; SameSite=Lax';
      }
    }
  };

  // Initialize from localStorage (requires explicit login)
  useEffect(() => {
    try {
      const stored = localStorage.getItem('edu360_active_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        setUser(parsed);
        syncSessionCookie(parsed.role);
      } else {
        // Unauthenticated session - requires login with credentials
        setUser(null);
        syncSessionCookie(null);
      }
    } catch {
      setUser(null);
      syncSessionCookie(null);
    }
    setMounted(true);
  }, []);

  // Sync state when user changes
  useEffect(() => {
    if (!mounted) return;
    if (user) {
      localStorage.setItem('edu360_active_user', JSON.stringify(user));
      syncSessionCookie(user.role);
    } else {
      localStorage.removeItem('edu360_active_user');
      syncSessionCookie(null);
    }
  }, [user, mounted]);

  // BFCache (Back-Forward Cache) + Browser Back/Forward Navigation Guard (8 roles + /junior):
  // - Back from any portal dashboard prompts "You want to log out?"
  // - Forward into any portal after logout redirects to /login
  useEffect(() => {
    if (!mounted || typeof window === 'undefined') return;
    const isGuardedPortal = () =>
      GUARDED_PORTALS.some(p => window.location.pathname === p || window.location.pathname.startsWith(`${p}/`));

    if (user && isGuardedPortal() && !window.history.state?.edu360PortalGuard) {
      window.history.pushState({ edu360PortalGuard: true }, '', window.location.href);
    }

    const handlePopState = () => {
      if (!isGuardedPortal()) return;
      const stored = localStorage.getItem('edu360_active_user');
      const hasCookie = document.cookie.includes('edu360_session=');
      if (!stored || !hasCookie) {
        window.location.replace('/login');
        return;
      }
      if (user) {
        window.history.pushState({ edu360PortalGuard: true }, '', window.location.href);
        setShowBackLogoutModal(true);
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted || isGuardedPortal()) {
        const stored = localStorage.getItem('edu360_active_user');
        const hasCookie = document.cookie.includes('edu360_session=');
        if (isGuardedPortal() && (!stored || !hasCookie)) {
          window.location.replace('/login');
        }
      }
    };
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [mounted, user]);

  const getRoleRoute = (targetRole: UserRole): string => {
    return `/${targetRole}`;
  };

  const persistAuthSession = (activeUser: User) => {
    localStorage.setItem('edu360_active_user', JSON.stringify(activeUser));
    localStorage.setItem('edu360_role', activeUser.role);
    if (activeUser.access_token) {
      localStorage.setItem('edu360_token', activeUser.access_token);
    } else {
      localStorage.removeItem('edu360_token');
    }
    syncSessionCookie(activeUser.role);
  };

  const fetchDemoJwtSession = async (targetRole: UserRole): Promise<User> => {
    const fallbackUser = defaultUsers[targetRole];
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: fallbackUser.username || targetRole,
          password: 'Password123',
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.user && data?.access_token) {
          return {
            ...fallbackUser,
            ...data.user,
            access_token: data.access_token,
          };
        }
      }
    } catch {
      // Fallback to local profile if backend unreachable
    }
    return fallbackUser;
  };

  const loginAs = async (targetRole: UserRole) => {
    const authenticated = await fetchDemoJwtSession(targetRole);
    setUser(authenticated);
    persistAuthSession(authenticated);
    if (typeof window !== 'undefined') {
      window.location.replace(getRoleRoute(targetRole));
    } else {
      router.replace(getRoleRoute(targetRole));
    }
  };

  const loginWithCredentials = (newUser: User) => {
    setUser(newUser);
    persistAuthSession(newUser);
    const isJunior = newUser.is_junior_k5 || newUser.grade_tier === 'k5' || newUser.username === 'junior';
    const targetRoute = isJunior ? '/junior' : getRoleRoute(newUser.role);
    if (typeof window !== 'undefined') {
      window.location.replace(targetRoute);
    } else {
      router.replace(targetRoute);
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem('edu360_active_user');
    localStorage.removeItem('edu360_user');
    localStorage.removeItem('edu360_token');
    localStorage.removeItem('access_token');
    localStorage.removeItem('edu360_role');
    syncSessionCookie(null);
    if (typeof window !== 'undefined') {
      window.location.replace('/login');
    } else {
      router.replace('/login');
    }
  };

  const switchRole = async (newRole: UserRole) => {
    const authenticated = await fetchDemoJwtSession(newRole);
    setUser(authenticated);
    persistAuthSession(authenticated);
    if (typeof window !== 'undefined') {
      window.location.replace(getRoleRoute(newRole));
    } else {
      router.replace(getRoleRoute(newRole));
    }
  };

  const role: UserRole = user ? user.role : 'teacher';

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        isAuthenticated: !!user,
        mounted,
        loginAs,
        loginWithCredentials,
        logout,
        switchRole
      }}
    >
      {children}
      {showBackLogoutModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Do you want to log out?
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Navigating back will sign you out of your {user?.role?.replace('_', ' ') || 'active'} session and require login again.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowBackLogoutModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBackLogoutModal(false);
                  logout();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                OK, Log Out
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
