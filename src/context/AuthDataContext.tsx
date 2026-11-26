import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase.ts';
import { createInitialDemoDataset } from '../data/demoSeed.ts';
import { generateSafeId, sanitizeSafeUrl } from '../utils/validation.ts';
import type {
  Announcement,
  Assignment,
  AttendanceRecord,
  ClassSection,
  Course,
  EtutorDataset,
  NotificationItem,
  Schedule,
  Student,
  StudyMaterial,
  Subject,
  Submission,
  Teacher,
  Test,
  TestAttempt,
  UserAccount,
  UserRole,
} from '../types/etutor.ts';

export type AuthMode = 'demo' | 'firebase';

const EMPTY_DATASET: EtutorDataset = {
  users: [],
  courses: [],
  classes: [],
  subjects: [],
  teachers: [],
  students: [],
  schedules: [],
  attendance: [],
  tests: [],
  test_attempts: [],
  assignments: [],
  submissions: [],
  study_materials: [],
  announcements: [],
  notifications: [],
};

function toIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function normalizeDoc<T>(id: string, data: Record<string, unknown>): T {
  const out: Record<string, unknown> = { ...data, id };
  if ('createdAt' in out) out.createdAt = toIso(out.createdAt);
  if ('updatedAt' in out) out.updatedAt = toIso(out.updatedAt);
  if ('submittedAt' in out) out.submittedAt = toIso(out.submittedAt);
  return out as T;
}

