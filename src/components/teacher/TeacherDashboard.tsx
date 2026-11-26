import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileText,
  LayoutDashboard,
  Link2,
  Plus,
  Search,
  Trash2,
  Users,
  Video,
  X,
  Check,
  Award,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ScatterChart,
  Scatter,
  ZAxis,
} from 'recharts';
import { LayoutShell, type NavItem } from '../LayoutShell.tsx';
import { StudentProfileModal } from '../StudentProfileModal.tsx';
import { useAuthData } from '../../context/AuthDataContext.tsx';
import { sanitizeSafeUrl, validateAttachmentFile } from '../../utils/validation.ts';
import type { MCQQuestion, Schedule, Student, StudyMaterial, Test } from '../../types/etutor.ts';

const TEACHER_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Student Monitoring', icon: Users },
  { id: 'tests', label: 'Examinations & MCQs', icon: ClipboardCheck },
  { id: 'attendance', label: 'Attendance', icon: CheckCircle2 },
  { id: 'lectures', label: 'Lectures & Materials', icon: Video },
  { id: 'assignments', label: 'Assignments', icon: FileText },
  { id: 'analytics', label: 'Performance Reports', icon: BarChart3 },
];

interface TeacherDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function TeacherDashboard({ activeTab, onTabChange }: TeacherDashboardProps) {
  const {
    user,
    dataset,
    addSchedule,
    deleteSchedule,
    saveAttendanceBulk,
    createTest,
    updateTest,
    deleteTest,
    gradeTestAttempt,
    addStudyMaterial,
    deleteStudyMaterial,
    createAssignment,
    deleteAssignment,
    gradeSubmission,
  } = useAuthData();

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // Teacher's assigned subjects and students
  const mySubjects = useMemo(
    () => dataset.subjects.filter((s) => s.teacherUid === user?.uid),
    [dataset.subjects, user]
  );

  const myClassIds = useMemo(() => new Set(mySubjects.map((s) => s.classId)), [mySubjects]);

  const myStudents = useMemo(
    () =>
      dataset.students.filter(
        (st) => st.teacherUids.includes(user?.uid || '') || myClassIds.has(st.classId)
      ),
    [dataset.students, user, myClassIds]
  );

  const myTests = useMemo(
    () => dataset.tests.filter((t) => t.teacherUid === user?.uid),
    [dataset.tests, user]
  );

  const myAssignments = useMemo(
    () => dataset.assignments.filter((a) => a.teacherUid === user?.uid),
    [dataset.assignments, user]
  );

  const mySubmissions = useMemo(
    () => dataset.submissions.filter((s) => s.teacherUid === user?.uid),
    [dataset.submissions, user]
  );

  const myAttempts = useMemo(
    () => dataset.test_attempts.filter((a) => a.teacherUid === user?.uid),
    [dataset.test_attempts, user]
  );

  const myMaterials = useMemo(
    () => dataset.study_materials.filter((m) => m.teacherUid === user?.uid),
    [dataset.study_materials, user]
  );

  const mySchedules = useMemo(
    () => dataset.schedules.filter((sc) => sc.teacherUid === user?.uid),
    [dataset.schedules, user]
  );

  const pendingSubmissionsCount = useMemo(
    () => mySubmissions.filter((s) => s.status === 'pending').length,
    [mySubmissions]
  );

  const avgClassScore = useMemo(() => {
    if (myAttempts.length === 0) return 0;
    return Math.round(myAttempts.reduce((sum, a) => sum + a.percentage, 0) / myAttempts.length);
  }, [myAttempts]);

  // Student analytics rows
  const studentRows = useMemo(() => {
    return myStudents.map((st) => {
      const att = dataset.attendance.filter(
        (a) => a.studentId === st.id && a.teacherUid === user?.uid
      );
      const present = att.filter((a) => a.status === 'Present').length;
      const attPct = att.length > 0 ? Math.round((present / att.length) * 100) : 0;

      const attempts = myAttempts.filter((a) => a.studentId === st.id);
      const avgPct =
        attempts.length > 0
          ? Math.round(attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length)
          : 0;

      let trend: 'Improving' | 'Stable' | 'Needs Attention' = 'Stable';
      if (attPct < 75 || (attempts.length > 0 && avgPct < 60)) {
        trend = 'Needs Attention';
      } else if (attempts.length >= 2 && attempts[attempts.length - 1].percentage > attempts[0].percentage) {
        trend = 'Improving';
      }

      const subCount = mySubmissions.filter((s) => s.studentId === st.id).length;
      const cls = dataset.classes.find((c) => c.id === st.classId);

      return {
        student: st,
        className: cls?.name || `Sem ${st.semester} · Sec ${st.section}`,
        attPct,
        attTotal: att.length,
        attPresent: present,
        avgPct,
        testsTaken: attempts.length,
        subCount,
        trend,
      };
    });
  }, [myStudents, dataset.attendance, dataset.classes, myAttempts, mySubmissions, user]);

