import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import dotenv from 'dotenv';
import { createInitialDemoDataset } from './src/data/demoSeed.ts';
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
} from './src/types/etutor.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DB_FILE = path.resolve(process.cwd(), '.etutor-demo-db.json');
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredCredential {
  uid: string;
  passwordHash: string;
  resetToken?: string;
  resetExpiresAt?: number;
}

interface DemoStore {
  dataset: EtutorDataset;
  credentials: Record<string, StoredCredential>;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, 'hex');
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}

function buildInitialStore(): DemoStore {
  const dataset = createInitialDemoDataset();
  const credentials: Record<string, StoredCredential> = {};
  for (const user of dataset.users) {
    const defaultPwd =
      user.role === 'admin'
        ? 'Admin@123'
        : user.role === 'teacher'
          ? 'Teacher@123'
          : 'Student@123';
    credentials[user.uid] = {
      uid: user.uid,
      passwordHash: hashPassword(defaultPwd),
    };
  }
  return { dataset, credentials };
}

function loadStore(): DemoStore {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DemoStore;
      if (parsed?.dataset?.users && parsed?.credentials) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Reinitializing demo store:', err);
  }
  const initial = buildInitialStore();
  saveStore(initial);
  return initial;
}

function saveStore(store: DemoStore): void {
  fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), 'utf-8');
}

let store: DemoStore = loadStore();

interface TokenPayload {
  uid: string;
  role: UserRole;
  exp: number;
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!payload.uid || !payload.role || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  authUser?: UserAccount;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid token.' });
    return;
  }
  const user = store.dataset.users.find((u) => u.uid === payload.uid && u.status === 'active');
  if (!user) {
    res.status(401).json({ error: 'Account inactive or not found.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser || !roles.includes(req.authUser.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this role.' });
      return;
    }
    next();
  };
}

