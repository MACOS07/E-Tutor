import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  Link2,
  PlayCircle,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { LayoutShell, type NavItem } from '../LayoutShell.tsx';
import { OnlineTestRunner } from './OnlineTestRunner.tsx';
import { useAuthData } from '../../context/AuthDataContext.tsx';
import { sanitizeSafeUrl, validateAttachmentFile } from '../../utils/validation.ts';
import type { Assignment, Test } from '../../types/etutor.ts';

const STUDENT_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'schedule', label: 'My Schedule', icon: Calendar },
  { id: 'tests', label: 'Online Tests', icon: ClipboardCheck },
  { id: 'materials', label: 'Study Materials', icon: BookOpen },
  { id: 'performance', label: 'My Performance', icon: BarChart3 },
  { id: 'assignments', label: 'Assignments', icon: FileText },
  { id: 'notifications', label: 'Notifications', icon: Bell },
];

interface StudentDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function StudentDashboard({ activeTab, onTabChange }: StudentDashboardProps) {
  const { user, dataset, submitTestAttempt, submitAssignment, markNotificationRead } = useAuthData();

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [activeExam, setActiveExam] = useState<Test | null>(null);
  const [materialSubjectFilter, setMaterialSubjectFilter] = useState('all');
  const [materialTypeFilter, setMaterialTypeFilter] = useState('all');

  // Assignment submission modal
  const [submittingAssignment, setSubmittingAssignment] = useState<Assignment | null>(null);
  const [submissionText, setSubmissionText] = useState('');
  const [submissionUrl, setSubmissionUrl] = useState('');
  const [fileCheckMsg, setFileCheckMsg] = useState<string | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const myStudent = useMemo(
    () => dataset.students.find((s) => s.uid === user?.uid) || dataset.students[0] || null,
    [dataset.students, user]
  );

  const myCourse = useMemo(
    () => dataset.courses.find((c) => c.id === myStudent?.courseId) || null,
    [dataset.courses, myStudent]
  );

  const myClass = useMemo(
    () => dataset.classes.find((c) => c.id === myStudent?.classId) || null,
    [dataset.classes, myStudent]
  );

  const mySubjects = useMemo(
    () => dataset.subjects.filter((s) => !myStudent || s.classId === myStudent.classId),
    [dataset.subjects, myStudent]
  );

  const mySchedules = useMemo(
    () => dataset.schedules.filter((sc) => !myStudent || sc.classId === myStudent.classId),
    [dataset.schedules, myStudent]
  );

  const myAttendance = useMemo(
    () => dataset.attendance.filter((a) => a.studentUid === user?.uid),
    [dataset.attendance, user]
  );

  const attendancePct = useMemo(() => {
    if (myAttendance.length === 0) return 0;
    const present = myAttendance.filter((a) => a.status === 'Present').length;
    return Math.round((present / myAttendance.length) * 100);
  }, [myAttendance]);

  const myTests = useMemo(
    () => dataset.tests.filter((t) => t.published && (!myStudent || t.classId === myStudent.classId)),
    [dataset.tests, myStudent]
  );

  const myAttempts = useMemo(
    () => dataset.test_attempts.filter((a) => a.studentUid === user?.uid),
    [dataset.test_attempts, user]
  );

  const avgExamScore = useMemo(() => {
    if (myAttempts.length === 0) return 0;
    return Math.round(myAttempts.reduce((s, a) => s + a.percentage, 0) / myAttempts.length);
  }, [myAttempts]);

  const myAssignments = useMemo(
    () => dataset.assignments.filter((a) => !myStudent || a.classId === myStudent.classId),
    [dataset.assignments, myStudent]
  );

  const mySubmissions = useMemo(
    () => dataset.submissions.filter((s) => s.studentUid === user?.uid),
    [dataset.submissions, user]
  );

  const pendingAssignmentsCount = useMemo(() => {
    const submittedIds = new Set(mySubmissions.map((s) => s.assignmentId));
    return myAssignments.filter((a) => !submittedIds.has(a.id)).length;
  }, [myAssignments, mySubmissions]);

  const myMaterials = useMemo(() => {
    return dataset.study_materials.filter((m) => {
      const matchesClass = !myStudent || m.classId === myStudent.classId;
      const matchesSub = materialSubjectFilter === 'all' || m.subjectId === materialSubjectFilter;
      const matchesType = materialTypeFilter === 'all' || m.type === materialTypeFilter;
      return matchesClass && matchesSub && matchesType;
    });
  }, [dataset.study_materials, myStudent, materialSubjectFilter, materialTypeFilter]);

