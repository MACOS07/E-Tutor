/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { AuthDataProvider, useAuthData } from './context/AuthDataContext.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LoginPage } from './components/LoginPage.tsx';
import { AdminDashboard } from './components/admin/AdminDashboard.tsx';
import { TeacherDashboard } from './components/teacher/TeacherDashboard.tsx';
import { StudentDashboard } from './components/student/StudentDashboard.tsx';
import type { UserRole } from './types/etutor.ts';

const VALID_TABS: Record<UserRole, string[]> = {
  admin: ['overview', 'students', 'teachers', 'academics', 'schedules', 'reports', 'announcements'],
  teacher: ['overview', 'students', 'tests', 'attendance', 'lectures', 'assignments', 'analytics'],
  student: ['overview', 'profile', 'schedule', 'tests', 'materials', 'performance', 'assignments', 'notifications'],
};

function parseRoute(pathname: string): { rolePrefix: string | null; tab: string } {
  const clean = pathname.replace(/^\/+|\/+$/g, '');
  if (!clean) return { rolePrefix: null, tab: 'overview' };
  const parts = clean.split('/');
  return {
    rolePrefix: parts[0] || null,
    tab: parts[1] || 'overview',
  };
}

function RouterGate() {
  const { user, loading, errorMsg, clearError } = useAuthData();
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);
  const [accessWarning, setAccessWarning] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPathname(nextPath);
  };

  // Enforce strict role-based URL redirection
  useEffect(() => {
    if (loading) return;
    if (!user) {
      if (pathname !== '/login' && pathname !== '/') {
        window.history.replaceState({}, '', '/login');
        setPathname('/login');
      }
      return;
    }

    const { rolePrefix, tab } = parseRoute(pathname);
    const allowedTabs = VALID_TABS[user.role];

    if (rolePrefix && rolePrefix !== 'login' && rolePrefix !== user.role) {
      setAccessWarning(
        `Access restricted: "${rolePrefix}" workspace is not permitted for your ${user.role} account.`
      );
      const safePath = `/${user.role}/overview`;
      window.history.replaceState({}, '', safePath);
      setPathname(safePath);
      const t = setTimeout(() => setAccessWarning(null), 4000);
      return () => clearTimeout(t);
    }

    if (rolePrefix !== user.role || !allowedTabs.includes(tab)) {
      const safeTab = allowedTabs.includes(tab) ? tab : 'overview';
      const safePath = `/${user.role}/${safeTab}`;
      window.history.replaceState({}, '', safePath);
      setPathname(safePath);
    }
  }, [loading, pathname, user]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-[#0F2342] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600 font-medium">Loading E-Tutor Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const { tab } = parseRoute(pathname);
  const activeTab = VALID_TABS[user.role].includes(tab) ? tab : 'overview';

  const handleTabChange = (nextTab: string) => {
    setAccessWarning(null);
    navigate(`/${user.role}/${nextTab}`);
  };

  return (
    <>
      {accessWarning && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3 rounded-xl shadow-lg flex items-start gap-2.5 text-xs">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{accessWarning}</span>
        </div>
      )}

      {errorMsg && (
        <div className="fixed bottom-4 left-4 z-50 max-w-md bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-xl shadow-lg flex items-center justify-between gap-3 text-xs">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={clearError}
            className="underline font-medium shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {user.role === 'admin' && (
        <AdminDashboard activeTab={activeTab} onTabChange={handleTabChange} />
      )}
      {user.role === 'teacher' && (
        <TeacherDashboard activeTab={activeTab} onTabChange={handleTabChange} />
      )}
      {user.role === 'student' && (
        <StudentDashboard activeTab={activeTab} onTabChange={handleTabChange} />
      )}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthDataProvider>
        <RouterGate />
      </AuthDataProvider>
    </ErrorBoundary>
  );
}
