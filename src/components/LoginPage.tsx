import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  UserCheck,
  BookOpen,
  X,
} from 'lucide-react';
import { useAuthData } from '../context/AuthDataContext.tsx';
import type { UserRole } from '../types/etutor.ts';

const DEMO_ACCOUNTS: Array<{
  role: UserRole;
  label: string;
  identifier: string;
  password: string;
  note: string;
}> = [
  {
    role: 'admin',
    label: 'Admin (Registrar)',
    identifier: 'admin@etutor.edu',
    password: 'Admin@123',
    note: 'Full control over students, faculty, courses, schedules & reports',
  },
  {
    role: 'teacher',
    label: 'Teacher (Prof. Priya Sharma)',
    identifier: 'priya.sharma@etutor.edu',
    password: 'Teacher@123',
    note: 'CS301 DSA & BCA301 Web · Tests, attendance, materials & grading',
  },
  {
    role: 'teacher',
    label: 'Teacher (Dr. Rohan Desai)',
    identifier: 'rohan.desai@etutor.edu',
    password: 'Teacher@123',
    note: 'CS302 DBMS & BCA302 SQL · Attendance, quizzes & feedback',
  },
  {
    role: 'student',
    label: 'Student (Aarav Patel · CS26-001)',
    identifier: 'aarav.patel@etutor.edu',
    password: 'Student@123',
    note: 'B.Sc. CS Sem 3 · Attempt DSA Quiz 2, view grades & materials',
  },
  {
    role: 'student',
    label: 'Student (Ananya Verma · CS26-002)',
    identifier: 'ananya.verma@etutor.edu',
    password: 'Student@123',
    note: 'B.Sc. CS Sem 3 · Timetable, assignments & personal analytics',
  },
];

export function LoginPage() {
  const { loginDemo, loginWithGoogle } = useAuthData();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDemoRole, setSelectedDemoRole] = useState<UserRole>('teacher');

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [resetId, setResetId] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim() || !password) {
      setError('Please enter both your email/username and password.');
      return;
    }
    setSubmitting(true);
    try {
      await loginDemo(identifier.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async (demoId: string, demoPwd: string) => {
    setIdentifier(demoId);
    setPassword(demoPwd);
    setError(null);
    setSubmitting(true);
    try {
      await loginDemo(demoId, demoPwd);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetMsg(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetId.trim() }),
      });
      const data = (await res.json()) as { message?: string; demoResetCode?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Reset request failed.');
      setResetMsg(
        data.demoResetCode
          ? `${data.message} Demo code: ${data.demoResetCode}`
          : data.message || 'Check your inbox for a reset code.'
      );
      if (data.demoResetCode) setResetCode(data.demoResetCode);
      setResetStep('confirm');
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Failed to request password reset.');
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetMsg(null);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: resetId.trim(),
          code: resetCode.trim(),
          newPassword: newPwd,
        }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Could not reset password.');
      setResetMsg(data.message || 'Password updated.');
      setTimeout(() => {
        setForgotOpen(false);
        setResetStep('request');
        setResetCode('');
        setNewPwd('');
        setResetMsg(null);
      }, 1400);
    } catch (err) {
      setResetError(err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  const filteredDemos = DEMO_ACCOUNTS.filter((d) => d.role === selectedDemoRole);

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Left Institutional Showcase Panel */}
      <div className="relative lg:w-[48%] bg-[#0F2342] text-white flex flex-col justify-between overflow-hidden min-h-[280px] lg:min-h-screen">
        <img
          src="/src/assets/images/login_campus_hall_1795678698301.jpg"
          alt="University academic lecture hall and library"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B192C] via-[#0F2342]/80 to-[#0F2342]/70" />

        <div className="relative z-10 p-8 sm:p-12">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <span className="font-display font-bold text-2xl tracking-tight text-white">E-Tutor</span>
              <p className="text-xs text-slate-300">Academic Monitoring & E-Learning System</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 p-8 sm:p-12 space-y-6 max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight text-balance">
            Unified academic oversight for faculty, students, and administration.
          </h1>
          <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
            Conduct timed online MCQ examinations, track daily attendance, distribute lecture videos and study
            notes, and monitor student performance trends in one institutional portal.
          </p>
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-white/15 text-xs">
            <div>
              <p className="font-semibold text-white">Admin Portal</p>
              <p className="text-slate-300 mt-1">Courses, classes, users & institution analytics</p>
            </div>
            <div>
              <p className="font-semibold text-white">Teacher Console</p>
              <p className="text-slate-300 mt-1">MCQs, attendance, grading & student alerts</p>
            </div>
            <div>
              <p className="font-semibold text-white">Student Desk</p>
              <p className="text-slate-300 mt-1">Timed tests, schedules, materials & reports</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-12">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="font-display text-2xl font-semibold text-slate-900">Sign in to E-Tutor</h2>
              <p className="text-sm text-slate-500 mt-1">
                Enter your institutional credentials for role-based portal access.
              </p>
            </div>

            {error && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-identifier" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Email or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-identifier"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. priya.sharma@etutor.edu or teacher1"
                    autoComplete="username"
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password" className="block text-xs font-medium text-slate-700">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(true)}
                    className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-xs text-slate-400">or live cloud workspace</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogleSignIn()}
              className="w-full py-2.5 px-4 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Continue with Google (Cloud Firestore)
            </button>
          </div>

          {/* Isolated Demo Accounts Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Demo Accounts · Isolated Sandbox</h3>
                <p className="text-xs text-slate-500">
                  Separate from live Firestore data for presentation & testing.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-3">
              {(
                [
                  { id: 'admin', label: 'Admin', icon: ShieldCheck },
                  { id: 'teacher', label: 'Teacher', icon: UserCheck },
                  { id: 'student', label: 'Student', icon: BookOpen },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedDemoRole(tab.id)}
                    className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      selectedDemoRole === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2">
              {filteredDemos.map((demo) => (
                <div
                  key={demo.identifier}
                  className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-3 hover:border-blue-300 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">{demo.label}</p>
                    <p className="text-[11px] font-mono text-slate-600 truncate">
                      {demo.identifier} · {demo.password}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">{demo.note}</p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleQuickDemoLogin(demo.identifier, demo.password)}
                    className="px-3 py-1.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Demo Sign In
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {forgotOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#2563EB]" />
                <h3 className="text-base font-semibold text-slate-900">Reset Account Password</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setForgotOpen(false);
                  setResetError(null);
                  setResetMsg(null);
                }}
                aria-label="Close password reset"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {resetError && (
              <div className="mb-3 p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {resetError}
              </div>
            )}
            {resetMsg && (
              <div className="mb-3 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {resetMsg}
              </div>
            )}

            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="space-y-4">
                <p className="text-xs text-slate-600">
                  Enter your E-Tutor email or username to generate a verification reset code.
                </p>
                <input
                  type="text"
                  required
                  value={resetId}
                  onChange={(e) => setResetId(e.target.value)}
                  placeholder="Email or username (e.g. teacher1)"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F2342] hover:bg-[#1E3A5F] rounded-lg cursor-pointer"
                  >
                    Generate Reset Code
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Reset Code</label>
                  <input
                    type="text"
                    required
                    value={resetCode}
                    onChange={(e) => setResetCode(e.target.value)}
                    placeholder="6-digit verification code"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    New Password (min 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPwd}
                    onChange={(e) => setNewPwd(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setResetStep('request')}
                    className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