function sanitizeSafeUrlServer(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const url = new URL(trimmed);
    if (url.protocol === 'https:' || url.protocol === 'http:') {
      return url.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function filterDatasetForUser(dataset: EtutorDataset, user: UserAccount): EtutorDataset {
  if (user.role === 'admin') {
    return dataset;
  }

  if (user.role === 'teacher') {
    const teacher = dataset.teachers.find((t) => t.uid === user.uid);
    const mySubjects = dataset.subjects.filter((s) => s.teacherUid === user.uid);
    const mySubjectIds = new Set(mySubjects.map((s) => s.id));
    const myClassIds = new Set(mySubjects.map((s) => s.classId));
    return {
      users: dataset.users.filter((u) => u.uid === user.uid),
      courses: dataset.courses,
      classes: dataset.classes,
      subjects: dataset.subjects,
      teachers: dataset.teachers,
      students: dataset.students.filter(
        (st) => st.teacherUids.includes(user.uid) || myClassIds.has(st.classId)
      ),
      schedules: dataset.schedules.filter(
        (sc) => sc.teacherUid === user.uid || mySubjectIds.has(sc.subjectId)
      ),
      attendance: dataset.attendance.filter(
        (at) => at.teacherUid === user.uid || mySubjectIds.has(at.subjectId)
      ),
      tests: dataset.tests.filter(
        (t) => t.teacherUid === user.uid || (teacher && t.teacherId === teacher.id)
      ),
      test_attempts: dataset.test_attempts.filter(
        (a) => a.teacherUid === user.uid || mySubjectIds.has(a.subjectId)
      ),
      assignments: dataset.assignments.filter((a) => a.teacherUid === user.uid),
      submissions: dataset.submissions.filter((s) => s.teacherUid === user.uid),
      study_materials: dataset.study_materials.filter(
        (m) => m.teacherUid === user.uid || mySubjectIds.has(m.subjectId)
      ),
      announcements: dataset.announcements.filter(
        (a) => a.audience === 'all' || a.audience === 'teachers' || a.authorUid === user.uid
      ),
      notifications: dataset.notifications.filter(
        (n) => n.recipientUid === user.uid || n.audience === 'all' || n.audience === 'teachers'
      ),
    };
  }

  // Student role: strictly isolated to own academic records + published class resources
  const student = dataset.students.find((s) => s.uid === user.uid);
  const studentClassId = student?.classId ?? '';
  const classTests = dataset.tests
    .filter((t) => t.published && t.classId === studentClassId)
    .map((t) => {
      // Never expose answer key before submission unless results are published and student attempted
      const attempted = dataset.test_attempts.some(
        (a) => a.testId === t.id && a.studentUid === user.uid
      );
      if (t.resultsPublished && attempted) return t;
      return {
        ...t,
        questions: t.questions.map((q) => ({ ...q, correctIndex: -1 })),
      };
    });

  return {
    users: dataset.users.filter((u) => u.uid === user.uid),
    courses: dataset.courses,
    classes: dataset.classes,
    subjects: dataset.subjects.filter((s) => s.classId === studentClassId),
    teachers: dataset.teachers,
    students: student ? [student] : [],
    schedules: dataset.schedules.filter((sc) => sc.classId === studentClassId),
    attendance: dataset.attendance.filter((at) => at.studentUid === user.uid),
    tests: classTests,
    test_attempts: dataset.test_attempts.filter((a) => a.studentUid === user.uid),
    assignments: dataset.assignments.filter((a) => a.classId === studentClassId),
    submissions: dataset.submissions.filter((s) => s.studentUid === user.uid),
    study_materials: dataset.study_materials.filter((m) => m.classId === studentClassId),
    announcements: dataset.announcements.filter(
      (a) => a.audience === 'all' || a.audience === 'students'
    ),
    notifications: dataset.notifications.filter(
      (n) => n.recipientUid === user.uid || n.audience === 'all' || n.audience === 'students'
    ),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // --- Auth Endpoints ---
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const { identifier, password } = req.body as { identifier?: string; password?: string };
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
      res.status(400).json({ error: 'Email/Username and password are required.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    const user = store.dataset.users.find(
      (u) => u.email.toLowerCase() === cleanId || (u.username && u.username.toLowerCase() === cleanId)
    );
    if (!user) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'This account has been deactivated by the administrator.' });
      return;
    }
    const cred = store.credentials[user.uid];
    if (!cred || !verifyPassword(password, cred.passwordHash)) {
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }
    const token = signToken({
      uid: user.uid,
      role: user.role,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    });
    res.json({ token, user });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
    const { identifier } = req.body as { identifier?: string };
    if (typeof identifier !== 'string' || !identifier.trim()) {
      res.status(400).json({ error: 'Please provide your email or username.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    const user = store.dataset.users.find(
      (u) => u.email.toLowerCase() === cleanId || (u.username && u.username.toLowerCase() === cleanId)
    );
    if (!user) {
      // Uniform message to prevent account enumeration
      res.json({
        message: 'If a matching demo account exists, a password reset code has been generated.',
      });
      return;
    }
    const resetToken = crypto.randomInt(100000, 999999).toString();
    store.credentials[user.uid] = {
      ...store.credentials[user.uid],
      resetToken,
      resetExpiresAt: Date.now() + 15 * 60 * 1000,
    };
    saveStore(store);
    res.json({
      message: 'Verification code generated for demo password reset.',
      demoResetCode: resetToken,
    });
  });

  app.post('/api/auth/reset-password', (req: Request, res: Response) => {
    const { identifier, code, newPassword } = req.body as {
      identifier?: string;
      code?: string;
      newPassword?: string;
    };
    if (
      typeof identifier !== 'string' ||
      typeof code !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 6
    ) {
      res.status(400).json({ error: 'Valid identifier, reset code, and password (min 6 chars) are required.' });
      return;
    }
    const cleanId = identifier.trim().toLowerCase();
    const user = store.dataset.users.find(
      (u) => u.email.toLowerCase() === cleanId || (u.username && u.username.toLowerCase() === cleanId)
    );
    const cred = user ? store.credentials[user.uid] : undefined;
    if (!user || !cred || !cred.resetToken || cred.resetToken !== code.trim() || !cred.resetExpiresAt || Date.now() > cred.resetExpiresAt) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    store.credentials[user.uid] = {
      uid: user.uid,
      passwordHash: hashPassword(newPassword),
    };
    saveStore(store);
    res.json({ message: 'Password updated successfully. You may now sign in.' });
  });

  // --- Dataset Fetch (Role-Filtered) ---
  app.get('/api/demo/dataset', requireAuth, (req: AuthedRequest, res: Response) => {
    const filtered = filterDatasetForUser(store.dataset, req.authUser!);
    res.json(filtered);
  });

  app.post('/api/demo/reset', requireAuth, requireRole('admin'), (_req: AuthedRequest, res: Response) => {
    store = buildInitialStore();
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Admin Student CRUD ---
  app.post('/api/demo/students', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Student> & { email?: string; password?: string };
    if (!body.name || !body.rollNumber || !body.courseId || !body.classId) {
      res.status(400).json({ error: 'Name, roll number, course, and class are required.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `student_${Date.now().toString(36)}`;
    const uid = `uid_${id}`;
    const email = (body.email || `${body.rollNumber.toLowerCase()}@etutor.edu`).trim();
    const classSubjects = store.dataset.subjects.filter((s) => s.classId === body.classId);
    const teacherUids = Array.from(new Set(classSubjects.map((s) => s.teacherUid)));

    const newUser: UserAccount = {
      uid,
      email,
      username: body.rollNumber.toLowerCase(),
      displayName: body.name.trim(),
      role: 'student',
      status: body.status === 'inactive' ? 'inactive' : 'active',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };
    const newStudent: Student = {
      id,
      institutionId: 'etutor',
      uid,
      rollNumber: body.rollNumber.trim(),
      name: body.name.trim(),
      email,
      courseId: body.courseId,
      classId: body.classId,
      semester: Number(body.semester) || 1,
      section: (body.section || 'A').trim(),
      teacherUids,
      status: body.status === 'inactive' ? 'inactive' : 'active',
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.users.push(newUser);
    store.dataset.students.push(newStudent);
    store.credentials[uid] = {
      uid,
      passwordHash: hashPassword(body.password || 'Student@123'),
    };
    saveStore(store);
    res.status(201).json(newStudent);
  });

  app.put('/api/demo/students/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.students.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    const current = store.dataset.students[idx];
    const body = req.body as Partial<Student>;
    const classId = body.classId ?? current.classId;
    const classSubjects = store.dataset.subjects.filter((s) => s.classId === classId);
    const teacherUids = Array.from(new Set(classSubjects.map((s) => s.teacherUid)));
    const now = new Date().toISOString();

    const updated: Student = {
      ...current,
      name: body.name?.trim() || current.name,
      rollNumber: body.rollNumber?.trim() || current.rollNumber,
      email: body.email?.trim() || current.email,
      courseId: body.courseId ?? current.courseId,
      classId,
      semester: body.semester !== undefined ? Number(body.semester) : current.semester,
      section: body.section?.trim() || current.section,
      status: body.status === 'inactive' ? 'inactive' : 'active',
      teacherUids,
      updatedAt: now,
    };
    store.dataset.students[idx] = updated;
    const uIdx = store.dataset.users.findIndex((u) => u.uid === current.uid);
    if (uIdx !== -1) {
      store.dataset.users[uIdx] = {
        ...store.dataset.users[uIdx],
        displayName: updated.name,
        email: updated.email || store.dataset.users[uIdx].email,
        status: updated.status,
        updatedAt: now,
      };
    }
    saveStore(store);
    res.json(updated);
  });

  app.delete('/api/demo/students/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const student = store.dataset.students.find((s) => s.id === req.params.id);
    if (!student) {
      res.status(404).json({ error: 'Student not found.' });
      return;
    }
    store.dataset.students = store.dataset.students.filter((s) => s.id !== req.params.id);
    store.dataset.users = store.dataset.users.filter((u) => u.uid !== student.uid);
    delete store.credentials[student.uid];
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Admin Teacher CRUD ---
  app.post('/api/demo/teachers', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Teacher> & { password?: string };
    if (!body.name || !body.employeeId || !body.department) {
      res.status(400).json({ error: 'Name, employee ID, and department are required.' });
      return;
    }
    const now = new Date().toISOString();
    const id = `teacher_${Date.now().toString(36)}`;
    const uid = `uid_${id}`;
    const email = (body.email || `${body.employeeId.toLowerCase()}@etutor.edu`).trim();

    const newUser: UserAccount = {
      uid,
      email,
      username: body.employeeId.toLowerCase(),
      displayName: body.name.trim(),
      role: 'teacher',
      status: body.status === 'inactive' ? 'inactive' : 'active',
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };
    const newTeacher: Teacher = {
      id,
      institutionId: 'etutor',
      uid,
      employeeId: body.employeeId.trim(),
      name: body.name.trim(),
      email,
      department: body.department.trim(),
      qualification: body.qualification?.trim() || '',
      status: body.status === 'inactive' ? 'inactive' : 'active',
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.users.push(newUser);
    store.dataset.teachers.push(newTeacher);
    store.credentials[uid] = {
      uid,
      passwordHash: hashPassword(body.password || 'Teacher@123'),
    };
    saveStore(store);
    res.status(201).json(newTeacher);
  });

  app.put('/api/demo/teachers/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.teachers.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    const current = store.dataset.teachers[idx];
    const body = req.body as Partial<Teacher>;
    const now = new Date().toISOString();
    const updated: Teacher = {
      ...current,
      name: body.name?.trim() || current.name,
      employeeId: body.employeeId?.trim() || current.employeeId,
      email: body.email?.trim() || current.email,
      department: body.department?.trim() || current.department,
      qualification: body.qualification !== undefined ? body.qualification.trim() : current.qualification,
      status: body.status === 'inactive' ? 'inactive' : 'active',
      updatedAt: now,
    };
    store.dataset.teachers[idx] = updated;
    const uIdx = store.dataset.users.findIndex((u) => u.uid === current.uid);
    if (uIdx !== -1) {
      store.dataset.users[uIdx] = {
        ...store.dataset.users[uIdx],
        displayName: updated.name,
        status: updated.status,
        updatedAt: now,
      };
    }
    saveStore(store);
    res.json(updated);
  });

  app.delete('/api/demo/teachers/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const teacher = store.dataset.teachers.find((t) => t.id === req.params.id);
    if (!teacher) {
      res.status(404).json({ error: 'Teacher not found.' });
      return;
    }
    store.dataset.teachers = store.dataset.teachers.filter((t) => t.id !== req.params.id);
    store.dataset.users = store.dataset.users.filter((u) => u.uid !== teacher.uid);
    delete store.credentials[teacher.uid];
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Academic Management (Courses, Classes, Subjects) ---
  app.post('/api/demo/courses', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Course>;
    if (!body.code || !body.name || !body.department) {
      res.status(400).json({ error: 'Course code, name, and department are required.' });
      return;
    }
    const now = new Date().toISOString();
    const course: Course = {
      id: `course_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      code: body.code.trim().toUpperCase(),
      name: body.name.trim(),
      department: body.department.trim(),
      totalSemesters: Number(body.totalSemesters) || 6,
      status: body.status === 'archived' ? 'archived' : 'active',
      createdBy: req.authUser!.uid,
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.courses.push(course);
    saveStore(store);
    res.status(201).json(course);
  });

  app.delete('/api/demo/courses/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    store.dataset.courses = store.dataset.courses.filter((c) => c.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/demo/classes', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<ClassSection>;
    if (!body.courseId || !body.name || !body.section) {
      res.status(400).json({ error: 'Class name, course, and section are required.' });
      return;
    }
    const now = new Date().toISOString();
    const cls: ClassSection = {
      id: `class_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      name: body.name.trim(),
      courseId: body.courseId,
      semester: Number(body.semester) || 1,
      section: body.section.trim().toUpperCase(),
      academicYear: body.academicYear?.trim() || '2026-2027',
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.classes.push(cls);
    saveStore(store);
    res.status(201).json(cls);
  });

  app.delete('/api/demo/classes/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    store.dataset.classes = store.dataset.classes.filter((c) => c.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/demo/subjects', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Subject>;
    if (!body.code || !body.name || !body.courseId || !body.classId || !body.teacherId) {
      res.status(400).json({ error: 'Code, name, course, class, and teacher are required.' });
      return;
    }
    const teacher = store.dataset.teachers.find((t) => t.id === body.teacherId);
    if (!teacher) {
      res.status(400).json({ error: 'Selected teacher does not exist.' });
      return;
    }
    const now = new Date().toISOString();
    const subject: Subject = {
      id: `sub_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      code: body.code.trim().toUpperCase(),
      name: body.name.trim(),
      courseId: body.courseId,
      classId: body.classId,
      semester: Number(body.semester) || 1,
      teacherId: teacher.id,
      teacherUid: teacher.uid,
      credits: Number(body.credits) || 4,
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.subjects.push(subject);
    // Sync student teacherUids for that class
    store.dataset.students = store.dataset.students.map((st) =>
      st.classId === subject.classId && !st.teacherUids.includes(teacher.uid)
        ? { ...st, teacherUids: [...st.teacherUids, teacher.uid] }
        : st
    );
    saveStore(store);
    res.status(201).json(subject);
  });

  app.delete('/api/demo/subjects/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res: Response) => {
    store.dataset.subjects = store.dataset.subjects.filter((s) => s.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Schedules (Admin & Teacher) ---
  app.post('/api/demo/schedules', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Schedule>;
    if (!body.subjectId || !body.dayOfWeek || !body.startTime || !body.endTime || !body.room) {
      res.status(400).json({ error: 'Subject, day, time range, and room are required.' });
      return;
    }
    const subject = store.dataset.subjects.find((s) => s.id === body.subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Subject not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && subject.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Teachers can only schedule lectures for their assigned subjects.' });
      return;
    }
    const now = new Date().toISOString();
    const schedule: Schedule = {
      id: `sch_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      subjectId: subject.id,
      classId: subject.classId,
      teacherId: subject.teacherId,
      teacherUid: subject.teacherUid,
      dayOfWeek: body.dayOfWeek,
      startTime: body.startTime,
      endTime: body.endTime,
      room: body.room.trim(),
      topic: body.topic?.trim() || '',
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.schedules.push(schedule);
    saveStore(store);
    res.status(201).json(schedule);
  });

  app.delete('/api/demo/schedules/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const existing = store.dataset.schedules.find((s) => s.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && existing.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot delete another teacher schedule.' });
      return;
    }
    store.dataset.schedules = store.dataset.schedules.filter((s) => s.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Attendance (Teacher & Admin) ---
  app.post('/api/demo/attendance/bulk', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const { date, subjectId, entries } = req.body as {
      date?: string;
      subjectId?: string;
      entries?: Array<{ studentId: string; status: 'Present' | 'Absent' }>;
    };
    if (!date || !subjectId || !Array.isArray(entries)) {
      res.status(400).json({ error: 'Date, subject, and attendance entries are required.' });
      return;
    }
    const subject = store.dataset.subjects.find((s) => s.id === subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Subject not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && subject.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'You can only mark attendance for your assigned subjects.' });
      return;
    }
    const now = new Date().toISOString();
    const saved: AttendanceRecord[] = [];
    for (const entry of entries) {
      const student = store.dataset.students.find((s) => s.id === entry.studentId);
      if (!student) continue;
      const existingIdx = store.dataset.attendance.findIndex(
        (a) => a.date === date && a.subjectId === subjectId && a.studentId === entry.studentId
      );
      const record: AttendanceRecord = {
        id: existingIdx !== -1 ? store.dataset.attendance[existingIdx].id : `att_${Date.now().toString(36)}_${student.id}`,
        institutionId: 'etutor',
        date,
        subjectId,
        classId: subject.classId,
        studentId: student.id,
        studentUid: student.uid,
        teacherUid: subject.teacherUid,
        status: entry.status === 'Absent' ? 'Absent' : 'Present',
        createdAt: existingIdx !== -1 ? store.dataset.attendance[existingIdx].createdAt : now,
        updatedAt: now,
      };
      if (existingIdx !== -1) {
        store.dataset.attendance[existingIdx] = record;
      } else {
        store.dataset.attendance.push(record);
      }
      saved.push(record);
    }
    saveStore(store);
    res.json({ saved });
  });

  // --- Tests & Questions (Teacher & Admin) ---
  app.post('/api/demo/tests', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Test>;
    if (!body.title || !body.subjectId || !body.date || !body.questions || body.questions.length === 0) {
      res.status(400).json({ error: 'Title, subject, date, and at least one MCQ question are required.' });
      return;
    }
    const subject = store.dataset.subjects.find((s) => s.id === body.subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Subject not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && subject.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'You can only create tests for your assigned subjects.' });
      return;
    }
    const totalMarks = body.questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    const now = new Date().toISOString();
    const test: Test = {
      id: `test_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      title: body.title.trim(),
      subjectId: subject.id,
      classId: subject.classId,
      teacherId: subject.teacherId,
      teacherUid: subject.teacherUid,
      date: body.date,
      startTime: body.startTime || '10:00',
      durationMinutes: Number(body.durationMinutes) || 20,
      totalMarks: Math.max(1, totalMarks),
      published: Boolean(body.published),
      resultsPublished: Boolean(body.resultsPublished),
      allowRetake: Boolean(body.allowRetake),
      questions: body.questions,
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.tests.push(test);
    if (test.published) {
      store.dataset.notifications.unshift({
        id: `notif_${Date.now().toString(36)}`,
        institutionId: 'etutor',
        recipientUid: 'all_students',
        audience: 'students',
        title: `New Exam Published: ${test.title}`,
        message: `${subject.name} · ${test.date} at ${test.startTime} (${test.durationMinutes} mins)`,
        category: 'test',
        isRead: false,
        createdAt: now,
        updatedAt: now,
      });
    }
    saveStore(store);
    res.status(201).json(test);
  });

  app.put('/api/demo/tests/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.tests.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Test not found.' });
      return;
    }
    const existing = store.dataset.tests[idx];
    if (req.authUser!.role === 'teacher' && existing.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot edit another teacher test.' });
      return;
    }
    const body = req.body as Partial<Test>;
    const updatedQuestions = body.questions ?? existing.questions;
    const totalMarks = updatedQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
    const updated: Test = {
      ...existing,
      title: body.title?.trim() || existing.title,
      date: body.date || existing.date,
      startTime: body.startTime || existing.startTime,
      durationMinutes: body.durationMinutes !== undefined ? Number(body.durationMinutes) : existing.durationMinutes,
      published: body.published !== undefined ? Boolean(body.published) : existing.published,
      resultsPublished: body.resultsPublished !== undefined ? Boolean(body.resultsPublished) : existing.resultsPublished,
      allowRetake: body.allowRetake !== undefined ? Boolean(body.allowRetake) : existing.allowRetake,
      questions: updatedQuestions,
      totalMarks: Math.max(1, totalMarks),
      updatedAt: new Date().toISOString(),
    };
    store.dataset.tests[idx] = updated;
    saveStore(store);
    res.json(updated);
  });

  app.delete('/api/demo/tests/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const existing = store.dataset.tests.find((t) => t.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Test not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && existing.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot delete another teacher test.' });
      return;
    }
    store.dataset.tests = store.dataset.tests.filter((t) => t.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Student Test Attempt (Server-side Auto-Evaluation) ---
  app.post('/api/demo/test-attempts', requireAuth, requireRole('student'), (req: AuthedRequest, res: Response) => {
    const { testId, answers } = req.body as { testId?: string; answers?: Record<string, number> };
    if (!testId || !answers || typeof answers !== 'object') {
      res.status(400).json({ error: 'Test ID and answers map are required.' });
      return;
    }
    const test = store.dataset.tests.find((t) => t.id === testId && t.published);
    if (!test) {
      res.status(404).json({ error: 'Published test not found.' });
      return;
    }
    const student = store.dataset.students.find((s) => s.uid === req.authUser!.uid);
    if (!student || student.classId !== test.classId) {
      res.status(403).json({ error: 'You are not enrolled in this test class.' });
      return;
    }
    const existingAttempt = store.dataset.test_attempts.find(
      (a) => a.testId === testId && a.studentUid === req.authUser!.uid
    );
    if (existingAttempt && !test.allowRetake) {
      res.status(409).json({ error: 'Retakes are disabled for this examination.' });
      return;
    }
    // Server-authoritative auto-grading
    let score = 0;
    for (const q of test.questions) {
      if (answers[q.id] === q.correctIndex) {
        score += q.marks;
      }
    }
    const percentage = Math.round((score / Math.max(1, test.totalMarks)) * 100);
    const now = new Date().toISOString();
    const attempt: TestAttempt = {
      id: existingAttempt && test.allowRetake ? existingAttempt.id : `att_${Date.now().toString(36)}`,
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
    if (existingAttempt && test.allowRetake) {
      const idx = store.dataset.test_attempts.findIndex((a) => a.id === existingAttempt.id);
      store.dataset.test_attempts[idx] = attempt;
    } else {
      store.dataset.test_attempts.push(attempt);
    }
    saveStore(store);
    res.status(201).json(attempt);
  });

  app.put('/api/demo/test-attempts/:id/feedback', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.test_attempts.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Attempt not found.' });
      return;
    }
    const current = store.dataset.test_attempts[idx];
    if (req.authUser!.role === 'teacher' && current.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot review attempts outside your subjects.' });
      return;
    }
    const { feedback } = req.body as { feedback?: string };
    const updated: TestAttempt = {
      ...current,
      feedback: (feedback || '').trim(),
      status: 'graded',
      updatedAt: new Date().toISOString(),
    };
    store.dataset.test_attempts[idx] = updated;
    saveStore(store);
    res.json(updated);
  });

  // --- Study Materials (Teacher & Admin) ---
  app.post('/api/demo/materials', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<StudyMaterial>;
    const safeUrl = sanitizeSafeUrlServer(body.url);
    if (!body.title || !body.subjectId || !safeUrl) {
      res.status(400).json({ error: 'Title, subject, and a valid HTTP/HTTPS URL are required.' });
      return;
    }
    const subject = store.dataset.subjects.find((s) => s.id === body.subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Subject not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && subject.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot upload materials for another teacher subject.' });
      return;
    }
    const now = new Date().toISOString();
    const material: StudyMaterial = {
      id: `mat_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      title: body.title.trim(),
      description: body.description?.trim() || '',
      subjectId: subject.id,
      classId: subject.classId,
      teacherId: subject.teacherId,
      teacherUid: subject.teacherUid,
      type: body.type || 'pdf',
      url: safeUrl,
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.study_materials.push(material);
    saveStore(store);
    res.status(201).json(material);
  });

  app.delete('/api/demo/materials/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const existing = store.dataset.study_materials.find((m) => m.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Study material not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && existing.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot delete another teacher material.' });
      return;
    }
    store.dataset.study_materials = store.dataset.study_materials.filter((m) => m.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // --- Assignments & Submissions ---
  app.post('/api/demo/assignments', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Assignment>;
    if (!body.title || !body.description || !body.subjectId || !body.deadline) {
      res.status(400).json({ error: 'Title, description, subject, and deadline are required.' });
      return;
    }
    const subject = store.dataset.subjects.find((s) => s.id === body.subjectId);
    if (!subject) {
      res.status(400).json({ error: 'Subject not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && subject.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot create assignments for another teacher subject.' });
      return;
    }
    const safeUrl = body.attachmentUrl ? sanitizeSafeUrlServer(body.attachmentUrl) : '';
    const now = new Date().toISOString();
    const assignment: Assignment = {
      id: `asgn_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      title: body.title.trim(),
      description: body.description.trim(),
      subjectId: subject.id,
      classId: subject.classId,
      teacherId: subject.teacherId,
      teacherUid: subject.teacherUid,
      deadline: body.deadline,
      maxMarks: Number(body.maxMarks) || 25,
      attachmentUrl: safeUrl || undefined,
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.assignments.push(assignment);
    store.dataset.notifications.unshift({
      id: `notif_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      recipientUid: 'all_students',
      audience: 'students',
      title: `New Assignment: ${assignment.title}`,
      message: `${subject.name} · Due ${assignment.deadline}`,
      category: 'assignment',
      isRead: false,
      createdAt: now,
      updatedAt: now,
    });
    saveStore(store);
    res.status(201).json(assignment);
  });

  app.delete('/api/demo/assignments/:id', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const existing = store.dataset.assignments.find((a) => a.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    if (req.authUser!.role === 'teacher' && existing.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot delete another teacher assignment.' });
      return;
    }
    store.dataset.assignments = store.dataset.assignments.filter((a) => a.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  app.post('/api/demo/submissions', requireAuth, requireRole('student'), (req: AuthedRequest, res: Response) => {
    const { assignmentId, submissionText, fileUrl } = req.body as {
      assignmentId?: string;
      submissionText?: string;
      fileUrl?: string;
    };
    if (!assignmentId || !submissionText?.trim()) {
      res.status(400).json({ error: 'Assignment ID and submission text are required.' });
      return;
    }
    const assignment = store.dataset.assignments.find((a) => a.id === assignmentId);
    if (!assignment) {
      res.status(404).json({ error: 'Assignment not found.' });
      return;
    }
    const student = store.dataset.students.find((s) => s.uid === req.authUser!.uid);
    if (!student || student.classId !== assignment.classId) {
      res.status(403).json({ error: 'You are not enrolled in this assignment class.' });
      return;
    }
    const safeUrl = fileUrl ? sanitizeSafeUrlServer(fileUrl) : '';
    const now = new Date().toISOString();
    const existingIdx = store.dataset.submissions.findIndex(
      (s) => s.assignmentId === assignmentId && s.studentUid === req.authUser!.uid
    );
    const submission: Submission = {
      id: existingIdx !== -1 ? store.dataset.submissions[existingIdx].id : `subm_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      assignmentId: assignment.id,
      studentId: student.id,
      studentUid: student.uid,
      teacherUid: assignment.teacherUid,
      submissionText: submissionText.trim(),
      fileUrl: safeUrl || undefined,
      status: 'pending',
      submittedAt: now,
      updatedAt: now,
    };
    if (existingIdx !== -1) {
      store.dataset.submissions[existingIdx] = submission;
    } else {
      store.dataset.submissions.push(submission);
    }
    saveStore(store);
    res.status(201).json(submission);
  });

  app.put('/api/demo/submissions/:id/grade', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.submissions.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    const current = store.dataset.submissions[idx];
    if (req.authUser!.role === 'teacher' && current.teacherUid !== req.authUser!.uid) {
      res.status(403).json({ error: 'Cannot grade submissions outside your subjects.' });
      return;
    }
    const { status, marks, feedback } = req.body as {
      status?: 'pending' | 'completed' | 'graded';
      marks?: number;
      feedback?: string;
    };
    const now = new Date().toISOString();
    const updated: Submission = {
      ...current,
      status: status || 'graded',
      marks: marks !== undefined ? Number(marks) : current.marks,
      feedback: feedback !== undefined ? feedback.trim() : current.feedback,
      updatedAt: now,
    };
    store.dataset.submissions[idx] = updated;
    store.dataset.notifications.unshift({
      id: `notif_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      recipientUid: current.studentUid,
      audience: 'user',
      title: 'Assignment Reviewed',
      message: `Marks: ${updated.marks ?? 'Reviewed'} · ${updated.feedback || 'Feedback posted.'}`,
      category: 'grade',
      isRead: false,
      createdAt: now,
      updatedAt: now,
    });
    saveStore(store);
    res.json(updated);
  });

  // --- Announcements & Notifications ---
  app.post('/api/demo/announcements', requireAuth, requireRole('admin', 'teacher'), (req: AuthedRequest, res: Response) => {
    const body = req.body as Partial<Announcement>;
    if (!body.title || !body.content) {
      res.status(400).json({ error: 'Announcement title and content are required.' });
      return;
    }
    const now = new Date().toISOString();
    const announcement: Announcement = {
      id: `ann_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      title: body.title.trim(),
      content: body.content.trim(),
      audience: body.audience || 'all',
      authorUid: req.authUser!.uid,
      authorName: req.authUser!.displayName,
      authorRole: req.authUser!.role === 'admin' ? 'admin' : 'teacher',
      createdAt: now,
      updatedAt: now,
    };
    store.dataset.announcements.unshift(announcement);
    store.dataset.notifications.unshift({
      id: `notif_${Date.now().toString(36)}`,
      institutionId: 'etutor',
      recipientUid: 'broadcast',
      audience: announcement.audience,
      title: announcement.title,
      message: announcement.content.slice(0, 140),
      category: 'announcement',
      isRead: false,
      createdAt: now,
      updatedAt: now,
    });
    saveStore(store);
    res.status(201).json(announcement);
  });

  app.put('/api/demo/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const idx = store.dataset.notifications.findIndex((n) => n.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    const current = store.dataset.notifications[idx];
    const updated: NotificationItem = {
      ...current,
      isRead: true,
      updatedAt: new Date().toISOString(),
    };
    store.dataset.notifications[idx] = updated;
    saveStore(store);
    res.json(updated);
  });

  // --- Serve Vite (Dev) or Static Dist (Prod) ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`E-Tutor server running at http://0.0.0.0:${PORT}`);
  });
}

void startServer();
