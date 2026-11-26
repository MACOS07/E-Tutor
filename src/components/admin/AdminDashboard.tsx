import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  Download,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  CheckCircle2,
  XCircle,
  Eye,
  Edit3,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { LayoutShell, type NavItem } from '../LayoutShell.tsx';
import { StudentProfileModal } from '../StudentProfileModal.tsx';
import { useAuthData } from '../../context/AuthDataContext.tsx';
import { formatCsvCell } from '../../utils/validation.ts';
import type { Schedule, Student, Teacher } from '../../types/etutor.ts';

const ADMIN_NAV: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'students', label: 'Students', icon: Users },
  { id: 'teachers', label: 'Teachers', icon: UserCheck },
  { id: 'academics', label: 'Courses & Subjects', icon: BookOpen },
  { id: 'schedules', label: 'Schedules', icon: Calendar },
  { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
];

const CHART_COLORS = ['#0F2342', '#2563EB', '#0284C7', '#16A34A', '#D97706'];

interface AdminDashboardProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
}

export function AdminDashboard({ activeTab, onTabChange }: AdminDashboardProps) {
  const {
    authMode,
    dataset,
    addStudent,
    updateStudent,
    deleteStudent,
    addTeacher,
    updateTeacher,
    deleteTeacher,
    addCourse,
    deleteCourse,
    addClassSection,
    deleteClassSection,
    addSubject,
    deleteSubject,
    addSchedule,
    deleteSchedule,
    publishAnnouncement,
    resetDemoDataset,
    seedFirestoreStarterData,
  } = useAuthData();

  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);

  // Student filters & modal
  const [studentSearch, setStudentSearch] = useState('');
  const [studentCourseFilter, setStudentCourseFilter] = useState('all');
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [studentForm, setStudentForm] = useState({
    name: '',
    rollNumber: '',
    email: '',
    courseId: '',
    classId: '',
    semester: 1,
    section: 'A',
    status: 'active' as 'active' | 'inactive',
  });

  // Teacher filters & modal
  const [teacherSearch, setTeacherSearch] = useState('');
  const [teacherModalOpen, setTeacherModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [teacherForm, setTeacherForm] = useState({
    name: '',
    employeeId: '',
    email: '',
    department: 'Computer Science & Engineering',
    qualification: '',
    status: 'active' as 'active' | 'inactive',
  });

  // Academic forms
  const [courseForm, setCourseForm] = useState({ code: '', name: '', department: '', totalSemesters: 6 });
  const [classForm, setClassForm] = useState({
    name: '',
    courseId: '',
    semester: 1,
    section: 'A',
    academicYear: '2026-2027',
  });
  const [subjectForm, setSubjectForm] = useState({
    code: '',
    name: '',
    courseId: '',
    classId: '',
    semester: 1,
    teacherId: '',
    credits: 4,
  });

  // Schedule form & filter
  const [scheduleClassFilter, setScheduleClassFilter] = useState('all');
  const [scheduleForm, setScheduleForm] = useState({
    subjectId: '',
    dayOfWeek: 'Monday' as Schedule['dayOfWeek'],
    startTime: '09:00',
    endTime: '10:00',
    room: '',
    topic: '',
  });

  // Announcement form
  const [annForm, setAnnForm] = useState({
    title: '',
    content: '',
    audience: 'all' as 'all' | 'teachers' | 'students',
  });

  const notify = (type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  // Computed metrics
  const overallAttendancePct = useMemo(() => {
    if (dataset.attendance.length === 0) return 0;
    const present = dataset.attendance.filter((a) => a.status === 'Present').length;
    return Math.round((present / dataset.attendance.length) * 100);
  }, [dataset.attendance]);

  const upcomingTestsCount = useMemo(
    () => dataset.tests.filter((t) => t.published).length,
    [dataset.tests]
  );

  const courseAnalytics = useMemo(() => {
    return dataset.courses.map((course) => {
      const courseStudents = dataset.students.filter((s) => s.courseId === course.id);
      const studentIds = new Set(courseStudents.map((s) => s.id));
      const att = dataset.attendance.filter((a) => studentIds.has(a.studentId));
      const attPct =
        att.length > 0 ? Math.round((att.filter((a) => a.status === 'Present').length / att.length) * 100) : 0;
      const attempts = dataset.test_attempts.filter((a) => studentIds.has(a.studentId));
      const avgScore =
        attempts.length > 0
          ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
          : 0;
      return {
        code: course.code,
        name: course.name,
        students: courseStudents.length,
        attendance: attPct,
        avgScore,
      };
    });
  }, [dataset]);

  const studentPerformanceRows = useMemo(() => {
    return dataset.students.map((st) => {
      const att = dataset.attendance.filter((a) => a.studentId === st.id);
      const attPct =
        att.length > 0 ? Math.round((att.filter((a) => a.status === 'Present').length / att.length) * 100) : 0;
      const attempts = dataset.test_attempts.filter((a) => a.studentId === st.id);
      const avgScore =
        attempts.length > 0
          ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / attempts.length)
          : 0;
      const course = dataset.courses.find((c) => c.id === st.courseId);
      return {
        student: st,
        courseCode: course?.code || '—',
        attPct,
        avgScore,
        testsTaken: attempts.length,
      };
    });
  }, [dataset]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    return dataset.students.filter((s) => {
      const matchesCourse = studentCourseFilter === 'all' || s.courseId === studentCourseFilter;
      const matchesQ =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.rollNumber.toLowerCase().includes(q) ||
        (s.email && s.email.toLowerCase().includes(q));
      return matchesCourse && matchesQ;
    });
  }, [dataset.students, studentSearch, studentCourseFilter]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return dataset.teachers.filter(
      (t) =>
        !q ||
        t.name.toLowerCase().includes(q) ||
        t.employeeId.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q)
    );
  }, [dataset.teachers, teacherSearch]);

  const filteredSchedules = useMemo(() => {
    return dataset.schedules.filter(
      (sc) => scheduleClassFilter === 'all' || sc.classId === scheduleClassFilter
    );
  }, [dataset.schedules, scheduleClassFilter]);

  const openAddStudent = () => {
    const defaultCourse = dataset.courses[0]?.id || '';
    const defaultClass = dataset.classes.find((c) => c.courseId === defaultCourse)?.id || dataset.classes[0]?.id || '';
    setEditingStudent(null);
    setStudentForm({
      name: '',
      rollNumber: '',
      email: '',
      courseId: defaultCourse,
      classId: defaultClass,
      semester: 1,
      section: 'A',
      status: 'active',
    });
    setStudentModalOpen(true);
  };

  const openEditStudent = (st: Student) => {
    setEditingStudent(st);
    setStudentForm({
      name: st.name,
      rollNumber: st.rollNumber,
      email: st.email || '',
      courseId: st.courseId,
      classId: st.classId,
      semester: st.semester,
      section: st.section,
      status: st.status,
    });
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingStudent) {
        await updateStudent(editingStudent.id, studentForm);
        notify('ok', 'Student record updated.');
      } else {
        await addStudent(studentForm);
        notify('ok', 'New student enrolled.');
      }
      setStudentModalOpen(false);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save student.');
    }
  };

  const openAddTeacher = () => {
    setEditingTeacher(null);
    setTeacherForm({
      name: '',
      employeeId: '',
      email: '',
      department: 'Computer Science & Engineering',
      qualification: '',
      status: 'active',
    });
    setTeacherModalOpen(true);
  };

  const openEditTeacher = (t: Teacher) => {
    setEditingTeacher(t);
    setTeacherForm({
      name: t.name,
      employeeId: t.employeeId,
      email: t.email || '',
      department: t.department,
      qualification: t.qualification || '',
      status: t.status,
    });
    setTeacherModalOpen(true);
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingTeacher) {
        await updateTeacher(editingTeacher.id, teacherForm);
        notify('ok', 'Teacher profile updated.');
      } else {
        await addTeacher(teacherForm);
        notify('ok', 'Faculty member added.');
      }
      setTeacherModalOpen(false);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to save teacher.');
    }
  };

  const handleExportCsv = () => {
    const header = ['Roll Number', 'Student Name', 'Course', 'Semester', 'Attendance %', 'Tests Taken', 'Avg Score %', 'Status'];
    const lines = [
      header.map(formatCsvCell).join(','),
      ...studentPerformanceRows.map((r) =>
        [
          r.student.rollNumber,
          r.student.name,
          r.courseCode,
          r.student.semester,
          r.attPct,
          r.testsTaken,
          r.avgScore,
          r.student.status,
        ]
          .map(formatCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'etutor-academic-report.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const currentNavLabel = ADMIN_NAV.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <LayoutShell
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={onTabChange}
      pageTitle={currentNavLabel}
    >
      {toast && (
        <div
          className={`mb-5 px-4 py-3 rounded-lg border text-sm flex items-center justify-between ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span>{toast.text}</span>
        </div>
      )}

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900">
                Institution Academic Overview
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Live enrollment, faculty activity, examination status, and attendance telemetry.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {authMode === 'firebase' && dataset.courses.length === 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void seedFirestoreStarterData()
                      .then(() => notify('ok', 'Starter college dataset seeded to Cloud Firestore.'))
                      .catch((e) => notify('err', e instanceof Error ? e.message : 'Seed failed'))
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  Seed Starter Data to Firestore
                </button>
              )}
              {authMode === 'demo' && (
                <button
                  type="button"
                  onClick={() =>
                    void resetDemoDataset()
                      .then(() => notify('ok', 'Demo sandbox reset to initial college data.'))
                      .catch((e) => notify('err', e instanceof Error ? e.message : 'Reset failed'))
                  }
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reset Demo Data
                </button>
              )}
            </div>
          </div>

          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              { label: 'Total Students', value: dataset.students.length, sub: 'Enrolled learners' },
              { label: 'Total Teachers', value: dataset.teachers.length, sub: 'Active faculty' },
              { label: 'Total Courses', value: dataset.courses.length, sub: 'Degree programs' },
              { label: 'Active Classes', value: dataset.classes.length, sub: `${dataset.subjects.length} subjects` },
              { label: 'Published Tests', value: upcomingTestsCount, sub: `${dataset.test_attempts.length} attempts` },
              { label: 'Overall Attendance', value: `${overallAttendancePct}%`, sub: `${dataset.attendance.length} logs` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500 font-medium">{kpi.label}</p>
                <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                  {kpi.value}
                </p>
                <p className="text-xs text-slate-400 mt-1">{kpi.sub}</p>
              </div>
            ))}
          </div>

          {/* Analytics Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">
                Course-Wise Exam Score & Attendance Comparison
              </h3>
              {courseAnalytics.length > 0 ? (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={courseAnalytics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="code" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="avgScore" name="Exam Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="attendance" name="Attendance %" fill="#0F2342" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-16 text-center">No course metrics available.</p>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Enrollment by Course</h3>
              {courseAnalytics.length > 0 ? (
                <>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={courseAnalytics}
                          dataKey="students"
                          nameKey="code"
                          cx="50%"
                          cy="50%"
                          innerRadius={45}
                          outerRadius={75}
                          paddingAngle={3}
                        >
                          {courseAnalytics.map((_, idx) => (
                            <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-1.5 mt-2">
                    {courseAnalytics.map((c, idx) => (
                      <div key={c.code} className="flex items-center justify-between text-xs">
                        <span className="flex items-center gap-2 text-slate-700">
                          <span
                            className="w-2.5 h-2.5 rounded-sm inline-block"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          {c.name}
                        </span>
                        <span className="font-mono tabular-nums font-medium text-slate-900">{c.students}</span>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-500 py-16 text-center">No enrollment data.</p>
              )}
            </div>
          </div>

          {/* Recent Activity & Announcements */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Recent Announcements</h3>
                <button
                  type="button"
                  onClick={() => onTabChange('announcements')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  Manage Notices
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {dataset.announcements.slice(0, 4).map((ann) => (
                  <div key={ann.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-medium text-slate-900">{ann.title}</p>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{ann.content}</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {ann.authorName} · Audience: {ann.audience}
                    </p>
                  </div>
                ))}
                {dataset.announcements.length === 0 && (
                  <p className="text-sm text-slate-500">No announcements published yet.</p>
                )}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">Upcoming & Published Examinations</h3>
                <button
                  type="button"
                  onClick={() => onTabChange('reports')}
                  className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                >
                  View Results
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {dataset.tests.slice(0, 4).map((t) => {
                  const sub = dataset.subjects.find((s) => s.id === t.subjectId);
                  return (
                    <div key={t.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">{t.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {sub?.code} · {t.date} at {t.startTime} · {t.durationMinutes} mins
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-slate-700 shrink-0">
                        {t.totalMarks} marks
                      </span>
                    </div>
                  );
                })}
                {dataset.tests.length === 0 && (
                  <p className="text-sm text-slate-500">No examinations scheduled yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STUDENTS MANAGEMENT */}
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
                  placeholder="Search by student name or roll number..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <select
                value={studentCourseFilter}
                onChange={(e) => setStudentCourseFilter(e.target.value)}
                className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">All Courses</option>
                {dataset.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={openAddStudent}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              Add Student
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Roll No.</th>
                    <th className="px-4 py-3 font-medium">Student Name</th>
                    <th className="px-4 py-3 font-medium">Course & Class</th>
                    <th className="px-4 py-3 font-medium text-right">Attendance</th>
                    <th className="px-4 py-3 font-medium text-right">Exam Avg</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredStudents.map((st) => {
                    const rowMetric = studentPerformanceRows.find((r) => r.student.id === st.id);
                    const cls = dataset.classes.find((c) => c.id === st.classId);
                    return (
                      <tr key={st.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{st.rollNumber}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{st.name}</p>
                          <p className="text-xs text-slate-500">{st.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 text-xs">
                          {cls?.name || `Sem ${st.semester} · Sec ${st.section}`}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                          {rowMetric?.attPct ?? 0}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
                          {rowMetric?.avgScore ?? 0}%
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              st.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {st.status === 'active' ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <XCircle className="w-3.5 h-3.5" />
                            )}
                            {st.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedStudent(st)}
                              title="View Academic Report"
                              className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditStudent(st)}
                              title="Edit Student"
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteStudent(st.id)
                                  .then(() => notify('ok', 'Student removed.'))
                                  .catch((e) => notify('err', e instanceof Error ? e.message : 'Delete failed'))
                              }
                              title="Delete Student"
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredStudents.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                        No students match the current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TEACHERS MANAGEMENT */}
      {activeTab === 'teachers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="Search faculty by name, ID, or department..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={openAddTeacher}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Teacher
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Employee ID</th>
                    <th className="px-4 py-3 font-medium">Faculty Member</th>
                    <th className="px-4 py-3 font-medium">Department</th>
                    <th className="px-4 py-3 font-medium">Assigned Subjects</th>
                    <th className="px-4 py-3 font-medium text-right">Tests Created</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeachers.map((t) => {
                    const assignedSubs = dataset.subjects.filter((s) => s.teacherId === t.id);
                    const testsCreated = dataset.tests.filter((tst) => tst.teacherId === t.id).length;
                    return (
                      <tr key={t.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{t.employeeId}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{t.name}</p>
                          <p className="text-xs text-slate-500">{t.qualification || t.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-600 text-xs">{t.department}</td>
                        <td className="px-4 py-3 text-xs text-slate-700">
                          {assignedSubs.length > 0
                            ? assignedSubs.map((s) => `${s.code} (${s.name})`).join(' · ')
                            : 'Unassigned'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-900">
                          {testsCreated}
                        </td>
                        <td className="px-4 py-3 text-xs font-medium">
                          <span className={t.status === 'active' ? 'text-emerald-700' : 'text-slate-500'}>
                            {t.status === 'active' ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditTeacher(t)}
                              title="Edit Teacher"
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void deleteTeacher(t.id)
                                  .then(() => notify('ok', 'Teacher removed.'))
                                  .catch((e) => notify('err', e instanceof Error ? e.message : 'Delete failed'))
                              }
                              title="Remove Teacher"
                              className="p-1.5 text-slate-500 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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
        </div>
      )}

      {/* ACADEMICS: COURSES, CLASSES & SUBJECTS */}
      {activeTab === 'academics' && (
        <div className="space-y-8">
          {/* Courses */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Create Course</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void addCourse(courseForm)
                    .then(() => {
                      setCourseForm({ code: '', name: '', department: '', totalSemesters: 6 });
                      notify('ok', 'Course created.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Course Code (e.g. BTECH-AI)"
                  value={courseForm.code}
                  onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Course Name"
                  value={courseForm.name}
                  onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Department"
                  value={courseForm.department}
                  onChange={(e) => setCourseForm({ ...courseForm, department: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="number"
                  min={1}
                  max={12}
                  required
                  value={courseForm.totalSemesters}
                  onChange={(e) => setCourseForm({ ...courseForm, totalSemesters: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Add Course
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Active Courses</h3>
              <div className="divide-y divide-slate-100">
                {dataset.courses.map((c) => (
                  <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        <span className="font-mono text-xs text-blue-700 mr-2">{c.code}</span>
                        {c.name}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.department} · {c.totalSemesters} Semesters
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteCourse(c.id).then(() => notify('ok', 'Course removed.'))}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Classes & Sections */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Create Class & Section</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void addClassSection({
                    ...classForm,
                    courseId: classForm.courseId || dataset.courses[0]?.id || '',
                  })
                    .then(() => {
                      setClassForm({ name: '', courseId: '', semester: 1, section: 'A', academicYear: '2026-2027' });
                      notify('ok', 'Class section created.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Class Name (e.g. B.Sc. CS · Sem 4 · Sec A)"
                  value={classForm.name}
                  onChange={(e) => setClassForm({ ...classForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  required
                  value={classForm.courseId || dataset.courses[0]?.id || ''}
                  onChange={(e) => setClassForm({ ...classForm, courseId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {dataset.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={12}
                    placeholder="Semester"
                    value={classForm.semester}
                    onChange={(e) => setClassForm({ ...classForm, semester: Number(e.target.value) })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Section (A)"
                    value={classForm.section}
                    onChange={(e) => setClassForm({ ...classForm, section: e.target.value })}
                    className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <input
                  type="text"
                  required
                  placeholder="Academic Year (2026-2027)"
                  value={classForm.academicYear}
                  onChange={(e) => setClassForm({ ...classForm, academicYear: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Add Class Section
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Active Classes & Semesters</h3>
              <div className="divide-y divide-slate-100">
                {dataset.classes.map((cl) => (
                  <div key={cl.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{cl.name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Semester {cl.semester} · Section {cl.section} · {cl.academicYear}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void deleteClassSection(cl.id).then(() => notify('ok', 'Class deleted.'))}
                      className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Subjects */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Create & Assign Subject</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void addSubject({
                    ...subjectForm,
                    courseId: subjectForm.courseId || dataset.courses[0]?.id || '',
                    classId: subjectForm.classId || dataset.classes[0]?.id || '',
                    teacherId: subjectForm.teacherId || dataset.teachers[0]?.id || '',
                  })
                    .then(() => {
                      setSubjectForm({
                        code: '',
                        name: '',
                        courseId: '',
                        classId: '',
                        semester: 1,
                        teacherId: '',
                        credits: 4,
                      });
                      notify('ok', 'Subject created & teacher assigned.');
                    })
                    .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
                }}
                className="space-y-3"
              >
                <input
                  type="text"
                  required
                  placeholder="Subject Code (e.g. CS401)"
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  placeholder="Subject Name"
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={subjectForm.courseId || dataset.courses[0]?.id || ''}
                  onChange={(e) => setSubjectForm({ ...subjectForm, courseId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {dataset.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={subjectForm.classId || dataset.classes[0]?.id || ''}
                  onChange={(e) => setSubjectForm({ ...subjectForm, classId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {dataset.classes.map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.name}
                    </option>
                  ))}
                </select>
                <select
                  value={subjectForm.teacherId || dataset.teachers[0]?.id || ''}
                  onChange={(e) => setSubjectForm({ ...subjectForm, teacherId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {dataset.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.employeeId})
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="w-full py-2 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
                >
                  Assign Subject
                </button>
              </form>
            </div>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-4">Subjects & Faculty Allocation</h3>
              <div className="divide-y divide-slate-100">
                {dataset.subjects.map((sub) => {
                  const teacher = dataset.teachers.find((t) => t.id === sub.teacherId);
                  const cls = dataset.classes.find((c) => c.id === sub.classId);
                  return (
                    <div key={sub.id} className="py-3 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-medium text-slate-900">
                          <span className="font-mono text-xs text-blue-700 mr-2">{sub.code}</span>
                          {sub.name}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {cls?.name || sub.classId} · Faculty: {teacher?.name || 'Unassigned'} · {sub.credits} Credits
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteSubject(sub.id).then(() => notify('ok', 'Subject deleted.'))}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SCHEDULES */}
      {activeTab === 'schedules' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Add Lecture Schedule</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void addSchedule({
                  ...scheduleForm,
                  subjectId: scheduleForm.subjectId || dataset.subjects[0]?.id || '',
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
                    notify('ok', 'Schedule added.');
                  })
                  .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
              }}
              className="space-y-3"
            >
              <select
                value={scheduleForm.subjectId || dataset.subjects[0]?.id || ''}
                onChange={(e) => setScheduleForm({ ...scheduleForm, subjectId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {dataset.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
              <select
                value={scheduleForm.dayOfWeek}
                onChange={(e) => setScheduleForm({ ...scheduleForm, dayOfWeek: e.target.value as Schedule['dayOfWeek'] })}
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
                  required
                  value={scheduleForm.startTime}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, startTime: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="time"
                  required
                  value={scheduleForm.endTime}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, endTime: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Classroom / Lab (e.g. LH-201)"
                value={scheduleForm.room}
                onChange={(e) => setScheduleForm({ ...scheduleForm, room: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Lecture Topic (optional)"
                value={scheduleForm.topic}
                onChange={(e) => setScheduleForm({ ...scheduleForm, topic: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Publish Lecture Slot
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-semibold text-slate-900">Master Class Timetable</h3>
              <select
                value={scheduleClassFilter}
                onChange={(e) => setScheduleClassFilter(e.target.value)}
                className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="all">All Classes</option>
                {dataset.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Day & Time</th>
                    <th className="px-3 py-2.5 font-medium">Subject</th>
                    <th className="px-3 py-2.5 font-medium">Faculty</th>
                    <th className="px-3 py-2.5 font-medium">Room</th>
                    <th className="px-3 py-2.5 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSchedules.map((sc) => {
                    const sub = dataset.subjects.find((s) => s.id === sc.subjectId);
                    const tr = dataset.teachers.find((t) => t.id === sc.teacherId);
                    return (
                      <tr key={sc.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-900">{sc.dayOfWeek}</p>
                          <p className="text-xs font-mono tabular-nums text-slate-500">
                            {sc.startTime} – {sc.endTime}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-slate-900">{sub?.name || sc.subjectId}</p>
                          <p className="text-xs text-slate-500">{sc.topic || sub?.code}</p>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-700">{tr?.name || '—'}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-slate-700">{sc.room}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void deleteSchedule(sc.id).then(() => notify('ok', 'Schedule deleted.'))}
                            className="p-1.5 text-slate-400 hover:text-red-700 rounded cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* REPORTS & ANALYTICS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Institutional Performance & Attendance Reports
              </h2>
              <p className="text-sm text-slate-500">
                Compare course performance, inspect student exam averages, and export CSV records.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0F2342] hover:bg-[#1E3A5F] text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export CSV Report
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Course Comparison Analytics</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={courseAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="avgScore" name="Exam Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="attendance" name="Attendance %" fill="#0F2342" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-slate-900">Student Performance Ledger</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600 uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Roll No.</th>
                    <th className="px-4 py-3 font-medium">Student</th>
                    <th className="px-4 py-3 font-medium">Course</th>
                    <th className="px-4 py-3 font-medium text-right">Attendance %</th>
                    <th className="px-4 py-3 font-medium text-right">Tests Taken</th>
                    <th className="px-4 py-3 font-medium text-right">Exam Avg %</th>
                    <th className="px-4 py-3 font-medium text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {studentPerformanceRows.map((row) => (
                    <tr key={row.student.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono text-xs text-slate-700">{row.student.rollNumber}</td>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.student.name}</td>
                      <td className="px-4 py-3 text-slate-600">{row.courseCode}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.attPct}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{row.testsTaken}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-medium text-blue-700">
                        {row.avgScore}%
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(row.student)}
                          className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer"
                        >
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

      {/* ANNOUNCEMENTS */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 h-fit">
            <h3 className="text-sm font-semibold text-slate-900 mb-4">Publish Announcement</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void publishAnnouncement(annForm)
                  .then(() => {
                    setAnnForm({ title: '', content: '', audience: 'all' });
                    notify('ok', 'Announcement & notifications sent.');
                  })
                  .catch((err) => notify('err', err instanceof Error ? err.message : 'Failed'));
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                placeholder="Announcement Title"
                value={annForm.title}
                onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={annForm.audience}
                onChange={(e) =>
                  setAnnForm({ ...annForm, audience: e.target.value as 'all' | 'teachers' | 'students' })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="all">All Students & Faculty</option>
                <option value="students">Students Only</option>
                <option value="teachers">Faculty Only</option>
              </select>
              <textarea
                required
                rows={4}
                placeholder="Write the official notice..."
                value={annForm.content}
                onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="w-full py-2 px-4 bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Publish Notice
              </button>
            </form>
          </div>

          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Published Notices</h3>
            <div className="divide-y divide-slate-100">
              {dataset.announcements.map((a) => (
                <div key={a.id} className="py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">{a.title}</h4>
                    <span className="text-xs text-slate-500 capitalize">Audience: {a.audience}</span>
                  </div>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{a.content}</p>
                  <p className="text-xs text-slate-400 mt-2">
                    Posted by {a.authorName} · {new Date(a.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Student Modal */}
      {studentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {editingStudent ? 'Edit Student Record' : 'Enroll New Student'}
            </h3>
            <form onSubmit={handleSaveStudent} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={studentForm.name}
                onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Roll Number"
                  value={studentForm.rollNumber}
                  onChange={(e) => setStudentForm({ ...studentForm, rollNumber: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={studentForm.email}
                  onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <select
                required
                value={studentForm.courseId}
                onChange={(e) => setStudentForm({ ...studentForm, courseId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {dataset.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={studentForm.classId}
                onChange={(e) => setStudentForm({ ...studentForm, classId: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                {dataset.classes.map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={studentForm.semester}
                  onChange={(e) => setStudentForm({ ...studentForm, semester: Number(e.target.value) })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  required
                  value={studentForm.section}
                  onChange={(e) => setStudentForm({ ...studentForm, section: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <select
                  value={studentForm.status}
                  onChange={(e) =>
                    setStudentForm({ ...studentForm, status: e.target.value as 'active' | 'inactive' })
                  }
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2342] rounded-lg cursor-pointer"
                >
                  {editingStudent ? 'Save Changes' : 'Enroll Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher Modal */}
      {teacherModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {editingTeacher ? 'Edit Faculty Profile' : 'Add Faculty Member'}
            </h3>
            <form onSubmit={handleSaveTeacher} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={teacherForm.name}
                onChange={(e) => setTeacherForm({ ...teacherForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Employee ID (FAC-104)"
                  value={teacherForm.employeeId}
                  onChange={(e) => setTeacherForm({ ...teacherForm, employeeId: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  placeholder="Email Address"
                  value={teacherForm.email}
                  onChange={(e) => setTeacherForm({ ...teacherForm, email: e.target.value })}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                required
                placeholder="Department"
                value={teacherForm.department}
                onChange={(e) => setTeacherForm({ ...teacherForm, department: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Qualification (e.g. Ph.D. Computer Science)"
                value={teacherForm.qualification}
                onChange={(e) => setTeacherForm({ ...teacherForm, qualification: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <select
                value={teacherForm.status}
                onChange={(e) =>
                  setTeacherForm({ ...teacherForm, status: e.target.value as 'active' | 'inactive' })
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setTeacherModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-[#0F2342] rounded-lg cursor-pointer"
                >
                  {editingTeacher ? 'Save Changes' : 'Add Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Performance Report Modal */}
      <StudentProfileModal
        student={selectedStudent}
        dataset={dataset}
        onClose={() => setSelectedStudent(null)}
      />
    </LayoutShell>
  );
}