  const studentsNeedingAttention = useMemo(
    () => studentRows.filter((r) => r.trend === 'Needs Attention'),
    [studentRows]
  );

  // Student search & filter
  const [studentSearch, setStudentSearch] = useState('');
  const [studentClassFilter, setStudentClassFilter] = useState('all');

  const filteredStudentRows = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return studentRows.filter((r) => {
      const matchesClass = studentClassFilter === 'all' || r.student.classId === studentClassFilter;
      const matchesQ =
        !q ||
        r.student.name.toLowerCase().includes(q) ||
        r.student.rollNumber.toLowerCase().includes(q);
      return matchesClass && matchesQ;
    });
  }, [studentRows, studentSearch, studentClassFilter]);

  // --- Attendance State ---
  const [attSubjectId, setAttSubjectId] = useState('');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attMap, setAttMap] = useState<Record<string, 'Present' | 'Absent'>>({});
  const [attViewMode, setAttViewMode] = useState<'mark' | 'report'>('mark');

  const activeAttSubject = mySubjects.find((s) => s.id === attSubjectId) || mySubjects[0];

  const attRoster = useMemo(() => {
    if (!activeAttSubject) return [];
    return myStudents.filter((s) => s.classId === activeAttSubject.classId);
  }, [activeAttSubject, myStudents]);

  useEffect(() => {
    if (!activeAttSubject) return;
    const nextMap: Record<string, 'Present' | 'Absent'> = {};
    for (const st of attRoster) {
      const existing = dataset.attendance.find(
        (a) => a.date === attDate && a.subjectId === activeAttSubject.id && a.studentId === st.id
      );
      nextMap[st.id] = existing ? existing.status : 'Present';
    }
    setAttMap(nextMap);
  }, [activeAttSubject, attDate, attRoster, dataset.attendance]);

  const handleSaveAttendance = async () => {
    if (!activeAttSubject) return;
    try {
      const entries = attRoster.map((st) => ({
        studentId: st.id,
        status: attMap[st.id] || 'Present',
      }));
      await saveAttendanceBulk({
        date: attDate,
        subjectId: activeAttSubject.id,
        entries,
      });
      notify('ok', `Attendance saved for ${activeAttSubject.code} on ${attDate}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save attendance.');
    }
  };

  // --- Examination Builder State ---
  const [testModalOpen, setTestModalOpen] = useState(false);
  const [testForm, setTestForm] = useState({
    title: '',
    subjectId: '',
    date: new Date().toISOString().slice(0, 10),
    startTime: '10:00',
    durationMinutes: 20,
    published: true,
    resultsPublished: true,
    allowRetake: false,
  });
  const [questions, setQuestions] = useState<MCQQuestion[]>([
    {
      id: 'q1',
      prompt: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      marks: 5,
    },
  ]);
  const [viewingTestSubmissions, setViewingTestSubmissions] = useState<Test | null>(null);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});

  const addQuestionRow = () => {
    setQuestions((prev) => [
      ...prev,
      {
        id: `q${prev.length + 1}`,
        prompt: '',
        options: ['', '', '', ''],
        correctIndex: 0,
        marks: 5,
      },
    ]);
  };

  const handleCreateTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const subjectId = testForm.subjectId || mySubjects[0]?.id;
    if (!subjectId) {
      notify('err', 'No subject assigned to create a test.');
      return;
    }
    const validQuestions = questions.filter(
      (q) => q.prompt.trim() && q.options.every((opt) => opt.trim())
    );
    if (validQuestions.length === 0) {
      notify('err', 'Please complete at least one MCQ question with 4 options.');
      return;
    }
    try {
      await createTest({
        title: testForm.title,
        subjectId,
        date: testForm.date,
        startTime: testForm.startTime,
        durationMinutes: Number(testForm.durationMinutes),
        published: testForm.published,
        resultsPublished: testForm.resultsPublished,
        allowRetake: testForm.allowRetake,
        questions: validQuestions,
      });
      setTestModalOpen(false);
      setTestForm({
        title: '',
        subjectId: '',
        date: new Date().toISOString().slice(0, 10),
        startTime: '10:00',
        durationMinutes: 20,
        published: true,
        resultsPublished: true,
        allowRetake: false,
      });
      setQuestions([{ id: 'q1', prompt: '', options: ['', '', '', ''], correctIndex: 0, marks: 5 }]);
      notify('ok', 'Examination created and saved.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to create test.');
    }
  };

  // --- Lecture & Materials State ---
  const [scheduleForm, setScheduleForm] = useState({
    subjectId: '',
    dayOfWeek: 'Monday' as Schedule['dayOfWeek'],
    startTime: '09:00',
    endTime: '10:00',
    room: '',
    topic: '',
  });
  const [materialForm, setMaterialForm] = useState({
    title: '',
    description: '',
    subjectId: '',
    type: 'video' as StudyMaterial['type'],
    url: '',
  });
  const [fileUploadInfo, setFileUploadInfo] = useState<string | null>(null);

  // --- Assignments State ---
  const [assignmentForm, setAssignmentForm] = useState({
    title: '',
    description: '',
    subjectId: '',
    deadline: '2026-12-05',
    maxMarks: 25,
    attachmentUrl: '',
  });
  const [gradeDrafts, setGradeDrafts] = useState<Record<string, { marks: number; feedback: string }>>({});

  // Subject Analytics
  const subjectAnalytics = useMemo(() => {
    return mySubjects.map((sub) => {
      const subAttempts = myAttempts.filter((a) => a.subjectId === sub.id);
      const scores = subAttempts.map((a) => a.percentage);
      const avg = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
      const max = scores.length > 0 ? Math.max(...scores) : 0;
      const min = scores.length > 0 ? Math.min(...scores) : 0;
      const subAtt = dataset.attendance.filter((a) => a.subjectId === sub.id);
      const attPct =
        subAtt.length > 0
          ? Math.round((subAtt.filter((a) => a.status === 'Present').length / subAtt.length) * 100)
          : 0;
      return {
        code: sub.code,
        name: sub.name,
        avg,
        highest: max,
        lowest: min,
        attendance: attPct,
      };
    });
  }, [mySubjects, myAttempts, dataset.attendance]);

  const currentNavLabel = TEACHER_NAV.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <LayoutShell
      navItems={TEACHER_NAV}
      activeTab={activeTab}
      onSelectTab={onTabChange}
      pageTitle={currentNavLabel}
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

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Faculty Console · {user?.displayName}
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Monitor assigned students, conduct MCQ exams, log attendance, and publish study materials.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onTabChange('attendance')}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg cursor-pointer"
              >
                Mark Attendance
              </button>
              <button
                type="button"
                onClick={() => {
                  onTabChange('tests');
                  setTestModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                New MCQ Test
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              { label: 'Assigned Students', value: myStudents.length, sub: `Across ${myClassIds.size} classes` },
              { label: 'Assigned Subjects', value: mySubjects.length, sub: mySubjects.map((s) => s.code).join(' · ') || 'None' },
              { label: 'Weekly Lectures', value: mySchedules.length, sub: 'Scheduled slots' },
              { label: 'Active Tests', value: myTests.length, sub: `${myAttempts.length} submissions` },
              { label: 'Pending Reviews', value: pendingSubmissionsCount, sub: `${myAssignments.length} assignments` },
              { label: 'Class Avg Score', value: `${avgClassScore}%`, sub: `${studentsNeedingAttention.length} alerts` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-medium">{kpi.label}</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {kpi.value}
                </p>
                <p className="text-xs text-slate-400 mt-1 truncate">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* Charts + Attention List */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Subject Performance & Attendance Overview
              </h3>
              {subjectAnalytics.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjectAnalytics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="avg" name="Exam Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="attendance" name="Attendance %" fill="#0F2342" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-16 text-center">No subjects assigned yet.</p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">Students Requiring Attention</h3>
                <AlertTriangle className="w-4 h-4 text-amber-600" />
              </div>
              <div className="divide-y divide-slate-100">
                {studentsNeedingAttention.slice(0, 5).map((r) => (
                  <div key={r.student.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{r.student.name}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">
                        {r.student.rollNumber} · Att {r.attPct}% · Exam {r.avgPct}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(r.student)}
                      className="text-xs font-medium text-[#2563EB] hover:underline shrink-0 cursor-pointer"
                    >
                      Report
                    </button>
                  </div>
                ))}
                {studentsNeedingAttention.length === 0 && (
                  <p className="text-sm text-slate-500 py-6 text-center">
                    All assigned students meet attendance & score benchmarks.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Recent Activity & Today's Schedule */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Scheduled Lectures</h3>
              <div className="divide-y divide-slate-100">
                {mySchedules.slice(0, 5).map((sc) => {
                  const sub = dataset.subjects.find((s) => s.id === sc.subjectId);
                  return (
                    <div key={sc.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {sub?.code} · {sub?.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {sc.dayOfWeek} · {sc.startTime}–{sc.endTime} · Room {sc.room}
                        </p>
                      </div>
                      <span className="text-xs text-slate-500 truncate max-w-[160px]">
                        {sc.topic || 'Lecture'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Recent Student Activity</h3>
              <div className="divide-y divide-slate-100">
                {myAttempts.slice(0, 5).map((att) => {
                  const st = myStudents.find((s) => s.id === att.studentId);
                  const tst = myTests.find((t) => t.id === att.testId);
                  return (
                    <div key={att.id} className="py-2.5 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {st?.name || att.studentId}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          Submitted {tst?.title || att.testId}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums shrink-0">
                        {att.score}/{att.totalMarks} ({att.percentage}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* A. STUDENT MONITORING */}
      {activeTab === 'students' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search assigned students by name or roll number..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <select
                value={studentClassFilter}
                onChange={(e) => setStudentClassFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">All Assigned Classes</option>
                {dataset.classes
                  .filter((c) => myClassIds.has(c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {filteredStudentRows.length} students
            </span>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Roll No.</th>
                    <th className="px-4 py-3 font-medium">Student Name</th>
                    <th className="px-4 py-3 font-medium">Class</th>
                    <th className="px-4 py-3 font-medium text-right">Attendance %</th>
                    <th className="px-4 py-3 font-medium text-right">Exam Avg %</th>
                    <th className="px-4 py-3 font-medium text-right">Assignments</th>
                    <th className="px-4 py-3 font-medium">Standing</th>
                    <th className="px-4 py-3 font-medium text-right">Profile Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudentRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.student.rollNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.student.name}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{row.className}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className={row.attPct < 75 ? 'text-amber-700 font-semibold' : 'text-slate-900'}>
                          {row.attPct}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-blue-700">
                        {row.avgPct}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                        {row.subCount}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium">
                        {row.trend === 'Needs Attention' ? (
                          <span className="text-amber-700 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            Needs Attention
                          </span>
                        ) : (
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {row.trend}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(row.student)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Report
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredStudentRows.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                        No students matched your search criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* B. EXAMINATION MANAGEMENT */}
      {activeTab === 'tests' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Online MCQ Examinations
              </h2>
              <p className="text-sm text-slate-500">
                Create timed tests, publish to students, review auto-evaluated scores, and leave feedback.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTestModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Create Examination
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {myTests.map((t) => {
              const sub = dataset.subjects.find((s) => s.id === t.subjectId);
              const attempts = myAttempts.filter((a) => a.testId === t.id);
              const avg =
                attempts.length > 0
                  ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
                  : 0;
              return (
                <div key={t.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-mono text-blue-700">{sub?.code} · {sub?.name}</p>
                        <h3 className="text-base font-semibold text-slate-900 mt-1">{t.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteTest(t.id).then(() => notify('ok', 'Test deleted.'))}
                        title="Delete test"
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-500 mt-2 font-mono tabular-nums">
                      {t.date} at {t.startTime} · {t.durationMinutes} mins · {t.questions.length} MCQs · {t.totalMarks} marks
                    </p>
                    <p className="text-xs text-slate-600 mt-2">
                      Submissions: <strong className="font-mono tabular-nums">{attempts.length}</strong> · Class Avg:{' '}
                      <strong className="font-mono tabular-nums">{avg}%</strong>
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-3 text-xs">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={t.published}
                          onChange={(e) =>
                            void updateTest(t.id, { published: e.target.checked }).then(() =>
                              notify('ok', e.target.checked ? 'Test published.' : 'Test unpublished.')
                            )
                          }
                        />
                        Published
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={t.resultsPublished}
                          onChange={(e) =>
                            void updateTest(t.id, { resultsPublished: e.target.checked }).then(() =>
                              notify('ok', 'Result visibility updated.')
                            )
                          }
                        />
                        Show Results
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
                        <input
                          type="checkbox"
                          checked={t.allowRetake}
                          onChange={(e) =>
                            void updateTest(t.id, { allowRetake: e.target.checked }).then(() =>
                              notify('ok', 'Retake setting updated.')
                            )
                          }
                        />
                        Allow Retakes
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingTestSubmissions(t)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg cursor-pointer"
                    >
                      Submissions & Feedback
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* C. ATTENDANCE MANAGEMENT */}
      {activeTab === 'attendance' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setAttViewMode('mark')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  attViewMode === 'mark' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Mark Daily Attendance
              </button>
              <button
                type="button"
                onClick={() => setAttViewMode('report')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  attViewMode === 'report' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Monthly Attendance Report
              </button>
            </div>
          </div>

          {attViewMode === 'mark' ? (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Subject & Class</label>
                    <select
                      value={activeAttSubject?.id || ''}
                      onChange={(e) => setAttSubjectId(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {mySubjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Session Date</label>
                    <input
                      type="date"
                      value={attDate}
                      onChange={(e) => setAttDate(e.target.value)}
                      className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const all: Record<string, 'Present' | 'Absent'> = {};
                      attRoster.forEach((st) => (all[st.id] = 'Present'));
                      setAttMap(all);
                    }}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveAttendance()}
                    className="px-4 py-2 text-xs font-medium text-white bg-[#0F2342] hover:bg-[#1E3A5F] rounded-lg cursor-pointer"
                  >
                    Save Attendance
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Roll No.</th>
                      <th className="px-4 py-2.5 font-medium">Student Name</th>
                      <th className="px-4 py-2.5 font-medium text-right">Attendance Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attRoster.map((st) => {
                      const status = attMap[st.id] || 'Present';
                      return (
                        <tr key={st.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{st.rollNumber}</td>
                          <td className="px-4 py-2.5 font-medium text-slate-900">{st.name}</td>
                          <td className="px-4 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                              <button
                                type="button"
                                onClick={() => setAttMap((prev) => ({ ...prev, [st.id]: 'Present' }))}
                                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                                  status === 'Present'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Present
                              </button>
                              <button
                                type="button"
                                onClick={() => setAttMap((prev) => ({ ...prev, [st.id]: 'Absent' }))}
                                className={`px-3 py-1 text-xs font-medium rounded-md cursor-pointer ${
                                  status === 'Absent'
                                    ? 'bg-red-600 text-white'
                                    : 'text-slate-600 hover:text-slate-900'
                                }`}
                              >
                                Absent
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Student Attendance Percentages Across Assigned Subjects
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3 font-medium">Roll No.</th>
                      <th className="px-4 py-3 font-medium">Student</th>
                      <th className="px-4 py-3 font-medium text-right">Present</th>
                      <th className="px-4 py-3 font-medium text-right">Total Sessions</th>
                      <th className="px-4 py-3 font-medium text-right">Attendance %</th>
                      <th className="px-4 py-3 font-medium">Eligibility</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentRows.map((r) => (
                      <tr key={r.student.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{r.student.rollNumber}</td>
                        <td className="px-4 py-3 font-medium text-slate-900">{r.student.name}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.attPresent}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums">{r.attTotal}</td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold">
                          {r.attPct}%
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          {r.attPct >= 75 ? (
                            <span className="text-emerald-700">Eligible (≥75%)</span>
                          ) : (
                            <span className="text-amber-700">Shortage (&lt;75%)</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* D. LECTURES & STUDY MATERIALS */}
      {activeTab === 'lectures' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Add Study Material */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Share Video Lecture / PDF Notes
              </h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const subId = materialForm.subjectId || mySubjects[0]?.id || '';
                  void addStudyMaterial({ ...materialForm, subjectId: subId })
                    .then(() => {
                      setMaterialForm({ title: '', description: '', subjectId: '', type: 'video', url: '' });
                      setFileUploadInfo(null);
                      notify('ok', 'Study material published to students.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <select
                  value={materialForm.subjectId || mySubjects[0]?.id || ''}
                  onChange={(e) => setMaterialForm({ ...materialForm, subjectId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {mySubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={materialForm.type}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, type: e.target.value as StudyMaterial['type'] })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="video">Video Lecture Link</option>
                  <option value="pdf">PDF Notes</option>
                  <option value="notes">Written Study Guide</option>
                  <option value="link">Reference Link</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Resource Title"
                  value={materialForm.title}
                  onChange={(e) => setMaterialForm({ ...materialForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="url"
                  required
                  placeholder="https://... (YouTube, Drive PDF, or Doc URL)"
                  value={materialForm.url}
                  onChange={(e) => setMaterialForm({ ...materialForm, url: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Or validate a local study file (PDF/PPTX/DOCX ≤ 5MB):
                  </label>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.txt"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const check = validateAttachmentFile(file);
                      if (!check.valid) {
                        notify('err', check.error || 'Invalid file.');
                        e.target.value = '';
                        return;
                      }
                      setFileUploadInfo(`${file.name} (${Math.round(file.size / 1024)} KB) validated`);
                      if (!materialForm.title) {
                        setMaterialForm((prev) => ({ ...prev, title: file.name }));
                      }
                    }}
                    className="text-xs text-slate-600 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-slate-100 file:text-slate-700"
                  />
                  {fileUploadInfo && <p className="text-[11px] text-emerald-700 mt-1">{fileUploadInfo}</p>}
                </div>
                <textarea
                  rows={2}
                  placeholder="Brief description..."
                  value={materialForm.description}
                  onChange={(e) => setMaterialForm({ ...materialForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Publish Resource
                </button>
              </form>
            </div>

            {/* Materials List */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Uploaded Learning Resources</h3>
              <div className="divide-y divide-slate-100">
                {myMaterials.map((m) => {
                  const sub = dataset.subjects.find((s) => s.id === m.subjectId);
                  const safeHref = sanitizeSafeUrl(m.url) || '#';
                  return (
                    <div key={m.id} className="py-3 flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-xs font-mono text-blue-700 uppercase">
                          {m.type} · {sub?.code}
                        </p>
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-semibold text-slate-900 hover:text-blue-700 inline-flex items-center gap-1.5 mt-0.5"
                        >
                          {m.title}
                          <Link2 className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                        {m.description && <p className="text-xs text-slate-600 mt-1">{m.description}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteStudyMaterial(m.id).then(() => notify('ok', 'Resource deleted.'))}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
                {myMaterials.length === 0 && (
                  <p className="text-sm text-slate-500 py-8 text-center">No study materials uploaded yet.</p>
                )}
              </div>
            </div>
          </div>

          {/* Lecture Schedule Creator */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Schedule New Lecture</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void addSchedule({
                    ...scheduleForm,
                    subjectId: scheduleForm.subjectId || mySubjects[0]?.id || '',
                  })
                    .then(() => {
                      setScheduleForm({
                        subjectId: '',
                        dayOfWeek: 'Monday',
                        startTime: '09:00',
                        endTime: '10:00',
                        room: '',
                        topic: '',
                      });
                      notify('ok', 'Lecture scheduled.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <select
                  value={scheduleForm.subjectId || mySubjects[0]?.id || ''}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, subjectId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {mySubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={scheduleForm.dayOfWeek}
                  onChange={(e) =>
                    setScheduleForm({ ...scheduleForm, dayOfWeek: e.target.value as Schedule['dayOfWeek'] })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="time"
                    value={scheduleForm.startTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, startTime: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="time"
                    value={scheduleForm.endTime}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, endTime: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Classroom (e.g. LH-201)"
                  value={scheduleForm.room}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, room: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  placeholder="Lecture Topic"
                  value={scheduleForm.topic}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, topic: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Add Lecture Slot
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">My Lecture Timetable</h3>
              <div className="divide-y divide-slate-100">
                {mySchedules.map((sc) => {
                  const sub = dataset.subjects.find((s) => s.id === sc.subjectId);
                  return (
                    <div key={sc.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          {sub?.code} · {sub?.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {sc.dayOfWeek} · {sc.startTime}–{sc.endTime} · Room {sc.room}
                          {sc.topic ? ` · ${sc.topic}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteSchedule(sc.id).then(() => notify('ok', 'Lecture removed.'))}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* E. ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Create Assignment</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void createAssignment({
                    ...assignmentForm,
                    subjectId: assignmentForm.subjectId || mySubjects[0]?.id || '',
                  })
                    .then(() => {
                      setAssignmentForm({
                        title: '',
                        description: '',
                        subjectId: '',
                        deadline: '2026-12-05',
                        maxMarks: 25,
                        attachmentUrl: '',
                      });
                      notify('ok', 'Assignment published.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <select
                  value={assignmentForm.subjectId || mySubjects[0]?.id || ''}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, subjectId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {mySubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Assignment Title"
                  value={assignmentForm.title}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, title: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  required
                  rows={3}
                  placeholder="Instructions and deliverables..."
                  value={assignmentForm.description}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Deadline</label>
                    <input
                      type="date"
                      required
                      value={assignmentForm.deadline}
                      onChange={(e) => setAssignmentForm({ ...assignmentForm, deadline: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Max Marks</label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      required
                      value={assignmentForm.maxMarks}
                      onChange={(e) => setAssignmentForm({ ...assignmentForm, maxMarks: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <input
                  type="url"
                  placeholder="Optional reference material URL (https://...)"
                  value={assignmentForm.attachmentUrl}
                  onChange={(e) => setAssignmentForm({ ...assignmentForm, attachmentUrl: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Publish Assignment
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900">Published Assignments</h3>
              <div className="divide-y divide-slate-100">
                {myAssignments.map((a) => {
                  const sub = dataset.subjects.find((s) => s.id === a.subjectId);
                  const count = mySubmissions.filter((s) => s.assignmentId === a.id).length;
                  return (
                    <div key={a.id} className="py-3 flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-mono text-blue-700">
                          {sub?.code} · Due {a.deadline} · Max {a.maxMarks} marks
                        </p>
                        <h4 className="text-sm font-semibold text-slate-900 mt-0.5">{a.title}</h4>
                        <p className="text-xs text-slate-600 mt-1">{a.description}</p>
                        <p className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                          {count} student submissions
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteAssignment(a.id).then(() => notify('ok', 'Assignment deleted.'))}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Student Submissions Review Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Student Assignment Submissions</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Assignment</th>
                    <th className="px-4 py-3 font-medium">Submission Response</th>
                    <th className="px-4 py-3 font-medium">Marks</th>
                    <th className="px-4 py-3 font-medium">Feedback</th>
                    <th className="px-4 py-3 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {mySubmissions.map((subm) => {
                    const st = myStudents.find((s) => s.id === subm.studentId);
                    const asgn = myAssignments.find((a) => a.id === subm.assignmentId);
                    const draft = gradeDrafts[subm.id] || {
                      marks: subm.marks ?? asgn?.maxMarks ?? 20,
                      feedback: subm.feedback || '',
                    };
                    const safeFile = subm.fileUrl ? sanitizeSafeUrl(subm.fileUrl) : null;
                    return (
                      <tr key={subm.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{st?.name || subm.studentId}</p>
                          <p className="text-xs font-mono text-slate-500">{st?.rollNumber}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          <p className="font-medium">{asgn?.title || subm.assignmentId}</p>
                          <p className="text-slate-500 capitalize">Status: {subm.status}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 max-w-xs">
                          <p className="line-clamp-2">{subm.submissionText}</p>
                          {safeFile && (
                            <a
                              href={safeFile}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-blue-700 hover:underline inline-block mt-1"
                            >
                              Open Attachment
                            </a>
                          )}
                        </td>
                        <td className="px-4 py-3 w-24">
                          <input
                            type="number"
                            min={0}
                            max={asgn?.maxMarks || 500}
                            value={draft.marks}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [subm.id]: { ...draft, marks: Number(e.target.value) },
                              }))
                            }
                            className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <input
                            type="text"
                            placeholder="Write feedback..."
                            value={draft.feedback}
                            onChange={(e) =>
                              setGradeDrafts((prev) => ({
                                ...prev,
                                [subm.id]: { ...draft, feedback: e.target.value },
                              }))
                            }
                            className="w-full min-w-[160px] px-2.5 py-1 text-xs border border-slate-300 rounded"
                          />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void gradeSubmission(subm.id, {
                                status: 'graded',
                                marks: draft.marks,
                                feedback: draft.feedback,
                              }).then(() => notify('ok', 'Submission graded & student notified.'))
                            }
                            className="px-3 py-1.5 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded cursor-pointer"
                          >
                            Save Grade
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {mySubmissions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                        No student submissions yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* F. PERFORMANCE ANALYTICS */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Subject-Wise Highest, Average & Lowest Exam Scores (%)
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={subjectAnalytics}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="highest" name="Highest %" fill="#16A34A" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="avg" name="Class Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="lowest" name="Lowest %" fill="#D97706" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Attendance % vs Exam Average % Correlation
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      type="number"
                      dataKey="attPct"
                      name="Attendance %"
                      domain={[0, 100]}
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <YAxis
                      type="number"
                      dataKey="avgPct"
                      name="Exam Avg %"
                      domain={[0, 100]}
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <ZAxis range={[60, 120]} />
                    <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                    <Scatter
                      name="Students"
                      data={studentRows.map((r) => ({
                        name: r.student.name,
                        attPct: r.attPct,
                        avgPct: r.avgPct,
                      }))}
                      fill="#2563EB"
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">
                Individual Student Performance Reports
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Roll No.</th>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium text-right">Attendance %</th>
                    <th className="px-4 py-3 font-medium text-right">Tests Taken</th>
                    <th className="px-4 py-3 font-medium text-right">Exam Avg %</th>
                    <th className="px-4 py-3 font-medium text-right">Generate Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentRows.map((r) => (
                    <tr key={r.student.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs">{r.student.rollNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{r.student.name}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{r.attPct}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{r.testsTaken}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-blue-700">
                        {r.avgPct}%
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(r.student)}
                          className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#0F2342] text-white text-xs font-medium rounded cursor-pointer"
                        >
                          <Award className="w-3.5 h-3.5" />
                          Open Report
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create Test + MCQ Builder Modal */}
      {testModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <h3 className="text-base font-semibold text-slate-900">Create MCQ Examination</h3>
              <button
                type="button"
                onClick={() => setTestModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTest} className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Examination Title"
                  value={testForm.title}
                  onChange={(e) => setTestForm({ ...testForm, title: e.target.value })}
                  className="sm:col-span-2 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={testForm.subjectId || mySubjects[0]?.id || ''}
                  onChange={(e) => setTestForm({ ...testForm, subjectId: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {mySubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="date"
                    required
                    value={testForm.date}
                    onChange={(e) => setTestForm({ ...testForm, date: e.target.value })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="time"
                    required
                    value={testForm.startTime}
                    onChange={(e) => setTestForm({ ...testForm, startTime: e.target.value })}
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={5}
                    max={240}
                    required
                    value={testForm.durationMinutes}
                    onChange={(e) => setTestForm({ ...testForm, durationMinutes: Number(e.target.value) })}
                    placeholder="Mins"
                    className="px-2 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testForm.published}
                    onChange={(e) => setTestForm({ ...testForm, published: e.target.checked })}
                  />
                  Publish to students immediately
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testForm.resultsPublished}
                    onChange={(e) => setTestForm({ ...testForm, resultsPublished: e.target.checked })}
                  />
                  Show score & answer key after submit
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={testForm.allowRetake}
                    onChange={(e) => setTestForm({ ...testForm, allowRetake: e.target.checked })}
                  />
                  Allow retakes
                </label>
              </div>

              {/* Questions Builder */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-slate-900">
                    MCQ Questions ({questions.length})
                  </h4>
                  <button
                    type="button"
                    onClick={addQuestionRow}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Question
                  </button>
                </div>

                {questions.map((q, qIdx) => (
                  <div key={q.id} className="p-4 border border-slate-200 rounded-lg space-y-3 bg-[#F8FAFC]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-slate-700">
                        Question {qIdx + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-600">
                          Marks:
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={q.marks}
                            onChange={(e) => {
                              const next = [...questions];
                              next[qIdx] = { ...q, marks: Number(e.target.value) };
                              setQuestions(next);
                            }}
                            className="ml-1.5 w-14 px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          />
                        </label>
                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setQuestions(questions.filter((_, i) => i !== qIdx))}
                            className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <input
                      type="text"
                      required
                      placeholder="Enter question prompt..."
                      value={q.prompt}
                      onChange={(e) => {
                        const next = [...questions];
                        next[qIdx] = { ...q, prompt: e.target.value };
                        setQuestions(next);
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correct_${q.id}`}
                            checked={q.correctIndex === optIdx}
                            onChange={() => {
                              const next = [...questions];
                              next[qIdx] = { ...q, correctIndex: optIdx };
                              setQuestions(next);
                            }}
                            title="Mark as correct option"
                          />
                          <input
                            type="text"
                            required
                            placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                            value={opt}
                            onChange={(e) => {
                              const next = [...questions];
                              const opts = [...q.options];
                              opts[optIdx] = e.target.value;
                              next[qIdx] = { ...q, options: opts };
                              setQuestions(next);
                            }}
                            className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setTestModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2342] hover:bg-[#1E3A5F] rounded-lg cursor-pointer"
                >
                  Save Examination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Test Submissions & Feedback Modal */}
      {viewingTestSubmissions && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {viewingTestSubmissions.title} — Submissions
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Auto-graded objective scores and individual faculty feedback
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingTestSubmissions(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto">
              {(() => {
                const attempts = myAttempts.filter((a) => a.testId === viewingTestSubmissions.id);
                if (attempts.length === 0) {
                  return <p className="text-sm text-slate-500 text-center py-8">No student submissions yet.</p>;
                }
                return (
                  <div className="space-y-3">
                    {attempts.map((att) => {
                      const st = myStudents.find((s) => s.id === att.studentId);
                      const fbVal = feedbackDrafts[att.id] ?? att.feedback ?? '';
                      return (
                        <div
                          key={att.id}
                          className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm font-semibold text-slate-900">
                              {st?.name || att.studentId}{' '}
                              <span className="font-mono text-xs text-slate-500 font-normal">
                                ({st?.rollNumber})
                              </span>
                            </p>
                            <p className="text-xs font-mono tabular-nums text-blue-700 mt-0.5">
                              Score: {att.score}/{att.totalMarks} ({att.percentage}%)
                            </p>
                          </div>
                          <div className="flex items-center gap-2 flex-1 max-w-md">
                            <input
                              type="text"
                              placeholder="Enter feedback for student..."
                              value={fbVal}
                              onChange={(e) =>
                                setFeedbackDrafts((prev) => ({ ...prev, [att.id]: e.target.value }))
                              }
                              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                void gradeTestAttempt(att.id, fbVal).then(() =>
                                  notify('ok', 'Feedback saved.')
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#0F2342] text-white text-xs font-medium rounded-lg cursor-pointer shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Save
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Individual Student Report Modal */}
      <StudentProfileModal
        student={selectedStudent}
        dataset={dataset}
        onClose={() => setSelectedStudent(null)}
      />
    </LayoutShell>
  );
}