interface AuthDataContextValue {
  user: UserAccount | null;
  authMode: AuthMode | null;
  loading: boolean;
  dataset: EtutorDataset;
  errorMsg: string | null;
  clearError: () => void;
  loginDemo: (identifier: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshDemoDataset: () => Promise<void>;
  resetDemoDataset: () => Promise<void>;
  seedFirestoreStarterData: () => Promise<void>;
  // CRUD actions
  addStudent: (payload: {
    name: string;
    rollNumber: string;
    email: string;
    courseId: string;
    classId: string;
    semester: number;
    section: string;
    status: 'active' | 'inactive';
    password?: string;
  }) => Promise<void>;
  updateStudent: (id: string, payload: Partial<Student>) => Promise<void>;
  deleteStudent: (id: string) => Promise<void>;
  addTeacher: (payload: {
    name: string;
    employeeId: string;
    email: string;
    department: string;
    qualification: string;
    status: 'active' | 'inactive';
    password?: string;
  }) => Promise<void>;
  updateTeacher: (id: string, payload: Partial<Teacher>) => Promise<void>;
  deleteTeacher: (id: string) => Promise<void>;
  addCourse: (payload: {
    code: string;
    name: string;
    department: string;
    totalSemesters: number;
  }) => Promise<void>;
  deleteCourse: (id: string) => Promise<void>;
  addClassSection: (payload: {
    name: string;
    courseId: string;
    semester: number;
    section: string;
    academicYear: string;
  }) => Promise<void>;
  deleteClassSection: (id: string) => Promise<void>;
  addSubject: (payload: {
    code: string;
    name: string;
    courseId: string;
    classId: string;
    semester: number;
    teacherId: string;
    credits: number;
  }) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  addSchedule: (payload: {
    subjectId: string;
    dayOfWeek: Schedule['dayOfWeek'];
    startTime: string;
    endTime: string;
    room: string;
    topic?: string;
  }) => Promise<void>;
  deleteSchedule: (id: string) => Promise<void>;
  saveAttendanceBulk: (payload: {
    date: string;
    subjectId: string;
    entries: Array<{ studentId: string; status: 'Present' | 'Absent' }>;
  }) => Promise<void>;
  createTest: (payload: Omit<Test, 'id' | 'institutionId' | 'classId' | 'teacherId' | 'teacherUid' | 'totalMarks' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateTest: (id: string, payload: Partial<Test>) => Promise<void>;
  deleteTest: (id: string) => Promise<void>;
  submitTestAttempt: (testId: string, answers: Record<string, number>) => Promise<TestAttempt>;
  gradeTestAttempt: (attemptId: string, feedback: string) => Promise<void>;
  addStudyMaterial: (payload: {
    title: string;
    description?: string;
    subjectId: string;
    type: StudyMaterial['type'];
    url: string;
  }) => Promise<void>;
  deleteStudyMaterial: (id: string) => Promise<void>;
  createAssignment: (payload: {
    title: string;
    description: string;
    subjectId: string;
    deadline: string;
    maxMarks: number;
    attachmentUrl?: string;
  }) => Promise<void>;
  deleteAssignment: (id: string) => Promise<void>;
  submitAssignment: (payload: {
    assignmentId: string;
    submissionText: string;
    fileUrl?: string;
  }) => Promise<void>;
  gradeSubmission: (id: string, payload: { status: Submission['status']; marks: number; feedback: string }) => Promise<void>;
  publishAnnouncement: (payload: {
    title: string;
    content: string;
    audience: Announcement['audience'];
  }) => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  promoteUserRoleInFirestore?: (uid: string, role: UserRole) => Promise<void>;
}

const AuthDataContext = createContext<AuthDataContextValue | null>(null);

export function AuthDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [bearerToken, setBearerToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [dataset, setDataset] = useState<EtutorDataset>(EMPTY_DATASET);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const clearError = useCallback(() => setErrorMsg(null), []);

  const apiFetch = useCallback(
    async <T,>(url: string, options: RequestInit = {}, overrideToken?: string): Promise<T> => {
      const token = overrideToken || bearerToken;
      const res = await fetch(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(options.headers || {}),
        },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data;
    },
    [bearerToken]
  );

  const fetchDemoDatasetWithToken = useCallback(
    async (token: string) => {
      const data = await apiFetch<EtutorDataset>('/api/demo/dataset', { method: 'GET' }, token);
      setDataset(data);
    },
    [apiFetch]
  );

  const refreshDemoDataset = useCallback(async () => {
    if (authMode === 'demo' && bearerToken) {
      await fetchDemoDatasetWithToken(bearerToken);
    }
  }, [authMode, bearerToken, fetchDemoDatasetWithToken]);

  // Listen to Firebase Auth state (only activates Firebase mode if user signed in via Google)
  useEffect(() => {
    let resolvedInitial = false;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && fbUser.emailVerified) {
        try {
          const userRef = doc(db, 'users', fbUser.uid);
          const snap = await getDoc(userRef);
          const isBootAdmin = fbUser.email === BOOTSTRAP_ADMIN_EMAIL;
          let profile: UserAccount;

          if (!snap.exists()) {
            const role: UserRole = isBootAdmin ? 'admin' : 'student';
            await setDoc(userRef, {
              uid: fbUser.uid,
              email: fbUser.email || '',
              displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
              role,
              status: 'active',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            if (role === 'student') {
              const studentId = `student_${fbUser.uid.slice(0, 12)}`;
              await setDoc(doc(db, 'students', studentId), {
                id: studentId,
                institutionId: 'etutor',
                uid: fbUser.uid,
                rollNumber: `ET-${fbUser.uid.slice(0, 5).toUpperCase()}`,
                name: fbUser.displayName || 'New Student',
                courseId: 'course_bsc_cs',
                classId: 'class_cs_sem3_a',
                semester: 1,
                section: 'A',
                teacherUids: [],
                status: 'active',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            }
            const now = new Date().toISOString();
            profile = {
              uid: fbUser.uid,
              email: fbUser.email || '',
              displayName: fbUser.displayName || 'User',
              role,
              status: 'active',
              isDemo: false,
              createdAt: now,
              updatedAt: now,
            };
          } else {
            const raw = snap.data();
            profile = {
              uid: fbUser.uid,
              email: String(raw.email || fbUser.email || ''),
              displayName: String(raw.displayName || fbUser.displayName || 'User'),
              role: (isBootAdmin ? 'admin' : raw.role || 'student') as UserRole,
              status: (raw.status || 'active') as 'active' | 'inactive',
              isDemo: false,
              createdAt: toIso(raw.createdAt),
              updatedAt: toIso(raw.updatedAt),
            };
          }
          setUser(profile);
          setAuthMode('firebase');
          setBearerToken(null);
        } catch (err) {
          console.error('Firebase auth profile sync failed:', err);
          setErrorMsg(err instanceof Error ? err.message : 'Failed to initialize Firebase profile.');
        }
      } else if (!bearerToken) {
        setUser(null);
        setAuthMode(null);
        setDataset(EMPTY_DATASET);
      }
      if (!resolvedInitial) {
        resolvedInitial = true;
        setLoading(false);
      }
    });
    return () => unsub();
  }, [bearerToken]);

  // Attach real-time Firestore listeners ONLY when authenticated in Firebase mode
  useEffect(() => {
    if (authMode !== 'firebase' || !user) return;

    const unsubscribers: Array<() => void> = [];
    const bindList = <T,>(
      colName: keyof EtutorDataset,
      q: ReturnType<typeof query>
    ) => {
      const unsub = onSnapshot(
        q,
        (snap) => {
          const items = snap.docs.map((d) => normalizeDoc<T>(d.id, d.data() as Record<string, unknown>));
          setDataset((prev) => ({ ...prev, [colName]: items }));
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, colName);
        }
      );
      unsubscribers.push(unsub);
    };

    bindList<Course>('courses', query(collection(db, 'courses'), where('institutionId', '==', 'etutor')));
    bindList<ClassSection>('classes', query(collection(db, 'classes'), where('institutionId', '==', 'etutor')));
    bindList<Subject>('subjects', query(collection(db, 'subjects'), where('institutionId', '==', 'etutor')));
    bindList<Teacher>('teachers', query(collection(db, 'teachers'), where('institutionId', '==', 'etutor')));
    bindList<Schedule>('schedules', query(collection(db, 'schedules'), where('institutionId', '==', 'etutor')));
    bindList<Assignment>('assignments', query(collection(db, 'assignments'), where('institutionId', '==', 'etutor')));
    bindList<StudyMaterial>('study_materials', query(collection(db, 'study_materials'), where('institutionId', '==', 'etutor')));
    bindList<Announcement>('announcements', query(collection(db, 'announcements'), where('institutionId', '==', 'etutor')));

    if (user.role === 'admin') {
      bindList<UserAccount>('users', query(collection(db, 'users')));
      bindList<Student>('students', query(collection(db, 'students')));
      bindList<AttendanceRecord>('attendance', query(collection(db, 'attendance')));
      bindList<Test>('tests', query(collection(db, 'tests')));
      bindList<TestAttempt>('test_attempts', query(collection(db, 'test_attempts')));
      bindList<Submission>('submissions', query(collection(db, 'submissions')));
      bindList<NotificationItem>('notifications', query(collection(db, 'notifications')));
    } else if (user.role === 'teacher') {
      bindList<Student>('students', query(collection(db, 'students'), where('teacherUids', 'array-contains', user.uid)));
      bindList<AttendanceRecord>('attendance', query(collection(db, 'attendance'), where('teacherUid', '==', user.uid)));
      bindList<Test>('tests', query(collection(db, 'tests'), where('teacherUid', '==', user.uid)));
      bindList<TestAttempt>('test_attempts', query(collection(db, 'test_attempts'), where('teacherUid', '==', user.uid)));
      bindList<Submission>('submissions', query(collection(db, 'submissions'), where('teacherUid', '==', user.uid)));
      bindList<NotificationItem>('notifications', query(collection(db, 'notifications'), where('audience', '==', 'all')));
    } else {
      bindList<Student>('students', query(collection(db, 'students'), where('uid', '==', user.uid)));
      bindList<AttendanceRecord>('attendance', query(collection(db, 'attendance'), where('studentUid', '==', user.uid)));
      bindList<Test>('tests', query(collection(db, 'tests'), where('published', '==', true)));
      bindList<TestAttempt>('test_attempts', query(collection(db, 'test_attempts'), where('studentUid', '==', user.uid)));
      bindList<Submission>('submissions', query(collection(db, 'submissions'), where('studentUid', '==', user.uid)));
      bindList<NotificationItem>('notifications', query(collection(db, 'notifications'), where('recipientUid', '==', user.uid)));
    }

    return () => {
      unsubscribers.forEach((u) => u());
    };
  }, [authMode, user]);

  const loginDemo = useCallback(
    async (identifier: string, password: string) => {
      setErrorMsg(null);
      const data = await apiFetch<{ token: string; user: UserAccount }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      if (auth.currentUser) {
        await firebaseSignOut(auth).catch(() => undefined);
      }
      setBearerToken(data.token);
      setUser(data.user);
      setAuthMode('demo');
      await fetchDemoDatasetWithToken(data.token);
    },
    [apiFetch, fetchDemoDatasetWithToken]
  );

  const loginWithGoogle = useCallback(async () => {
    setErrorMsg(null);
    await signInWithPopup(auth, googleProvider);
  }, []);

  const logout = useCallback(async () => {
    setErrorMsg(null);
    if (authMode === 'firebase' && auth.currentUser) {
      await firebaseSignOut(auth);
    }
    setBearerToken(null);
    setUser(null);
    setAuthMode(null);
    setDataset(EMPTY_DATASET);
  }, [authMode]);

  const resetDemoDataset = useCallback(async () => {
    if (authMode !== 'demo') return;
    await apiFetch('/api/demo/reset', { method: 'POST' });
    await refreshDemoDataset();
  }, [apiFetch, authMode, refreshDemoDataset]);

  const seedFirestoreStarterData = useCallback(async () => {
    if (authMode !== 'firebase' || !user || user.role !== 'admin') return;
    const seed = createInitialDemoDataset();
    const batch = writeBatch(db);
    for (const c of seed.courses) {
      batch.set(doc(db, 'courses', c.id), { ...c, createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const cl of seed.classes) {
      batch.set(doc(db, 'classes', cl.id), { ...cl, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const t of seed.teachers) {
      batch.set(doc(db, 'teachers', t.id), { ...t, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const s of seed.subjects) {
      batch.set(doc(db, 'subjects', s.id), { ...s, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const st of seed.students.slice(0, 8)) {
      batch.set(doc(db, 'students', st.id), { ...st, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const sc of seed.schedules.slice(0, 5)) {
      batch.set(doc(db, 'schedules', sc.id), { ...sc, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    }
    for (const a of seed.announcements) {
      batch.set(doc(db, 'announcements', a.id), {
        ...a,
        authorUid: user.uid,
        authorName: user.displayName,
        authorRole: 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
    }
  }, [authMode, user]);

  // --- CRUD Implementations ---
  const addStudent: AuthDataContextValue['addStudent'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/students', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const id = generateSafeId('student');
    const uid = generateSafeId('uid_st');
    const classSubjects = dataset.subjects.filter((s) => s.classId === payload.classId);
    const teacherUids = Array.from(new Set(classSubjects.map((s) => s.teacherUid)));
    try {
      await setDoc(doc(db, 'students', id), {
        id,
        institutionId: 'etutor',
        uid,
        rollNumber: payload.rollNumber.trim(),
        name: payload.name.trim(),
        courseId: payload.courseId,
        classId: payload.classId,
        semester: Number(payload.semester),
        section: payload.section.trim(),
        teacherUids,
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `students/${id}`);
    }
  };

  const updateStudent: AuthDataContextValue['updateStudent'] = async (id, payload) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'students', id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `students/${id}`);
    }
  };

  const deleteStudent: AuthDataContextValue['deleteStudent'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/students/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'students', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `students/${id}`);
    }
  };

  const addTeacher: AuthDataContextValue['addTeacher'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/teachers', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const id = generateSafeId('teacher');
    const uid = generateSafeId('uid_tr');
    try {
      await setDoc(doc(db, 'teachers', id), {
        id,
        institutionId: 'etutor',
        uid,
        employeeId: payload.employeeId.trim(),
        name: payload.name.trim(),
        department: payload.department.trim(),
        qualification: payload.qualification.trim(),
        status: payload.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `teachers/${id}`);
    }
  };

  const updateTeacher: AuthDataContextValue['updateTeacher'] = async (id, payload) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/teachers/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'teachers', id), { ...payload, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `teachers/${id}`);
    }
  };

  const deleteTeacher: AuthDataContextValue['deleteTeacher'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/teachers/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'teachers', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `teachers/${id}`);
    }
  };

  const addCourse: AuthDataContextValue['addCourse'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/courses', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const id = generateSafeId('course');
    try {
      await setDoc(doc(db, 'courses', id), {
        id,
        institutionId: 'etutor',
        code: payload.code.trim().toUpperCase(),
        name: payload.name.trim(),
        department: payload.department.trim(),
        totalSemesters: Number(payload.totalSemesters),
        status: 'active',
        createdBy: user?.uid || 'admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `courses/${id}`);
    }
  };

  const deleteCourse: AuthDataContextValue['deleteCourse'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/courses/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'courses', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${id}`);
    }
  };

  const addClassSection: AuthDataContextValue['addClassSection'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/classes', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const id = generateSafeId('class');
    try {
      await setDoc(doc(db, 'classes', id), {
        id,
        institutionId: 'etutor',
        ...payload,
        semester: Number(payload.semester),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `classes/${id}`);
    }
  };

  const deleteClassSection: AuthDataContextValue['deleteClassSection'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/classes/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'classes', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `classes/${id}`);
    }
  };

  const addSubject: AuthDataContextValue['addSubject'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/subjects', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const teacher = dataset.teachers.find((t) => t.id === payload.teacherId);
    const id = generateSafeId('sub');
    try {
      await setDoc(doc(db, 'subjects', id), {
        id,
        institutionId: 'etutor',
        code: payload.code.trim().toUpperCase(),
        name: payload.name.trim(),
        courseId: payload.courseId,
        classId: payload.classId,
        semester: Number(payload.semester),
        teacherId: payload.teacherId,
        teacherUid: teacher?.uid || user?.uid || 'teacher',
        credits: Number(payload.credits),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `subjects/${id}`);
    }
  };

  const deleteSubject: AuthDataContextValue['deleteSubject'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/subjects/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'subjects', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `subjects/${id}`);
    }
  };

  const addSchedule: AuthDataContextValue['addSchedule'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/schedules', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const subject = dataset.subjects.find((s) => s.id === payload.subjectId);
    if (!subject) throw new Error('Subject not found.');
    const id = generateSafeId('sch');
    try {
      await setDoc(doc(db, 'schedules', id), {
        id,
        institutionId: 'etutor',
        subjectId: subject.id,
        classId: subject.classId,
        teacherId: subject.teacherId,
        teacherUid: subject.teacherUid,
        dayOfWeek: payload.dayOfWeek,
        startTime: payload.startTime,
        endTime: payload.endTime,
        room: payload.room.trim(),
        topic: payload.topic?.trim() || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `schedules/${id}`);
    }
  };

  const deleteSchedule: AuthDataContextValue['deleteSchedule'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/schedules/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'schedules', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `schedules/${id}`);
    }
  };

  const saveAttendanceBulk: AuthDataContextValue['saveAttendanceBulk'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/attendance/bulk', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const subject = dataset.subjects.find((s) => s.id === payload.subjectId);
    if (!subject) throw new Error('Subject not found.');
    const batch = writeBatch(db);
    for (const entry of payload.entries) {
      const student = dataset.students.find((s) => s.id === entry.studentId);
      if (!student) continue;
      const attId = `att_${payload.date.replace(/-/g, '')}_${subject.id}_${student.id}`;
      batch.set(doc(db, 'attendance', attId), {
        id: attId,
        institutionId: 'etutor',
        date: payload.date,
        subjectId: subject.id,
        classId: subject.classId,
        studentId: student.id,
        studentUid: student.uid,
        teacherUid: subject.teacherUid,
        status: entry.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'attendance');
    }
  };

  const createTest: AuthDataContextValue['createTest'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/tests', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    const subject = dataset.subjects.find((s) => s.id === payload.subjectId);
    if (!subject) throw new Error('Subject not found.');
    const id = generateSafeId('test');
    const totalMarks = payload.questions.reduce((acc, q) => acc + Number(q.marks || 0), 0);
    try {
      await setDoc(doc(db, 'tests', id), {
        id,
        institutionId: 'etutor',
        ...payload,
        classId: subject.classId,
        teacherId: subject.teacherId,
        teacherUid: subject.teacherUid,
        totalMarks: Math.max(1, totalMarks),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `tests/${id}`);
    }
  };

  const updateTest: AuthDataContextValue['updateTest'] = async (id, payload) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/tests/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'tests', id), { ...payload, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tests/${id}`);
    }
  };

  const deleteTest: AuthDataContextValue['deleteTest'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/tests/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'tests', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tests/${id}`);
    }
  };

  const submitTestAttempt: AuthDataContextValue['submitTestAttempt'] = async (testId, answers) => {
    if (authMode === 'demo') {
      const attempt = await apiFetch<TestAttempt>('/api/demo/test-attempts', {
        method: 'POST',
        body: JSON.stringify({ testId, answers }),
      });
      await refreshDemoDataset();
      return attempt;
    }
    const test = dataset.tests.find((t) => t.id === testId);
    const student = dataset.students.find((s) => s.uid === user?.uid);
    if (!test || !student) throw new Error('Test or student profile missing.');
    let score = 0;
    for (const q of test.questions) {
      if (answers[q.id] === q.correctIndex) score += q.marks;
    }
    const percentage = Math.round((score / Math.max(1, test.totalMarks)) * 100);
    const id = generateSafeId('att');
    const now = new Date().toISOString();
    try {
      await setDoc(doc(db, 'test_attempts', id), {
        id,
        institutionId: 'etutor',
        testId: test.id,
        subjectId: test.subjectId,
        studentId: student.id,
        studentUid: student.uid,
        teacherUid: test.teacherUid,
        answers,
        score,
        totalMarks: test.totalMarks,
        percentage,
        status: 'submitted',
        feedback: '',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `test_attempts/${id}`);
    }
    return {
      id,
      institutionId: 'etutor',
      testId: test.id,
      subjectId: test.subjectId,
      studentId: student.id,
      studentUid: student.uid,
      teacherUid: test.teacherUid,
      answers,
      score,
      totalMarks: test.totalMarks,
      percentage,
      status: 'submitted',
      feedback: '',
      submittedAt: now,
      updatedAt: now,
    };
  };

  const gradeTestAttempt: AuthDataContextValue['gradeTestAttempt'] = async (attemptId, feedback) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/test-attempts/${attemptId}/feedback`, {
        method: 'PUT',
        body: JSON.stringify({ feedback }),
      });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'test_attempts', attemptId), {
        feedback,
        status: 'graded',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `test_attempts/${attemptId}`);
    }
  };

  const addStudyMaterial: AuthDataContextValue['addStudyMaterial'] = async (payload) => {
    const safeUrl = sanitizeSafeUrl(payload.url);
    if (!safeUrl) throw new Error('Please enter a valid HTTP or HTTPS resource URL.');
    if (authMode === 'demo') {
      await apiFetch('/api/demo/materials', {
        method: 'POST',
        body: JSON.stringify({ ...payload, url: safeUrl }),
      });
      await refreshDemoDataset();
      return;
    }
    const subject = dataset.subjects.find((s) => s.id === payload.subjectId);
    if (!subject) throw new Error('Subject not found.');
    const id = generateSafeId('mat');
    try {
      await setDoc(doc(db, 'study_materials', id), {
        id,
        institutionId: 'etutor',
        title: payload.title.trim(),
        description: payload.description?.trim() || '',
        subjectId: subject.id,
        classId: subject.classId,
        teacherId: subject.teacherId,
        teacherUid: subject.teacherUid,
        type: payload.type,
        url: safeUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `study_materials/${id}`);
    }
  };

  const deleteStudyMaterial: AuthDataContextValue['deleteStudyMaterial'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/materials/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'study_materials', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `study_materials/${id}`);
    }
  };

  const createAssignment: AuthDataContextValue['createAssignment'] = async (payload) => {
    const safeUrl = payload.attachmentUrl ? sanitizeSafeUrl(payload.attachmentUrl) : null;
    if (payload.attachmentUrl && !safeUrl) {
      throw new Error('Attachment URL must use http:// or https://.');
    }
    if (authMode === 'demo') {
      await apiFetch('/api/demo/assignments', {
        method: 'POST',
        body: JSON.stringify({ ...payload, attachmentUrl: safeUrl || undefined }),
      });
      await refreshDemoDataset();
      return;
    }
    const subject = dataset.subjects.find((s) => s.id === payload.subjectId);
    if (!subject) throw new Error('Subject not found.');
    const id = generateSafeId('asgn');
    try {
      await setDoc(doc(db, 'assignments', id), {
        id,
        institutionId: 'etutor',
        title: payload.title.trim(),
        description: payload.description.trim(),
        subjectId: subject.id,
        classId: subject.classId,
        teacherId: subject.teacherId,
        teacherUid: subject.teacherUid,
        deadline: payload.deadline,
        maxMarks: Number(payload.maxMarks),
        ...(safeUrl ? { attachmentUrl: safeUrl } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `assignments/${id}`);
    }
  };

  const deleteAssignment: AuthDataContextValue['deleteAssignment'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/assignments/${id}`, { method: 'DELETE' });
      await refreshDemoDataset();
      return;
    }
    try {
      await deleteDoc(doc(db, 'assignments', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `assignments/${id}`);
    }
  };

  const submitAssignment: AuthDataContextValue['submitAssignment'] = async (payload) => {
    const safeUrl = payload.fileUrl ? sanitizeSafeUrl(payload.fileUrl) : null;
    if (payload.fileUrl && !safeUrl) {
      throw new Error('Attachment link must use http:// or https://.');
    }
    if (authMode === 'demo') {
      await apiFetch('/api/demo/submissions', {
        method: 'POST',
        body: JSON.stringify({ ...payload, fileUrl: safeUrl || undefined }),
      });
      await refreshDemoDataset();
      return;
    }
    const assignment = dataset.assignments.find((a) => a.id === payload.assignmentId);
    const student = dataset.students.find((s) => s.uid === user?.uid);
    if (!assignment || !student) throw new Error('Assignment or student record not found.');
    const id = generateSafeId('subm');
    try {
      await setDoc(doc(db, 'submissions', id), {
        id,
        institutionId: 'etutor',
        assignmentId: assignment.id,
        studentId: student.id,
        studentUid: student.uid,
        teacherUid: assignment.teacherUid,
        submissionText: payload.submissionText.trim(),
        ...(safeUrl ? { fileUrl: safeUrl } : {}),
        status: 'pending',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `submissions/${id}`);
    }
  };

  const gradeSubmission: AuthDataContextValue['gradeSubmission'] = async (id, payload) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/submissions/${id}/grade`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'submissions', id), {
        status: payload.status,
        marks: Number(payload.marks),
        feedback: payload.feedback.trim(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${id}`);
    }
  };

  const publishAnnouncement: AuthDataContextValue['publishAnnouncement'] = async (payload) => {
    if (authMode === 'demo') {
      await apiFetch('/api/demo/announcements', { method: 'POST', body: JSON.stringify(payload) });
      await refreshDemoDataset();
      return;
    }
    if (!user) return;
    const id = generateSafeId('ann');
    try {
      await setDoc(doc(db, 'announcements', id), {
        id,
        institutionId: 'etutor',
        title: payload.title.trim(),
        content: payload.content.trim(),
        audience: payload.audience,
        authorUid: user.uid,
        authorName: user.displayName,
        authorRole: user.role === 'admin' ? 'admin' : 'teacher',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `announcements/${id}`);
    }
  };

  const markNotificationRead: AuthDataContextValue['markNotificationRead'] = async (id) => {
    if (authMode === 'demo') {
      await apiFetch(`/api/demo/notifications/${id}/read`, { method: 'PUT' });
      await refreshDemoDataset();
      return;
    }
    try {
      await updateDoc(doc(db, 'notifications', id), {
        isRead: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  const promoteUserRoleInFirestore = async (uid: string, role: UserRole) => {
    if (authMode !== 'firebase') return;
    try {
      await updateDoc(doc(db, 'users', uid), { role, updatedAt: serverTimestamp() });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  return (
    <AuthDataContext.Provider
      value={{
        user,
        authMode,
        loading,
        dataset,
        errorMsg,
        clearError,
        loginDemo,
        loginWithGoogle,
        logout,
        refreshDemoDataset,
        resetDemoDataset,
        seedFirestoreStarterData,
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
        saveAttendanceBulk,
        createTest,
        updateTest,
        deleteTest,
        submitTestAttempt,
        gradeTestAttempt,
        addStudyMaterial,
        deleteStudyMaterial,
        createAssignment,
        deleteAssignment,
        submitAssignment,
        gradeSubmission,
        publishAnnouncement,
        markNotificationRead,
        promoteUserRoleInFirestore,
      }}
    >
      {children}
    </AuthDataContext.Provider>
  );
}

export function useAuthData(): AuthDataContextValue {
  const ctx = useContext(AuthDataContext);
  if (!ctx) {
    throw new Error('useAuthData must be used inside AuthDataProvider');
  }
  return ctx;
}