  const myNotifications = useMemo(
    () =>
      dataset.notifications.filter(
        (n) => n.recipientUid === user?.uid || n.audience === 'all' || n.audience === 'students'
      ),
    [dataset.notifications, user]
  );

  const subjectPerformance = useMemo(() => {
    return mySubjects.map((sub) => {
      const attempts = myAttempts.filter((a) => a.subjectId === sub.id);
      const score =
        attempts.length > 0
          ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
          : 0;
      const att = myAttendance.filter((a) => a.subjectId === sub.id);
      const attPct =
        att.length > 0
          ? Math.round((att.filter((a) => a.status === 'Present').length / att.length) * 100)
          : 0;
      return {
        code: sub.code,
        name: sub.name,
        score,
        attendance: attPct,
      };
    });
  }, [mySubjects, myAttempts, myAttendance]);

  const testTrendData = useMemo(() => {
    return myAttempts.map((att, idx) => {
      const tst = dataset.tests.find((t) => t.id === att.testId);
      return {
        name: tst ? tst.title.slice(0, 18) : `Test ${idx + 1}`,
        score: att.percentage,
      };
    });
  }, [myAttempts, dataset.tests]);

  const handleAssignmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submittingAssignment) return;
    try {
      await submitAssignment({
        assignmentId: submittingAssignment.id,
        submissionText,
        fileUrl: submissionUrl || undefined,
      });
      setSubmittingAssignment(null);
      setSubmissionText('');
      setSubmissionUrl('');
      setFileCheckMsg(null);
      notify('ok', 'Assignment submitted successfully.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Submission failed.');
    }
  };

  const currentNavLabel = STUDENT_NAV.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <LayoutShell
      navItems={STUDENT_NAV}
      activeTab={activeTab}
      onSelectTab={(t) => {
        setActiveExam(null);
        onTabChange(t);
      }}
      pageTitle={activeExam ? `Online Exam · ${activeExam.title}` : currentNavLabel}
    >
      {toast && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg border text-sm ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Active Online Exam Focus Mode */}
      {activeExam ? (
        <OnlineTestRunner
          test={activeExam}
          subjectName={dataset.subjects.find((s) => s.id === activeExam.subjectId)?.name || 'Subject'}
          onSubmitAnswers={submitTestAttempt}
          onClose={() => setActiveExam(null)}
        />
      ) : (
        <>
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-mono text-blue-700">
                    {myStudent?.rollNumber || 'STUDENT'} · {myClass?.name || 'Active Enrollment'}
                  </p>
                  <h2 className="font-display text-2xl font-semibold text-slate-900 mt-1">
                    Welcome back, {user?.displayName}
                  </h2>
                  <p className="text-sm text-slate-500 mt-1">
                    {myCourse?.name || 'Academic Program'} · Semester {myStudent?.semester || 1} · Section{' '}
                    {myStudent?.section || 'A'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onTabChange('tests')}
                  className="px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                >
                  View Available Tests
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Attendance Rate</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {attendancePct}%
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {attendancePct >= 75 ? 'Meets 75% requirement' : 'Below 75% target'}
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Exam Average</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-blue-700 mt-1">
                    {avgExamScore}%
                  </p>
                  <p className="text-xs text-slate-400 mt-1">{myAttempts.length} tests completed</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Available Tests</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {myTests.length}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Published examinations</p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <p className="text-xs text-slate-500 font-medium">Pending Assignments</p>
                  <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                    {pendingAssignmentsCount}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">{mySubmissions.length} submitted</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">Personal Exam Trend</h3>
                  {testTrendData.length > 0 ? (
                    <div className="h-60">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={testTrendData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="score"
                            name="Score %"
                            stroke="#2563EB"
                            fill="#DBEAFE"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 py-16 text-center">
                      Attempt a published online test to see your performance curve.
                    </p>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Announcements</h3>
                  <div className="divide-y divide-slate-100">
                    {dataset.announcements.slice(0, 4).map((a) => (
                      <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                        <p className="text-sm font-medium text-slate-900">{a.title}</p>
                        <p className="text-xs text-slate-600 mt-1 line-clamp-2">{a.content}</p>
                        <p className="text-[11px] text-slate-400 mt-1">{a.authorName}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Upcoming Schedule & Recent Results */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Weekly Lecture Schedule</h3>
                  <div className="divide-y divide-slate-100">
                    {mySchedules.slice(0, 5).map((sc) => {
                      const sub = dataset.subjects.find((s) => s.id === sc.subjectId);
                      return (
                        <div key={sc.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-slate-900">{sub?.name || sc.subjectId}</p>
                            <p className="text-xs text-slate-500">
                              {sc.dayOfWeek} · {sc.startTime}–{sc.endTime} · Room {sc.room}
                            </p>
                          </div>
                          <span className="text-xs font-mono text-slate-500">{sub?.code}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Exam Results</h3>
                  <div className="divide-y divide-slate-100">
                    {myAttempts.slice(0, 5).map((att) => {
                      const tst = dataset.tests.find((t) => t.id === att.testId);
                      return (
                        <div key={att.id} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {tst?.title || att.testId}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {att.feedback || 'Evaluated automatically'}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                            {tst && !tst.resultsPublished ? 'Pending' : `${att.score}/${att.totalMarks} (${att.percentage}%)`}
                          </span>
                        </div>
                      );
                    })}
                    {myAttempts.length === 0 && (
                      <p className="text-sm text-slate-500 py-6 text-center">No exam results yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* A. MY PROFILE */}
          {activeTab === 'profile' && (
            <div className="space-y-6">
              <div className="bg-white border border-slate-200 rounded-xl p-6">
                <h2 className="font-display text-lg font-semibold text-slate-900 mb-4">
                  Student Academic Profile
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Full Name</p>
                    <p className="font-medium text-slate-900 mt-0.5">{myStudent?.name || user?.displayName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Roll Number</p>
                    <p className="font-mono font-medium text-slate-900 mt-0.5">
                      {myStudent?.rollNumber || 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Email</p>
                    <p className="font-medium text-slate-900 mt-0.5">{user?.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Course</p>
                    <p className="font-medium text-slate-900 mt-0.5">{myCourse?.name || '—'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Class & Semester</p>
                    <p className="font-medium text-slate-900 mt-0.5">
                      {myClass?.name || `Semester ${myStudent?.semester || 1} · Sec ${myStudent?.section || 'A'}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Academic Status</p>
                    <p className="font-medium text-emerald-700 mt-0.5 capitalize">
                      {myStudent?.status || 'active'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Enrolled Subjects & Assigned Faculty
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="px-5 py-3 font-medium">Code</th>
                        <th className="px-5 py-3 font-medium">Subject</th>
                        <th className="px-5 py-3 font-medium">Faculty Instructor</th>
                        <th className="px-5 py-3 font-medium">Department</th>
                        <th className="px-5 py-3 font-medium text-right">Credits</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {mySubjects.map((sub) => {
                        const tr = dataset.teachers.find((t) => t.id === sub.teacherId);
                        return (
                          <tr key={sub.id} className="hover:bg-slate-50">
                            <td className="px-5 py-3 font-mono text-xs text-blue-700">{sub.code}</td>
                            <td className="px-5 py-3 font-medium text-slate-900">{sub.name}</td>
                            <td className="px-5 py-3 text-slate-700">
                              {tr?.name || 'Faculty'} {tr?.qualification ? `· ${tr.qualification}` : ''}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500">{tr?.department || '—'}</td>
                            <td className="px-5 py-3 text-right font-mono tabular-nums">{sub.credits}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* B. MY SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Weekly Lecture Timetable
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{myClass?.name || 'Class Schedule'}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-5 py-3 font-medium">Day</th>
                      <th className="px-5 py-3 font-medium">Time Slot</th>
                      <th className="px-5 py-3 font-medium">Subject</th>
                      <th className="px-5 py-3 font-medium">Faculty</th>
                      <th className="px-5 py-3 font-medium">Room</th>
                      <th className="px-5 py-3 font-medium">Lecture Topic</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {mySchedules.map((sc) => {
                      const sub = dataset.subjects.find((s) => s.id === sc.subjectId);
                      const tr = dataset.teachers.find((t) => t.id === sc.teacherId);
                      return (
                        <tr key={sc.id} className="hover:bg-slate-50">
                          <td className="px-5 py-3 font-medium text-slate-900">{sc.dayOfWeek}</td>
                          <td className="px-5 py-3 font-mono text-xs tabular-nums text-slate-700">
                            {sc.startTime} – {sc.endTime}
                          </td>
                          <td className="px-5 py-3 font-medium text-slate-900">
                            {sub?.code} · {sub?.name}
                          </td>
                          <td className="px-5 py-3 text-slate-600">{tr?.name || '—'}</td>
                          <td className="px-5 py-3 font-mono text-xs text-slate-700">{sc.room}</td>
                          <td className="px-5 py-3 text-xs text-slate-600">{sc.topic || 'Regular Session'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* C. UPCOMING & ONLINE TESTS */}
          {activeTab === 'tests' && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Online MCQ Examinations
                </h2>
                <p className="text-sm text-slate-500">
                  Start any published examination below. Timed tests auto-submit when the countdown completes.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {myTests.map((t) => {
                  const sub = dataset.subjects.find((s) => s.id === t.subjectId);
                  const attempt = myAttempts.find((a) => a.testId === t.id);
                  const canAttempt = !attempt || t.allowRetake;
                  return (
                    <div
                      key={t.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-mono text-blue-700">
                          {sub?.code} · {sub?.name}
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">{t.title}</h3>
                        <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                          {t.date} at {t.startTime} · {t.durationMinutes} mins · {t.questions.length} MCQs ·{' '}
                          {t.totalMarks} marks
                        </p>

                        {attempt && (
                          <div className="mt-3 p-3 bg-[#F8FAFC] border border-slate-200 rounded-lg text-xs">
                            {t.resultsPublished ? (
                              <p className="font-medium text-slate-900">
                                Last Score:{' '}
                                <span className="font-mono text-blue-700">
                                  {attempt.score}/{attempt.totalMarks} ({attempt.percentage}%)
                                </span>
                                {attempt.feedback && (
                                  <span className="block text-slate-600 font-normal mt-1">
                                    Feedback: {attempt.feedback}
                                  </span>
                                )}
                              </p>
                            ) : (
                              <p className="text-slate-600">
                                Attempt submitted. Results awaiting publication by faculty.
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs text-slate-500">
                          {t.allowRetake ? 'Retakes enabled' : 'Single attempt only'}
                        </span>
                        {canAttempt ? (
                          <button
                            type="button"
                            onClick={() => setActiveExam(t)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
                          >
                            <PlayCircle className="w-4 h-4" />
                            {attempt ? 'Retake Test' : 'Start Test'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            Completed
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {myTests.length === 0 && (
                  <p className="text-sm text-slate-500">No published examinations available right now.</p>
                )}
              </div>
            </div>
          )}

          {/* D. STUDY MATERIALS */}
          {activeTab === 'materials' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Study Materials & Video Lectures
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={materialSubjectFilter}
                    onChange={(e) => setMaterialSubjectFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">All Subjects</option>
                    {mySubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={materialTypeFilter}
                    onChange={(e) => setMaterialTypeFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="all">All Resource Types</option>
                    <option value="video">Video Lectures</option>
                    <option value="pdf">PDF Notes</option>
                    <option value="notes">Study Guides</option>
                    <option value="link">Reference Links</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {myMaterials.map((m) => {
                  const sub = dataset.subjects.find((s) => s.id === m.subjectId);
                  const safeHref = sanitizeSafeUrl(m.url) || '#';
                  return (
                    <div
                      key={m.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs font-mono text-blue-700 uppercase">
                          <span>{sub?.code}</span>
                          <span>{m.type}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mt-1.5">{m.title}</h3>
                        {m.description && (
                          <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{m.description}</p>
                        )}
                      </div>
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-xs font-medium rounded-lg transition-colors"
                      >
                        {m.type === 'video' ? (
                          <Video className="w-3.5 h-3.5" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        Open Resource
                      </a>
                    </div>
                  );
                })}
                {myMaterials.length === 0 && (
                  <p className="text-sm text-slate-500">No study materials match the selected filters.</p>
                )}
              </div>
            </div>
          )}

          {/* E. MY PERFORMANCE */}
          {activeTab === 'performance' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">
                    Subject-Wise Marks & Attendance (%)
                  </h3>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={subjectPerformance}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                        <Tooltip />
                        <Bar dataKey="score" name="Exam Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="attendance" name="Attendance %" fill="#0F2342" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4">
                    Test-Wise Score Progression
                  </h3>
                  {testTrendData.length > 0 ? (
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={testTrendData}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                          <Tooltip />
                          <Area
                            type="monotone"
                            dataKey="score"
                            name="Score %"
                            stroke="#2563EB"
                            fill="#DBEAFE"
                            strokeWidth={2}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500 py-16 text-center">No tests attempted yet.</p>
                  )}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">Examination Result Transcript</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                      <tr>
                        <th className="px-4 py-3 font-medium">Test Name</th>
                        <th className="px-4 py-3 font-medium">Subject</th>
                        <th className="px-4 py-3 font-medium text-right">Marks</th>
                        <th className="px-4 py-3 font-medium text-right">Percentage</th>
                        <th className="px-4 py-3 font-medium">Teacher Feedback</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {myAttempts.map((att) => {
                        const tst = dataset.tests.find((t) => t.id === att.testId);
                        const sub = dataset.subjects.find((s) => s.id === att.subjectId);
                        return (
                          <tr key={att.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-medium text-slate-900">{tst?.title || att.testId}</td>
                            <td className="px-4 py-3 text-slate-600">{sub?.name || att.subjectId}</td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums">
                              {tst && !tst.resultsPublished ? '—' : `${att.score}/${att.totalMarks}`}
                            </td>
                            <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-blue-700">
                              {tst && !tst.resultsPublished ? 'Pending' : `${att.percentage}%`}
                            </td>
                            <td className="px-4 py-3 text-slate-600">{att.feedback || '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* F. ASSIGNMENTS */}
          {activeTab === 'assignments' && (
            <div className="space-y-5">
              <h2 className="font-display text-lg font-semibold text-slate-900">Course Assignments</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {myAssignments.map((asgn) => {
                  const sub = dataset.subjects.find((s) => s.id === asgn.subjectId);
                  const subm = mySubmissions.find((s) => s.assignmentId === asgn.id);
                  const safeRef = asgn.attachmentUrl ? sanitizeSafeUrl(asgn.attachmentUrl) : null;
                  return (
                    <div
                      key={asgn.id}
                      className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs font-mono text-blue-700">
                          {sub?.code} · Due {asgn.deadline} · Max {asgn.maxMarks} marks
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">{asgn.title}</h3>
                        <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{asgn.description}</p>
                        {safeRef && (
                          <a
                            href={safeRef}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-700 hover:underline mt-2"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            Reference Material
                          </a>
                        )}
                        {subm && (
                          <div className="mt-3 p-3 bg-[#F8FAFC] border border-slate-200 rounded-lg text-xs space-y-1">
                            <p className="font-medium text-slate-900 capitalize">
                              Status: {subm.status}{' '}
                              {subm.marks !== undefined && `· Marks: ${subm.marks}/${asgn.maxMarks}`}
                            </p>
                            {subm.feedback && <p className="text-slate-600">Feedback: {subm.feedback}</p>}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex justify-end">
                        {!subm || subm.status === 'pending' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSubmittingAssignment(asgn);
                              setSubmissionText(subm?.submissionText || '');
                              setSubmissionUrl(subm?.fileUrl || '');
                            }}
                            className="px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-xs font-medium rounded-lg cursor-pointer"
                          >
                            {subm ? 'Update Submission' : 'Submit Assignment'}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            Graded
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* G. NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-slate-900">Notifications</h2>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {myNotifications.filter((n) => !n.isRead).length} unread
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {myNotifications.map((n) => (
                  <div
                    key={n.id}
                    className={`px-6 py-4 flex items-start justify-between gap-4 ${
                      n.isRead ? 'bg-white' : 'bg-blue-50/40'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                      <p className="text-sm text-slate-600 mt-0.5">{n.message}</p>
                      <p className="text-xs text-slate-400 mt-1 capitalize">
                        {n.category} · {new Date(n.createdAt).toLocaleString()}
                      </p>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => void markNotificationRead(n.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark Read
                      </button>
                    )}
                  </div>
                ))}
                {myNotifications.length === 0 && (
                  <p className="p-8 text-center text-sm text-slate-500">No notifications yet.</p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Submit Assignment Modal */}
      {submittingAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-semibold text-slate-900">
                Submit: {submittingAssignment.title}
              </h3>
              <button
                type="button"
                onClick={() => setSubmittingAssignment(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignmentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Written Response / Summary
                </label>
                <textarea
                  required
                  rows={4}
                  value={submissionText}
                  onChange={(e) => setSubmissionText(e.target.value)}
                  placeholder="Describe your solution or paste key findings..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Repository / Document Link (optional https://...)
                </label>
                <input
                  type="url"
                  value={submissionUrl}
                  onChange={(e) => setSubmissionUrl(e.target.value)}
                  placeholder="https://github.com/... or Google Drive link"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Optional local file validation (PDF/DOCX/ZIP ≤ 5MB):
                </label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.zip,.png,.jpg"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const check = validateAttachmentFile(file);
                    if (!check.valid) {
                      notify('err', check.error || 'Invalid file.');
                      e.target.value = '';
                      return;
                    }
                    setFileCheckMsg(`Verified: ${file.name} (${Math.round(file.size / 1024)} KB)`);
                  }}
                  className="text-xs text-slate-600"
                />
                {fileCheckMsg && <p className="text-[11px] text-emerald-700 mt-1">{fileCheckMsg}</p>}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubmittingAssignment(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  Submit Work
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </LayoutShell>
  );
}
