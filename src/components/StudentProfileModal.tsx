import React from 'react';
import { X, Printer, CheckCircle2, AlertTriangle, TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import type { EtutorDataset, Student } from '../types/etutor.ts';

interface Props {
  student: Student | null;
  dataset: EtutorDataset;
  onClose: () => void;
}

export function StudentProfileModal({ student, dataset, onClose }: Props) {
  if (!student) return null;

  const course = dataset.courses.find((c) => c.id === student.courseId);
  const classSection = dataset.classes.find((c) => c.id === student.classId);
  const subjects = dataset.subjects.filter((s) => s.classId === student.classId);

  const attendanceRecords = dataset.attendance.filter((a) => a.studentId === student.id);
  const presentCount = attendanceRecords.filter((a) => a.status === 'Present').length;
  const attendancePct =
    attendanceRecords.length > 0 ? Math.round((presentCount / attendanceRecords.length) * 100) : 0;

  const attempts = dataset.test_attempts.filter((a) => a.studentId === student.id);
  const avgPercentage =
    attempts.length > 0
      ? Math.round(attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length)
      : 0;
  const totalScored = attempts.reduce((sum, a) => sum + a.score, 0);
  const totalPossible = attempts.reduce((sum, a) => sum + a.totalMarks, 0);

  const classAssignments = dataset.assignments.filter((a) => a.classId === student.classId);
  const studentSubmissions = dataset.submissions.filter((s) => s.studentId === student.id);
  const completedAssignments = studentSubmissions.filter(
    (s) => s.status === 'completed' || s.status === 'graded'
  ).length;

  const testTrendData = attempts.map((att, idx) => {
    const test = dataset.tests.find((t) => t.id === att.testId);
    return {
      name: test ? test.title.slice(0, 18) : `Test ${idx + 1}`,
      score: att.percentage,
    };
  });

  const subjectMarksData = subjects.map((sub) => {
    const subAttempts = attempts.filter((a) => a.subjectId === sub.id);
    const avg =
      subAttempts.length > 0
        ? Math.round(subAttempts.reduce((s, a) => s + a.percentage, 0) / subAttempts.length)
        : 0;
    const subAtt = attendanceRecords.filter((a) => a.subjectId === sub.id);
    const subPresent = subAtt.filter((a) => a.status === 'Present').length;
    const attPct = subAtt.length > 0 ? Math.round((subPresent / subAtt.length) * 100) : 0;
    return {
      subject: sub.code,
      fullName: sub.name,
      marks: avg,
      attendance: attPct,
    };
  });

  const remarks = attempts
    .filter((a) => a.feedback)
    .map((a) => ({
      testTitle: dataset.tests.find((t) => t.id === a.testId)?.title || 'Examination',
      feedback: a.feedback!,
    }));

  const needsAttention = attendancePct < 75 || (attempts.length > 0 && avgPercentage < 60);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 shrink-0">
          <div>
            <p className="text-xs font-mono text-slate-500 uppercase tracking-wider">
              Academic Performance Report · {student.rollNumber}
            </p>
            <h2 className="text-xl font-semibold text-slate-900 mt-0.5">{student.name}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Report
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close student report"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Student Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span className="font-medium text-slate-900">{course?.name || 'Course'}</span>
              <span aria-hidden="true">·</span>
              <span>{classSection?.name || `Semester ${student.semester} · Sec ${student.section}`}</span>
              {student.email && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-xs">{student.email}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs font-medium">
              {needsAttention ? (
                <span className="inline-flex items-center gap-1.5 text-amber-700">
                  <AlertTriangle className="w-4 h-4" />
                  Needs Academic Attention
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Satisfactory Academic Standing
                </span>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {attendancePct}%
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {presentCount} / {attendanceRecords.length} sessions
              </p>
            </div>
            <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500">Average Exam Score</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {avgPercentage}%
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {totalScored} / {totalPossible || 0} marks
              </p>
            </div>
            <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500">Tests Completed</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {attempts.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">Evaluated exams</p>
            </div>
            <div className="p-4 bg-[#F8FAFC] border border-slate-200 rounded-lg">
              <p className="text-xs text-slate-500">Assignments</p>
              <p className="text-2xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
                {studentSubmissions.length}/{classAssignments.length}
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {completedAssignments} graded
              </p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 border border-slate-200 rounded-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900">Subject-Wise Marks & Attendance</h3>
                <TrendingUp className="w-4 h-4 text-slate-400" />
              </div>
              {subjectMarksData.length > 0 ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={subjectMarksData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="subject" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Bar dataKey="marks" name="Exam Avg %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="attendance" name="Attendance %" fill="#0F2342" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-12 text-center">No subject analytics available yet.</p>
              )}
            </div>

            <div className="p-4 border border-slate-200 rounded-lg">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Test-Wise Performance Trend</h3>
              {testTrendData.length > 0 ? (
                <div className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={testTrendData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="score"
                        name="Score %"
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 4, fill: '#0F2342' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="text-sm text-slate-500 py-12 text-center">No test attempts recorded yet.</p>
              )}
            </div>
          </div>

          {/* Test Results Table */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 mb-3">Examination History</h3>
            {attempts.length > 0 ? (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Test Name</th>
                      <th className="px-4 py-2.5 font-medium">Subject</th>
                      <th className="px-4 py-2.5 font-medium text-right">Marks</th>
                      <th className="px-4 py-2.5 font-medium text-right">Percentage</th>
                      <th className="px-4 py-2.5 font-medium">Teacher Feedback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attempts.map((att) => {
                      const test = dataset.tests.find((t) => t.id === att.testId);
                      const sub = dataset.subjects.find((s) => s.id === att.subjectId);
                      return (
                        <tr key={att.id} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900">{test?.title || att.testId}</td>
                          <td className="px-4 py-2.5 text-slate-600">{sub?.name || att.subjectId}</td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                            {att.score}/{att.totalMarks}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-blue-700">
                            {att.percentage}%
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">{att.feedback || '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No examinations attempted yet.</p>
            )}
          </div>

          {/* Teacher Remarks */}
          {remarks.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <h3 className="text-sm font-semibold text-slate-900 mb-2">Faculty Remarks</h3>
              <ul className="space-y-2">
                {remarks.map((r, i) => (
                  <li key={i} className="text-sm text-slate-700">
                    <span className="font-medium text-slate-900">{r.testTitle}:</span> {r.feedback}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
